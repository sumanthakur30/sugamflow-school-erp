package com.sugamflow.school.academic.service;

import com.sugamflow.school.academic.integration.DeleteDependencyClient;
import com.sugamflow.school.academic.persistence.entity.AcademicClassEntity;
import com.sugamflow.school.academic.persistence.entity.ClassSectionEntity;
import com.sugamflow.school.academic.persistence.entity.SubjectEntity;
import com.sugamflow.school.academic.persistence.entity.TeachingAssignmentEntity;
import com.sugamflow.school.academic.persistence.repo.AcademicClassRepository;
import com.sugamflow.school.academic.persistence.repo.ClassSectionRepository;
import com.sugamflow.school.academic.persistence.repo.SubjectRepository;
import com.sugamflow.school.academic.persistence.repo.TeachingAssignmentRepository;
import com.sugamflow.school.academic.persistence.repo.TimetableSlotRepository;
import com.sugamflow.school.academic.web.AcademicException;
import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** CRUD for classes, sections, subjects and teacher assignments. Writes require staff roles. */
@Service
public class AcademicStructureService {

  private final AcademicClassRepository classes;
  private final ClassSectionRepository sections;
  private final SubjectRepository subjects;
  private final TeachingAssignmentRepository assignments;
  private final TimetableSlotRepository timetableSlots;
  private final DeleteDependencyClient deleteDependencies;

  public AcademicStructureService(
      AcademicClassRepository classes,
      ClassSectionRepository sections,
      SubjectRepository subjects,
      TeachingAssignmentRepository assignments,
      TimetableSlotRepository timetableSlots,
      DeleteDependencyClient deleteDependencies) {
    this.classes = classes;
    this.sections = sections;
    this.subjects = subjects;
    this.assignments = assignments;
    this.timetableSlots = timetableSlots;
    this.deleteDependencies = deleteDependencies;
  }

  // ---- bootstrap / overview -------------------------------------------------

  @Transactional(readOnly = true)
  public Map<String, Object> bootstrap() {
    TenantScope scope = TenantContext.require();
    String org = scope.organizationId();
    return Map.of(
        "organizationId", org,
        "classCount", classes.countByOrganizationId(org),
        "sectionCount", sections.countByOrganizationId(org),
        "subjectCount", subjects.countByOrganizationId(org),
        "canManage", SchoolPermissions.canManageAcademicStructure(scope));
  }

  // ---- classes --------------------------------------------------------------

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listClasses() {
    TenantScope scope = TenantContext.require();
    List<AcademicClassEntity> found =
        hasSessionScope(scope)
            ? classes.findByOrganizationIdAndBranchIdAndAcademicSessionIdOrderBySequenceNoAscNameAsc(
                scope.organizationId(), scope.branchId(), scope.academicSessionId())
            : classes.findByOrganizationIdOrderBySequenceNoAscNameAsc(scope.organizationId());
    return found.stream()
        .map(AcademicMapper::classToMap)
        .sorted(classListOrder())
        .collect(Collectors.toList());
  }

  /**
   * Classes for admission. The school's own row is used when it already means a
   * standard step. Missing steps are suggestions until the school saves them.
   * An inactive row hides that step.
   *
   * <p>Suggested numbered names use the school's level noun (Grade / Class /
   * Standard), inferred from existing rows when {@code levelNoun} is blank.
   */
  @Transactional(readOnly = true)
  public List<Map<String, Object>> classCatalog() {
    return classCatalog(null);
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> classCatalog(String levelNoun) {
    List<AcademicClassEntity> rows = loadClasses(TenantContext.require());
    String noun = resolveLevelNoun(levelNoun, rows);
    Map<String, AcademicClassEntity> byKey = new LinkedHashMap<>();
    List<AcademicClassEntity> custom = new ArrayList<>();
    for (AcademicClassEntity row : rows) {
      String key = AcademicLadder.key(row.getName());
      AcademicLadder.Step step = AcademicLadder.find(key);
      if (step == null) {
        custom.add(row);
        continue;
      }
      AcademicClassEntity current = byKey.get(key);
      if (current == null || preferClass(row, current)) {
        byKey.put(key, row);
      }
    }

    List<Map<String, Object>> out = new ArrayList<>();
    for (AcademicLadder.Step step : AcademicLadder.STEPS) {
      AcademicClassEntity existing = byKey.get(step.key());
      if (existing != null) {
        if (!active(existing.getStatus())) {
          continue;
        }
        Map<String, Object> mapped = AcademicMapper.classToMap(existing);
        mapped.put("sequenceNo", step.sequence());
        mapped.put("suggested", false);
        mapped.put("ladderKey", step.key());
        out.add(mapped);
        continue;
      }
      Map<String, Object> suggested = new LinkedHashMap<>();
      suggested.put("id", null);
      suggested.put("name", AcademicLadder.displayName(step, noun));
      suggested.put("sequenceNo", step.sequence());
      suggested.put("status", "SUGGESTED");
      suggested.put("suggested", true);
      suggested.put("ladderKey", step.key());
      out.add(suggested);
    }
    for (AcademicClassEntity extra : custom) {
      if (!active(extra.getStatus())) {
        continue;
      }
      Map<String, Object> mapped = AcademicMapper.classToMap(extra);
      mapped.put("suggested", false);
      out.add(mapped);
    }
    out.sort(
        Comparator.comparingInt((Map<String, Object> row) -> intValue(row.get("sequenceNo")))
            .thenComparing(row -> String.valueOf(row.get("name")), String.CASE_INSENSITIVE_ORDER));
    return out;
  }

  /**
   * Creates missing standard ladder steps for the current session. Does not force a
   * full 1–12 set unless those steps are missing and requested — call with no {@code keys}
   * to offer all missing suggestions, or pass specific ladder keys.
   *
   * <p>Also repairs {@code sequenceNo} on existing ladder-matched rows so pickers
   * follow academic order rather than alpha-only / stale sequences.
   */
  @Transactional
  public Map<String, Object> ensureLadder(Map<String, Object> body) {
    TenantScope scope = requireStaff();
    List<AcademicClassEntity> existing = loadClasses(scope);
    String noun = resolveLevelNoun(RequestValues.str(body, "levelNoun"), existing);
    java.util.Set<String> onlyKeys = requestedKeys(body);

    Map<String, AcademicClassEntity> byKey = new LinkedHashMap<>();
    for (AcademicClassEntity row : existing) {
      String key = AcademicLadder.key(row.getName());
      AcademicLadder.Step step = AcademicLadder.find(key);
      if (step == null) {
        continue;
      }
      AcademicClassEntity current = byKey.get(key);
      if (current == null || preferClass(row, current)) {
        byKey.put(key, row);
      }
    }

    List<Map<String, Object>> created = new ArrayList<>();
    List<Map<String, Object>> repaired = new ArrayList<>();
    List<String> skipped = new ArrayList<>();

    for (AcademicClassEntity row : existing) {
      String key = AcademicLadder.key(row.getName());
      AcademicLadder.Step step = AcademicLadder.find(key);
      if (step == null) {
        continue;
      }
      if (row.getSequenceNo() != step.sequence()) {
        row.setSequenceNo(step.sequence());
        row.setUpdatedAt(Instant.now());
        repaired.add(AcademicMapper.classToMap(classes.save(row)));
      }
    }

    for (AcademicLadder.Step step : AcademicLadder.STEPS) {
      if (onlyKeys != null && !onlyKeys.contains(step.key())) {
        continue;
      }
      AcademicClassEntity have = byKey.get(step.key());
      if (have != null) {
        skipped.add(step.key());
        continue;
      }
      AcademicClassEntity e = new AcademicClassEntity();
      e.setId(UUID.randomUUID());
      stampTenant(e, scope);
      e.setName(AcademicLadder.displayName(step, noun));
      e.setSequenceNo(step.sequence());
      e.setStatus("ACTIVE");
      created.add(AcademicMapper.classToMap(classes.save(e)));
    }

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("levelNoun", noun);
    out.put("created", created);
    out.put("repaired", repaired);
    out.put("skipped", skipped);
    out.put("createdCount", created.size());
    return out;
  }

  @Transactional
  public Map<String, Object> createClass(Map<String, Object> body) {
    TenantScope scope = requireStaff();
    String name = RequestValues.str(body, "name");
    if (name == null) {
      throw AcademicException.badRequest("Class name is required");
    }
    rejectDuplicateClass(scope, name);
    AcademicClassEntity e = new AcademicClassEntity();
    e.setId(UUID.randomUUID());
    stampTenant(e, scope);
    e.setName(name);
    e.setCode(RequestValues.str(body, "code"));
    int requestedSeq = RequestValues.intOr(body, "sequenceNo", 0);
    AcademicLadder.Step step = AcademicLadder.find(AcademicLadder.key(name));
    e.setSequenceNo(step != null && requestedSeq == 0 ? step.sequence() : requestedSeq);
    e.setStatus(RequestValues.strOr(body, "status", "ACTIVE"));
    e.setAttributes(RequestValues.map(body, "attributes"));
    return AcademicMapper.classToMap(classes.save(e));
  }

  @Transactional
  public Map<String, Object> updateClass(UUID id, Map<String, Object> body) {
    TenantScope scope = requireStaff();
    AcademicClassEntity e =
        classes
            .findByIdAndOrganizationId(id, scope.organizationId())
            .orElseThrow(() -> AcademicException.notFound("Class"));
    if (RequestValues.str(body, "name") != null) {
      String next = RequestValues.str(body, "name");
      String key = AcademicLadder.key(next);
      for (AcademicClassEntity other : loadClasses(scope)) {
        if (!other.getId().equals(e.getId()) && key.equals(AcademicLadder.key(other.getName()))) {
          throw AcademicException.badRequest("Class already exists: " + other.getName());
        }
      }
      e.setName(next);
    }
    if (body.containsKey("code")) {
      e.setCode(RequestValues.str(body, "code"));
    }
    if (body.containsKey("sequenceNo")) {
      e.setSequenceNo(RequestValues.intOr(body, "sequenceNo", e.getSequenceNo()));
    }
    if (RequestValues.str(body, "status") != null) {
      e.setStatus(RequestValues.str(body, "status"));
    }
    if (body.containsKey("attributes")) {
      e.setAttributes(RequestValues.map(body, "attributes"));
    }
    e.setUpdatedAt(Instant.now());
    return AcademicMapper.classToMap(classes.save(e));
  }

  @Transactional
  public void deleteClass(UUID id) {
    TenantScope scope = requireStaff();
    AcademicClassEntity e =
        classes
            .findByIdAndOrganizationId(id, scope.organizationId())
            .orElseThrow(() -> AcademicException.notFound("Class"));
    if (!sections.findByOrganizationIdAndClassIdOrderByNameAsc(scope.organizationId(), id).isEmpty()) {
      throw AcademicException.badRequest(AcademicDeleteMessages.CLASS_HAS_SECTIONS);
    }
    // D4a: refuse when enrolled labels still reference this class (class-only or classApplied).
    if (deleteDependencies.hasEnrolledStudents(scope, List.of(e.getName()))) {
      throw AcademicException.badRequest(AcademicDeleteMessages.CLASS_HAS_STUDENTS);
    }
    classes.delete(e);
  }

  // ---- sections -------------------------------------------------------------

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listSections(UUID classId) {
    TenantScope scope = TenantContext.require();
    List<ClassSectionEntity> found =
        classId != null
            ? sections.findByOrganizationIdAndClassIdOrderByNameAsc(scope.organizationId(), classId)
            : hasSessionScope(scope)
                ? sections.findByOrganizationIdAndBranchIdAndAcademicSessionIdOrderByNameAsc(
                    scope.organizationId(), scope.branchId(), scope.academicSessionId())
                : sections.findByOrganizationIdOrderByNameAsc(scope.organizationId());
    return found.stream().map(AcademicMapper::sectionToMap).collect(Collectors.toList());
  }

  @Transactional
  public Map<String, Object> createSection(Map<String, Object> body) {
    TenantScope scope = requireStaff();
    String name = RequestValues.str(body, "name");
    UUID classId = RequestValues.uuid(body, "classId");
    if (name == null || classId == null) {
      throw AcademicException.badRequest("Section name and classId are required");
    }
    classes
        .findByIdAndOrganizationId(classId, scope.organizationId())
        .orElseThrow(() -> AcademicException.badRequest("Unknown classId"));
    rejectDuplicateSection(scope, classId, name);
    ClassSectionEntity e = new ClassSectionEntity();
    e.setId(UUID.randomUUID());
    stampTenant(e, scope);
    e.setClassId(classId);
    e.setName(name);
    e.setCode(RequestValues.str(body, "code"));
    e.setStudentLabel(RequestValues.str(body, "studentLabel"));
    e.setClassTeacherUsername(RequestValues.str(body, "classTeacherUsername"));
    e.setRoom(RequestValues.str(body, "room"));
    e.setCapacity(RequestValues.intOrNull(body, "capacity"));
    e.setStatus(RequestValues.strOr(body, "status", "ACTIVE"));
    e.setAttributes(RequestValues.map(body, "attributes"));
    return AcademicMapper.sectionToMap(sections.save(e));
  }

  @Transactional
  public Map<String, Object> updateSection(UUID id, Map<String, Object> body) {
    TenantScope scope = requireStaff();
    ClassSectionEntity e =
        sections
            .findByIdAndOrganizationId(id, scope.organizationId())
            .orElseThrow(() -> AcademicException.notFound("Section"));
    if (RequestValues.str(body, "name") != null) {
      e.setName(RequestValues.str(body, "name"));
    }
    if (body.containsKey("code")) {
      e.setCode(RequestValues.str(body, "code"));
    }
    if (body.containsKey("studentLabel")) {
      e.setStudentLabel(RequestValues.str(body, "studentLabel"));
    }
    if (body.containsKey("classTeacherUsername")) {
      e.setClassTeacherUsername(RequestValues.str(body, "classTeacherUsername"));
    }
    if (body.containsKey("room")) {
      e.setRoom(RequestValues.str(body, "room"));
    }
    if (body.containsKey("capacity")) {
      e.setCapacity(RequestValues.intOrNull(body, "capacity"));
    }
    if (RequestValues.str(body, "status") != null) {
      e.setStatus(RequestValues.str(body, "status"));
    }
    if (body.containsKey("attributes")) {
      e.setAttributes(RequestValues.map(body, "attributes"));
    }
    e.setUpdatedAt(Instant.now());
    return AcademicMapper.sectionToMap(sections.save(e));
  }

  @Transactional
  public void deleteSection(UUID id) {
    TenantScope scope = requireStaff();
    ClassSectionEntity e =
        sections
            .findByIdAndOrganizationId(id, scope.organizationId())
            .orElseThrow(() -> AcademicException.notFound("Section"));
    refuseSectionHardDelete(scope, e);
    for (TeachingAssignmentEntity a :
        assignments.findByOrganizationIdAndSectionId(scope.organizationId(), id)) {
      assignments.delete(a);
    }
    sections.delete(e);
  }

  private void refuseSectionHardDelete(TenantScope scope, ClassSectionEntity section) {
    UUID sectionId = section.getId();
    if (timetableSlots.existsByOrganizationIdAndSectionId(scope.organizationId(), sectionId)) {
      throw AcademicException.badRequest(AcademicDeleteMessages.SECTION_HAS_TIMETABLE);
    }
    if (deleteDependencies.hasAttendanceSessions(scope, sectionId)) {
      throw AcademicException.badRequest(AcademicDeleteMessages.SECTION_HAS_ATTENDANCE);
    }
    if (deleteDependencies.hasExamDefinitions(scope, sectionId)) {
      throw AcademicException.badRequest(AcademicDeleteMessages.SECTION_HAS_EXAMS);
    }
    Set<String> labels = sectionEnrollmentLabels(scope, section);
    if (deleteDependencies.hasEnrolledStudents(scope, labels)) {
      throw AcademicException.badRequest(AcademicDeleteMessages.SECTION_HAS_STUDENTS);
    }
  }

  private Set<String> sectionEnrollmentLabels(TenantScope scope, ClassSectionEntity section) {
    Set<String> labels = new LinkedHashSet<>();
    if (section.getStudentLabel() != null && !section.getStudentLabel().isBlank()) {
      labels.add(section.getStudentLabel().trim());
    }
    String className =
        classes
            .findByIdAndOrganizationId(section.getClassId(), scope.organizationId())
            .map(AcademicClassEntity::getName)
            .orElse(null);
    String sectionName = section.getName() == null ? "" : section.getName().trim();
    if (className != null && !className.isBlank() && !sectionName.isEmpty()) {
      labels.add(className.trim() + "-" + sectionName);
      labels.add(className.trim() + " - " + sectionName);
    }
    return labels;
  }

  // ---- subjects -------------------------------------------------------------

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listSubjects() {
    TenantScope scope = TenantContext.require();
    List<SubjectEntity> found =
        hasSessionScope(scope)
            ? subjects.findByOrganizationIdAndBranchIdAndAcademicSessionIdOrderByNameAsc(
                scope.organizationId(), scope.branchId(), scope.academicSessionId())
            : subjects.findByOrganizationIdOrderByNameAsc(scope.organizationId());
    return found.stream()
        .map(AcademicMapper::subjectToMap)
        .collect(Collectors.toList());
  }

  @Transactional
  public Map<String, Object> createSubject(Map<String, Object> body) {
    TenantScope scope = requireStaff();
    String name = RequestValues.str(body, "name");
    if (name == null) {
      throw AcademicException.badRequest("Subject name is required");
    }
    SubjectEntity e = new SubjectEntity();
    e.setId(UUID.randomUUID());
    stampTenant(e, scope);
    e.setName(name);
    e.setCode(RequestValues.str(body, "code"));
    e.setSubjectType(RequestValues.strOr(body, "subjectType", "CORE"));
    e.setStatus(RequestValues.strOr(body, "status", "ACTIVE"));
    e.setAttributes(RequestValues.map(body, "attributes"));
    return AcademicMapper.subjectToMap(subjects.save(e));
  }

  @Transactional
  public Map<String, Object> updateSubject(UUID id, Map<String, Object> body) {
    TenantScope scope = requireStaff();
    SubjectEntity e =
        subjects
            .findByIdAndOrganizationId(id, scope.organizationId())
            .orElseThrow(() -> AcademicException.notFound("Subject"));
    if (RequestValues.str(body, "name") != null) {
      e.setName(RequestValues.str(body, "name"));
    }
    if (body.containsKey("code")) {
      e.setCode(RequestValues.str(body, "code"));
    }
    if (RequestValues.str(body, "subjectType") != null) {
      e.setSubjectType(RequestValues.str(body, "subjectType"));
    }
    if (RequestValues.str(body, "status") != null) {
      e.setStatus(RequestValues.str(body, "status"));
    }
    if (body.containsKey("attributes")) {
      e.setAttributes(RequestValues.map(body, "attributes"));
    }
    e.setUpdatedAt(Instant.now());
    return AcademicMapper.subjectToMap(subjects.save(e));
  }

  @Transactional
  public void deleteSubject(UUID id) {
    TenantScope scope = requireStaff();
    SubjectEntity e =
        subjects
            .findByIdAndOrganizationId(id, scope.organizationId())
            .orElseThrow(() -> AcademicException.notFound("Subject"));
    subjects.delete(e);
  }

  // ---- teaching assignments -------------------------------------------------

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listAssignments(UUID sectionId) {
    TenantScope scope = TenantContext.require();
    List<TeachingAssignmentEntity> found =
        sectionId != null
            ? assignments.findByOrganizationIdAndSectionId(scope.organizationId(), sectionId)
            : assignments.findByOrganizationIdOrderByCreatedAtDesc(scope.organizationId());
    return found.stream().map(AcademicMapper::assignmentToMap).collect(Collectors.toList());
  }

  @Transactional
  public Map<String, Object> createAssignment(Map<String, Object> body) {
    TenantScope scope = requireStaff();
    UUID sectionId = RequestValues.uuid(body, "sectionId");
    String teacher = RequestValues.str(body, "teacherUsername");
    if (sectionId == null || teacher == null) {
      throw AcademicException.badRequest("sectionId and teacherUsername are required");
    }
    ClassSectionEntity section =
        sections
            .findByIdAndOrganizationId(sectionId, scope.organizationId())
            .orElseThrow(() -> AcademicException.badRequest("Unknown sectionId"));
    UUID subjectId = RequestValues.uuid(body, "subjectId");
    if (subjectId != null) {
      subjects
          .findByIdAndOrganizationId(subjectId, scope.organizationId())
          .orElseThrow(() -> AcademicException.badRequest("Unknown subjectId"));
    }
    TeachingAssignmentEntity e = new TeachingAssignmentEntity();
    e.setId(UUID.randomUUID());
    stampTenant(e, scope);
    e.setSectionId(sectionId);
    e.setSubjectId(subjectId);
    e.setTeacherUsername(teacher);
    e.setClassTeacher(RequestValues.bool(body, "classTeacher"));
    e.setWeeklyPeriods(Math.max(1, RequestValues.intOr(body, "weeklyPeriods", 4)));
    e.setMaxDailyPeriods(Math.max(1, RequestValues.intOr(body, "maxDailyPeriods", 2)));
    e.setPreferredRoom(RequestValues.str(body, "preferredRoom"));
    e.setUnavailableSlots(listOfMaps(body.get("unavailableSlots")));
    e.setStatus(RequestValues.strOr(body, "status", "ACTIVE"));
    TeachingAssignmentEntity saved = assignments.save(e);
    if (saved.isClassTeacher()) {
      section.setClassTeacherUsername(teacher);
      section.setUpdatedAt(Instant.now());
      sections.save(section);
    }
    return AcademicMapper.assignmentToMap(saved);
  }

  @Transactional
  public Map<String, Object> updateAssignment(UUID id, Map<String, Object> body) {
    TenantScope scope = requireStaff();
    TeachingAssignmentEntity e =
        assignments
            .findByIdAndOrganizationId(id, scope.organizationId())
            .orElseThrow(() -> AcademicException.notFound("Assignment"));
    if (body.containsKey("weeklyPeriods")) {
      e.setWeeklyPeriods(Math.max(1, RequestValues.intOr(body, "weeklyPeriods", e.getWeeklyPeriods())));
    }
    if (body.containsKey("maxDailyPeriods")) {
      e.setMaxDailyPeriods(
          Math.max(1, RequestValues.intOr(body, "maxDailyPeriods", e.getMaxDailyPeriods())));
    }
    if (body.containsKey("preferredRoom")) {
      e.setPreferredRoom(RequestValues.str(body, "preferredRoom"));
    }
    if (body.containsKey("unavailableSlots")) {
      e.setUnavailableSlots(listOfMaps(body.get("unavailableSlots")));
    }
    if (body.containsKey("status")) {
      e.setStatus(RequestValues.strOr(body, "status", e.getStatus()));
    }
    e.setUpdatedAt(Instant.now());
    return AcademicMapper.assignmentToMap(assignments.save(e));
  }

  @Transactional
  public void deleteAssignment(UUID id) {
    TenantScope scope = requireStaff();
    TeachingAssignmentEntity e =
        assignments
            .findByIdAndOrganizationId(id, scope.organizationId())
            .orElseThrow(() -> AcademicException.notFound("Assignment"));
    assignments.delete(e);
  }

  // ---- helpers --------------------------------------------------------------

  /** CSM-3 / D6 — config admin or {@code MANAGE_ACADEMIC_STRUCTURE}; not {@code MANAGE_ADMISSIONS}. */
  private TenantScope requireStaff() {
    TenantScope scope = TenantContext.require();
    SchoolPermissions.requireManageAcademicStructure(scope);
    return scope;
  }

  private List<AcademicClassEntity> loadClasses(TenantScope scope) {
    return hasSessionScope(scope)
        ? classes.findByOrganizationIdAndBranchIdAndAcademicSessionIdOrderBySequenceNoAscNameAsc(
            scope.organizationId(), scope.branchId(), scope.academicSessionId())
        : classes.findByOrganizationIdOrderBySequenceNoAscNameAsc(scope.organizationId());
  }

  private void rejectDuplicateClass(TenantScope scope, String name) {
    String key = AcademicLadder.key(name);
    for (AcademicClassEntity existing : loadClasses(scope)) {
      if (key.equals(AcademicLadder.key(existing.getName()))) {
        throw AcademicException.badRequest("Class already exists: " + existing.getName());
      }
    }
  }

  private void rejectDuplicateSection(TenantScope scope, UUID classId, String name) {
    String wanted = name.trim().toLowerCase(Locale.ROOT);
    for (ClassSectionEntity existing :
        sections.findByOrganizationIdAndClassIdOrderByNameAsc(scope.organizationId(), classId)) {
      if (existing.getName() != null && existing.getName().trim().toLowerCase(Locale.ROOT).equals(wanted)) {
        throw AcademicException.badRequest("Section already exists: " + existing.getName());
      }
    }
  }

  private static boolean preferClass(AcademicClassEntity candidate, AcademicClassEntity current) {
    boolean candidateActive = active(candidate.getStatus());
    boolean currentActive = active(current.getStatus());
    if (candidateActive != currentActive) {
      return candidateActive;
    }
    return candidate.getSequenceNo() < current.getSequenceNo();
  }

  private static boolean active(String status) {
    return status == null || status.isBlank() || "ACTIVE".equalsIgnoreCase(status);
  }

  private static String resolveLevelNoun(String requested, List<AcademicClassEntity> rows) {
    if (requested != null && !requested.isBlank()) {
      return AcademicLadder.normalizeLevelNoun(requested);
    }
    List<String> names = new ArrayList<>();
    for (AcademicClassEntity row : rows) {
      names.add(row.getName());
    }
    return AcademicLadder.inferLevelNoun(names);
  }

  private static java.util.Set<String> requestedKeys(Map<String, Object> body) {
    if (body == null || !body.containsKey("keys")) {
      return null;
    }
    Object raw = body.get("keys");
    if (!(raw instanceof List<?> list) || list.isEmpty()) {
      return null;
    }
    java.util.LinkedHashSet<String> keys = new java.util.LinkedHashSet<>();
    for (Object item : list) {
      if (item == null) {
        continue;
      }
      String key = String.valueOf(item).trim();
      if (!key.isEmpty()) {
        keys.add(key);
      }
    }
    return keys.isEmpty() ? null : keys;
  }

  private static Comparator<Map<String, Object>> classListOrder() {
    return Comparator.comparingInt(
            (Map<String, Object> row) ->
                AcademicLadder.effectiveSequence(
                    String.valueOf(row.get("name")), intValue(row.get("sequenceNo"))))
        .thenComparing(row -> String.valueOf(row.get("name")), String.CASE_INSENSITIVE_ORDER);
  }

  private static int intValue(Object raw) {
    if (raw instanceof Number number) {
      return number.intValue();
    }
    return 0;
  }

  private static boolean hasSessionScope(TenantScope scope) {
    return scope.branchId() != null
        && !scope.branchId().isBlank()
        && scope.academicSessionId() != null
        && !scope.academicSessionId().isBlank();
  }

  private static List<Map<String, Object>> listOfMaps(Object raw) {
    List<Map<String, Object>> out = new ArrayList<>();
    if (!(raw instanceof List<?> list)) {
      return out;
    }
    for (Object item : list) {
      if (item instanceof Map<?, ?> map) {
        Map<String, Object> copy = new java.util.LinkedHashMap<>();
        map.forEach((key, value) -> copy.put(String.valueOf(key), value));
        out.add(copy);
      }
    }
    return out;
  }

  private static void stampTenant(AcademicClassEntity e, TenantScope scope) {
    e.setOrganizationId(scope.organizationId());
    e.setBranchId(scope.branchId());
    e.setAcademicSessionId(scope.academicSessionId());
  }

  private static void stampTenant(ClassSectionEntity e, TenantScope scope) {
    e.setOrganizationId(scope.organizationId());
    e.setBranchId(scope.branchId());
    e.setAcademicSessionId(scope.academicSessionId());
  }

  private static void stampTenant(SubjectEntity e, TenantScope scope) {
    e.setOrganizationId(scope.organizationId());
    e.setBranchId(scope.branchId());
    e.setAcademicSessionId(scope.academicSessionId());
  }

  private static void stampTenant(TeachingAssignmentEntity e, TenantScope scope) {
    e.setOrganizationId(scope.organizationId());
    e.setBranchId(scope.branchId());
    e.setAcademicSessionId(scope.academicSessionId());
  }
}
