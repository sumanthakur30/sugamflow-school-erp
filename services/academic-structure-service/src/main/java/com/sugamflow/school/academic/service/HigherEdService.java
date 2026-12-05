package com.sugamflow.school.academic.service;

import com.sugamflow.school.academic.persistence.entity.AcademicDepartmentEntity;
import com.sugamflow.school.academic.persistence.entity.AcademicProgramEntity;
import com.sugamflow.school.academic.persistence.entity.AcademicTermEntity;
import com.sugamflow.school.academic.persistence.entity.CourseCatalogEntity;
import com.sugamflow.school.academic.persistence.entity.FacultyWorkloadEntity;
import com.sugamflow.school.academic.persistence.entity.PlacementDriveEntity;
import com.sugamflow.school.academic.persistence.entity.ProgramCohortEntity;
import com.sugamflow.school.academic.persistence.entity.StudentCourseRegistrationEntity;
import com.sugamflow.school.academic.persistence.repo.AcademicDepartmentRepository;
import com.sugamflow.school.academic.persistence.repo.AcademicProgramRepository;
import com.sugamflow.school.academic.persistence.repo.AcademicTermRepository;
import com.sugamflow.school.academic.persistence.repo.CourseCatalogRepository;
import com.sugamflow.school.academic.persistence.repo.FacultyWorkloadRepository;
import com.sugamflow.school.academic.persistence.repo.PlacementDriveRepository;
import com.sugamflow.school.academic.persistence.repo.ProgramCohortRepository;
import com.sugamflow.school.academic.persistence.repo.StudentCourseRegistrationRepository;
import com.sugamflow.school.academic.web.AcademicException;
import com.sugamflow.school.common.security.PersonaRoles;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Higher-Ed academic CRUD. Leaves K-12 class/section tables untouched. */
@Service
public class HigherEdService {

  private final AcademicDepartmentRepository departments;
  private final AcademicProgramRepository programs;
  private final AcademicTermRepository terms;
  private final ProgramCohortRepository cohorts;
  private final CourseCatalogRepository courses;
  private final StudentCourseRegistrationRepository registrations;
  private final FacultyWorkloadRepository workloads;
  private final PlacementDriveRepository placements;

  public HigherEdService(
      AcademicDepartmentRepository departments,
      AcademicProgramRepository programs,
      AcademicTermRepository terms,
      ProgramCohortRepository cohorts,
      CourseCatalogRepository courses,
      StudentCourseRegistrationRepository registrations,
      FacultyWorkloadRepository workloads,
      PlacementDriveRepository placements) {
    this.departments = departments;
    this.programs = programs;
    this.terms = terms;
    this.cohorts = cohorts;
    this.courses = courses;
    this.registrations = registrations;
    this.workloads = workloads;
    this.placements = placements;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> bootstrap(String institutionMode) {
    TenantScope scope = TenantContext.require();
    String org = scope.organizationId();
    String mode = InstitutionMode.normalize(institutionMode);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("institutionMode", mode);
    out.put("labels", InstitutionTerminology.labelsFor(mode));
    out.put("departmentCount", departments.countByOrganizationId(org));
    out.put("programCount", programs.countByOrganizationId(org));
    out.put("courseCount", courses.countByOrganizationId(org));
    out.put("registrationCount", registrations.countByOrganizationId(org));
    out.put("canManage", !PersonaRoles.isRelationshipRestricted(scope.roleCode()));
    return out;
  }

  // ---- departments ----------------------------------------------------------

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listDepartments() {
    TenantScope scope = TenantContext.require();
    return departments.findByOrganizationIdOrderByNameAsc(scope.organizationId()).stream()
        .map(this::departmentMap)
        .collect(Collectors.toList());
  }

  @Transactional
  public Map<String, Object> saveDepartment(Map<String, Object> body) {
    TenantScope scope = requireWrite();
    UUID id = RequestValues.uuid(body, "id");
    AcademicDepartmentEntity e =
        id == null
            ? newDepartment(scope)
            : departments
                .findByIdAndOrganizationId(id, scope.organizationId())
                .orElseThrow(() -> new AcademicException("NOT_FOUND", "Department not found"));
    e.setCode(requireCode(body, "code"));
    e.setName(requireName(body));
    e.setHeadUsername(RequestValues.str(body, "headUsername"));
    e.setStatus(RequestValues.strOr(body, "status", "ACTIVE"));
    e.setAttributes(RequestValues.map(body, "attributes"));
    e.setUpdatedAt(Instant.now());
    return departmentMap(departments.save(e));
  }

  // ---- programs -------------------------------------------------------------

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listPrograms(UUID departmentId) {
    TenantScope scope = TenantContext.require();
    List<AcademicProgramEntity> rows =
        departmentId == null
            ? programs.findByOrganizationIdOrderByNameAsc(scope.organizationId())
            : programs.findByOrganizationIdAndDepartmentIdOrderByNameAsc(
                scope.organizationId(), departmentId);
    return rows.stream().map(this::programMap).collect(Collectors.toList());
  }

  @Transactional
  public Map<String, Object> saveProgram(Map<String, Object> body) {
    TenantScope scope = requireWrite();
    UUID id = RequestValues.uuid(body, "id");
    AcademicProgramEntity e =
        id == null
            ? newProgram(scope)
            : programs
                .findByIdAndOrganizationId(id, scope.organizationId())
                .orElseThrow(() -> new AcademicException("NOT_FOUND", "Program not found"));
    UUID departmentId = RequestValues.uuid(body, "departmentId");
    if (departmentId == null) {
      throw new AcademicException("VALIDATION", "departmentId is required");
    }
    departments
        .findByIdAndOrganizationId(departmentId, scope.organizationId())
        .orElseThrow(() -> new AcademicException("VALIDATION", "departmentId is invalid"));
    e.setDepartmentId(departmentId);
    e.setCode(requireCode(body, "code"));
    e.setName(requireName(body));
    e.setDegreeLevel(RequestValues.strOr(body, "degreeLevel", "UG"));
    e.setDurationTerms(RequestValues.intOr(body, "durationTerms", 8));
    e.setTotalCredits(decimal(body.get("totalCredits")));
    e.setStatus(RequestValues.strOr(body, "status", "ACTIVE"));
    e.setAttributes(RequestValues.map(body, "attributes"));
    e.setUpdatedAt(Instant.now());
    return programMap(programs.save(e));
  }

  // ---- terms ----------------------------------------------------------------

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listTerms(UUID programId) {
    TenantScope scope = TenantContext.require();
    List<AcademicTermEntity> rows =
        programId == null
            ? terms.findByOrganizationIdOrderByTermNoAscNameAsc(scope.organizationId())
            : terms.findByOrganizationIdAndProgramIdOrderByTermNoAsc(
                scope.organizationId(), programId);
    return rows.stream().map(this::termMap).collect(Collectors.toList());
  }

  @Transactional
  public Map<String, Object> saveTerm(Map<String, Object> body) {
    TenantScope scope = requireWrite();
    UUID id = RequestValues.uuid(body, "id");
    AcademicTermEntity e =
        id == null
            ? newTerm(scope)
            : terms
                .findByIdAndOrganizationId(id, scope.organizationId())
                .orElseThrow(() -> new AcademicException("NOT_FOUND", "Term not found"));
    e.setProgramId(RequestValues.uuid(body, "programId"));
    e.setTermType(RequestValues.strOr(body, "termType", "SEMESTER"));
    e.setTermNo(RequestValues.intOr(body, "termNo", 1));
    e.setName(requireName(body));
    e.setCode(RequestValues.str(body, "code"));
    e.setAcademicSessionId(
        RequestValues.strOr(body, "academicSessionId", scope.academicSessionId()));
    e.setStartDate(date(body.get("startDate")));
    e.setEndDate(date(body.get("endDate")));
    e.setStatus(RequestValues.strOr(body, "status", "ACTIVE"));
    e.setAttributes(RequestValues.map(body, "attributes"));
    e.setUpdatedAt(Instant.now());
    return termMap(terms.save(e));
  }

  // ---- cohorts --------------------------------------------------------------

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listCohorts(UUID programId) {
    TenantScope scope = TenantContext.require();
    List<ProgramCohortEntity> rows =
        programId == null
            ? cohorts.findByOrganizationIdOrderByBatchLabelAsc(scope.organizationId())
            : cohorts.findByOrganizationIdAndProgramIdOrderByBatchLabelAsc(
                scope.organizationId(), programId);
    return rows.stream().map(this::cohortMap).collect(Collectors.toList());
  }

  @Transactional
  public Map<String, Object> saveCohort(Map<String, Object> body) {
    TenantScope scope = requireWrite();
    UUID id = RequestValues.uuid(body, "id");
    ProgramCohortEntity e =
        id == null
            ? newCohort(scope)
            : cohorts
                .findByIdAndOrganizationId(id, scope.organizationId())
                .orElseThrow(() -> new AcademicException("NOT_FOUND", "Cohort not found"));
    UUID programId = RequestValues.uuid(body, "programId");
    if (programId == null) {
      throw new AcademicException("VALIDATION", "programId is required");
    }
    e.setProgramId(programId);
    String batch = RequestValues.str(body, "batchLabel");
    if (batch == null) {
      throw new AcademicException("VALIDATION", "batchLabel is required");
    }
    e.setBatchLabel(batch);
    e.setEntryYear(RequestValues.intOrNull(body, "entryYear"));
    e.setExitYear(RequestValues.intOrNull(body, "exitYear"));
    e.setStatus(RequestValues.strOr(body, "status", "ACTIVE"));
    e.setAttributes(RequestValues.map(body, "attributes"));
    e.setUpdatedAt(Instant.now());
    return cohortMap(cohorts.save(e));
  }

  // ---- courses --------------------------------------------------------------

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listCourses(UUID programId) {
    TenantScope scope = TenantContext.require();
    List<CourseCatalogEntity> rows =
        programId == null
            ? courses.findByOrganizationIdOrderByCodeAsc(scope.organizationId())
            : courses.findByOrganizationIdAndProgramIdOrderByCodeAsc(
                scope.organizationId(), programId);
    return rows.stream().map(this::courseMap).collect(Collectors.toList());
  }

  @Transactional
  public Map<String, Object> saveCourse(Map<String, Object> body) {
    TenantScope scope = requireWrite();
    UUID id = RequestValues.uuid(body, "id");
    CourseCatalogEntity e =
        id == null
            ? newCourse(scope)
            : courses
                .findByIdAndOrganizationId(id, scope.organizationId())
                .orElseThrow(() -> new AcademicException("NOT_FOUND", "Course not found"));
    e.setDepartmentId(RequestValues.uuid(body, "departmentId"));
    e.setProgramId(RequestValues.uuid(body, "programId"));
    e.setCode(requireCode(body, "code"));
    e.setName(requireName(body));
    e.setCourseType(RequestValues.strOr(body, "courseType", "CORE"));
    e.setLectureHours(RequestValues.intOr(body, "lectureHours", 0));
    e.setTutorialHours(RequestValues.intOr(body, "tutorialHours", 0));
    e.setPracticalHours(RequestValues.intOr(body, "practicalHours", 0));
    BigDecimal credits = decimal(body.get("credits"));
    e.setCredits(credits == null ? BigDecimal.ZERO : credits);
    e.setSubjectId(RequestValues.uuid(body, "subjectId"));
    e.setStatus(RequestValues.strOr(body, "status", "ACTIVE"));
    e.setAttributes(RequestValues.map(body, "attributes"));
    e.setUpdatedAt(Instant.now());
    return courseMap(courses.save(e));
  }

  // ---- registrations --------------------------------------------------------

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listRegistrations(UUID studentId, UUID termId) {
    TenantScope scope = TenantContext.require();
    List<StudentCourseRegistrationEntity> rows;
    if (studentId != null) {
      rows =
          registrations.findByOrganizationIdAndStudentIdOrderByRegisteredAtDesc(
              scope.organizationId(), studentId);
    } else if (termId != null) {
      rows =
          registrations.findByOrganizationIdAndTermIdOrderByRegisteredAtDesc(
              scope.organizationId(), termId);
    } else {
      rows = registrations.findByOrganizationIdOrderByRegisteredAtDesc(scope.organizationId());
    }
    return rows.stream().map(this::registrationMap).collect(Collectors.toList());
  }

  @Transactional
  public Map<String, Object> registerCourse(Map<String, Object> body) {
    TenantScope scope = requireWrite();
    UUID studentId = RequestValues.uuid(body, "studentId");
    UUID courseId = RequestValues.uuid(body, "courseId");
    if (studentId == null || courseId == null) {
      throw new AcademicException("VALIDATION", "studentId and courseId are required");
    }
    courses
        .findByIdAndOrganizationId(courseId, scope.organizationId())
        .orElseThrow(() -> new AcademicException("VALIDATION", "courseId is invalid"));
    StudentCourseRegistrationEntity e = new StudentCourseRegistrationEntity();
    e.setId(UUID.randomUUID());
    e.setOrganizationId(scope.organizationId());
    e.setBranchId(scope.branchId());
    e.setAcademicSessionId(
        RequestValues.strOr(body, "academicSessionId", scope.academicSessionId()));
    e.setStudentId(studentId);
    e.setCourseId(courseId);
    e.setTermId(RequestValues.uuid(body, "termId"));
    e.setCohortId(RequestValues.uuid(body, "cohortId"));
    e.setRegistrationStatus(RequestValues.strOr(body, "registrationStatus", "REGISTERED"));
    e.setRegisteredAt(Instant.now());
    e.setAttributes(RequestValues.map(body, "attributes"));
    e.setCreatedAt(Instant.now());
    e.setUpdatedAt(Instant.now());
    return registrationMap(registrations.save(e));
  }

  // ---- faculty workload -----------------------------------------------------

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listWorkload(String facultyUsername) {
    TenantScope scope = TenantContext.require();
    List<FacultyWorkloadEntity> rows =
        facultyUsername == null || facultyUsername.isBlank()
            ? workloads.findByOrganizationIdOrderByFacultyUsernameAsc(scope.organizationId())
            : workloads.findByOrganizationIdAndFacultyUsernameOrderByUpdatedAtDesc(
                scope.organizationId(), facultyUsername.trim());
    return rows.stream().map(this::workloadMap).collect(Collectors.toList());
  }

  @Transactional
  public Map<String, Object> saveWorkload(Map<String, Object> body) {
    TenantScope scope = requireWrite();
    UUID id = RequestValues.uuid(body, "id");
    FacultyWorkloadEntity e =
        id == null
            ? newWorkload(scope)
            : workloads
                .findByIdAndOrganizationId(id, scope.organizationId())
                .orElseThrow(() -> new AcademicException("NOT_FOUND", "Workload row not found"));
    String faculty = RequestValues.str(body, "facultyUsername");
    if (faculty == null) {
      throw new AcademicException("VALIDATION", "facultyUsername is required");
    }
    e.setFacultyUsername(faculty);
    e.setTermId(RequestValues.uuid(body, "termId"));
    e.setCourseId(RequestValues.uuid(body, "courseId"));
    e.setAcademicSessionId(
        RequestValues.strOr(body, "academicSessionId", scope.academicSessionId()));
    e.setLectureHours(RequestValues.intOr(body, "lectureHours", 0));
    e.setTutorialHours(RequestValues.intOr(body, "tutorialHours", 0));
    e.setPracticalHours(RequestValues.intOr(body, "practicalHours", 0));
    e.setAttributes(RequestValues.map(body, "attributes"));
    e.setUpdatedAt(Instant.now());
    return workloadMap(workloads.save(e));
  }

  @Transactional(readOnly = true)
  public Map<String, Object> workloadSummary(String facultyUsername) {
    List<Map<String, Object>> rows = listWorkload(facultyUsername);
    int l = 0;
    int t = 0;
    int p = 0;
    for (Map<String, Object> row : rows) {
      l += intVal(row.get("lectureHours"));
      t += intVal(row.get("tutorialHours"));
      p += intVal(row.get("practicalHours"));
    }
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("facultyUsername", facultyUsername);
    out.put("lectureHours", l);
    out.put("tutorialHours", t);
    out.put("practicalHours", p);
    out.put("totalContactHours", l + t + p);
    out.put("rows", rows);
    return out;
  }

  // ---- placement ------------------------------------------------------------

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listPlacementDrives() {
    TenantScope scope = TenantContext.require();
    return placements.findByOrganizationIdOrderByDriveDateDesc(scope.organizationId()).stream()
        .map(this::placementMap)
        .collect(Collectors.toList());
  }

  @Transactional
  public Map<String, Object> savePlacementDrive(Map<String, Object> body) {
    TenantScope scope = requireWrite();
    UUID id = RequestValues.uuid(body, "id");
    PlacementDriveEntity e =
        id == null
            ? newPlacement(scope)
            : placements
                .findByIdAndOrganizationId(id, scope.organizationId())
                .orElseThrow(() -> new AcademicException("NOT_FOUND", "Placement drive not found"));
    String company = RequestValues.str(body, "companyName");
    if (company == null) {
      throw new AcademicException("VALIDATION", "companyName is required");
    }
    e.setCompanyName(company);
    e.setRoleTitle(RequestValues.str(body, "roleTitle"));
    e.setDriveDate(date(body.get("driveDate")));
    e.setStatus(RequestValues.strOr(body, "status", "PLANNED"));
    e.setAcademicSessionId(
        RequestValues.strOr(body, "academicSessionId", scope.academicSessionId()));
    e.setAttributes(RequestValues.map(body, "attributes"));
    e.setUpdatedAt(Instant.now());
    return placementMap(placements.save(e));
  }

  @Transactional(readOnly = true)
  public Map<String, Object> accreditationExportHooks() {
    TenantScope scope = TenantContext.require();
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("organizationId", scope.organizationId());
    out.put(
        "exports",
        List.of(
            Map.of("code", "NAAC", "label", "NAAC SSR data export", "status", "HOOK_READY"),
            Map.of("code", "NBA", "label", "NBA SAR data export", "status", "HOOK_READY"),
            Map.of("code", "NIRF", "label", "NIRF ranking data export", "status", "HOOK_READY"),
            Map.of("code", "AISHE", "label", "AISHE survey export", "status", "HOOK_READY")));
    out.put("departmentCount", departments.countByOrganizationId(scope.organizationId()));
    out.put("programCount", programs.countByOrganizationId(scope.organizationId()));
    out.put("courseCount", courses.countByOrganizationId(scope.organizationId()));
    return out;
  }

  // ---- helpers --------------------------------------------------------------

  private TenantScope requireWrite() {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaffWrite(scope);
    return scope;
  }

  private AcademicDepartmentEntity newDepartment(TenantScope scope) {
    AcademicDepartmentEntity e = new AcademicDepartmentEntity();
    e.setId(UUID.randomUUID());
    e.setOrganizationId(scope.organizationId());
    e.setBranchId(scope.branchId());
    e.setCreatedAt(Instant.now());
    return e;
  }

  private AcademicProgramEntity newProgram(TenantScope scope) {
    AcademicProgramEntity e = new AcademicProgramEntity();
    e.setId(UUID.randomUUID());
    e.setOrganizationId(scope.organizationId());
    e.setBranchId(scope.branchId());
    e.setCreatedAt(Instant.now());
    return e;
  }

  private AcademicTermEntity newTerm(TenantScope scope) {
    AcademicTermEntity e = new AcademicTermEntity();
    e.setId(UUID.randomUUID());
    e.setOrganizationId(scope.organizationId());
    e.setBranchId(scope.branchId());
    e.setAcademicSessionId(scope.academicSessionId());
    e.setCreatedAt(Instant.now());
    return e;
  }

  private ProgramCohortEntity newCohort(TenantScope scope) {
    ProgramCohortEntity e = new ProgramCohortEntity();
    e.setId(UUID.randomUUID());
    e.setOrganizationId(scope.organizationId());
    e.setBranchId(scope.branchId());
    e.setCreatedAt(Instant.now());
    return e;
  }

  private CourseCatalogEntity newCourse(TenantScope scope) {
    CourseCatalogEntity e = new CourseCatalogEntity();
    e.setId(UUID.randomUUID());
    e.setOrganizationId(scope.organizationId());
    e.setBranchId(scope.branchId());
    e.setCreatedAt(Instant.now());
    return e;
  }

  private FacultyWorkloadEntity newWorkload(TenantScope scope) {
    FacultyWorkloadEntity e = new FacultyWorkloadEntity();
    e.setId(UUID.randomUUID());
    e.setOrganizationId(scope.organizationId());
    e.setBranchId(scope.branchId());
    e.setAcademicSessionId(scope.academicSessionId());
    e.setCreatedAt(Instant.now());
    return e;
  }

  private PlacementDriveEntity newPlacement(TenantScope scope) {
    PlacementDriveEntity e = new PlacementDriveEntity();
    e.setId(UUID.randomUUID());
    e.setOrganizationId(scope.organizationId());
    e.setBranchId(scope.branchId());
    e.setAcademicSessionId(scope.academicSessionId());
    e.setCreatedAt(Instant.now());
    return e;
  }

  private String requireName(Map<String, Object> body) {
    String name = RequestValues.str(body, "name");
    if (name == null) {
      throw new AcademicException("VALIDATION", "name is required");
    }
    return name;
  }

  private String requireCode(Map<String, Object> body, String key) {
    String code = RequestValues.str(body, key);
    if (code == null) {
      throw new AcademicException("VALIDATION", key + " is required");
    }
    return code;
  }

  private BigDecimal decimal(Object raw) {
    if (raw == null) {
      return null;
    }
    if (raw instanceof BigDecimal bd) {
      return bd;
    }
    if (raw instanceof Number n) {
      return BigDecimal.valueOf(n.doubleValue());
    }
    try {
      return new BigDecimal(String.valueOf(raw).trim());
    } catch (NumberFormatException ex) {
      return null;
    }
  }

  private LocalDate date(Object raw) {
    if (raw == null) {
      return null;
    }
    if (raw instanceof LocalDate d) {
      return d;
    }
    try {
      return LocalDate.parse(String.valueOf(raw).trim());
    } catch (Exception ex) {
      return null;
    }
  }

  private int intVal(Object raw) {
    if (raw instanceof Number n) {
      return n.intValue();
    }
    return 0;
  }

  private String str(Object v) {
    return v == null ? null : String.valueOf(v);
  }

  private Map<String, Object> departmentMap(AcademicDepartmentEntity e) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", str(e.getId()));
    m.put("code", e.getCode());
    m.put("name", e.getName());
    m.put("headUsername", e.getHeadUsername());
    m.put("status", e.getStatus());
    m.put("attributes", e.getAttributes());
    m.put("createdAt", str(e.getCreatedAt()));
    m.put("updatedAt", str(e.getUpdatedAt()));
    return m;
  }

  private Map<String, Object> programMap(AcademicProgramEntity e) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", str(e.getId()));
    m.put("departmentId", str(e.getDepartmentId()));
    m.put("code", e.getCode());
    m.put("name", e.getName());
    m.put("degreeLevel", e.getDegreeLevel());
    m.put("durationTerms", e.getDurationTerms());
    m.put("totalCredits", e.getTotalCredits());
    m.put("status", e.getStatus());
    m.put("attributes", e.getAttributes());
    m.put("createdAt", str(e.getCreatedAt()));
    m.put("updatedAt", str(e.getUpdatedAt()));
    return m;
  }

  private Map<String, Object> termMap(AcademicTermEntity e) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", str(e.getId()));
    m.put("programId", str(e.getProgramId()));
    m.put("academicSessionId", e.getAcademicSessionId());
    m.put("termType", e.getTermType());
    m.put("termNo", e.getTermNo());
    m.put("name", e.getName());
    m.put("code", e.getCode());
    m.put("startDate", str(e.getStartDate()));
    m.put("endDate", str(e.getEndDate()));
    m.put("status", e.getStatus());
    m.put("attributes", e.getAttributes());
    m.put("createdAt", str(e.getCreatedAt()));
    m.put("updatedAt", str(e.getUpdatedAt()));
    return m;
  }

  private Map<String, Object> cohortMap(ProgramCohortEntity e) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", str(e.getId()));
    m.put("programId", str(e.getProgramId()));
    m.put("batchLabel", e.getBatchLabel());
    m.put("entryYear", e.getEntryYear());
    m.put("exitYear", e.getExitYear());
    m.put("status", e.getStatus());
    m.put("attributes", e.getAttributes());
    m.put("createdAt", str(e.getCreatedAt()));
    m.put("updatedAt", str(e.getUpdatedAt()));
    return m;
  }

  private Map<String, Object> courseMap(CourseCatalogEntity e) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", str(e.getId()));
    m.put("departmentId", str(e.getDepartmentId()));
    m.put("programId", str(e.getProgramId()));
    m.put("code", e.getCode());
    m.put("name", e.getName());
    m.put("courseType", e.getCourseType());
    m.put("lectureHours", e.getLectureHours());
    m.put("tutorialHours", e.getTutorialHours());
    m.put("practicalHours", e.getPracticalHours());
    m.put("ltp", e.getLectureHours() + "-" + e.getTutorialHours() + "-" + e.getPracticalHours());
    m.put("credits", e.getCredits());
    m.put("subjectId", str(e.getSubjectId()));
    m.put("status", e.getStatus());
    m.put("attributes", e.getAttributes());
    m.put("createdAt", str(e.getCreatedAt()));
    m.put("updatedAt", str(e.getUpdatedAt()));
    return m;
  }

  private Map<String, Object> registrationMap(StudentCourseRegistrationEntity e) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", str(e.getId()));
    m.put("studentId", str(e.getStudentId()));
    m.put("courseId", str(e.getCourseId()));
    m.put("termId", str(e.getTermId()));
    m.put("cohortId", str(e.getCohortId()));
    m.put("academicSessionId", e.getAcademicSessionId());
    m.put("registrationStatus", e.getRegistrationStatus());
    m.put("registeredAt", str(e.getRegisteredAt()));
    m.put("attributes", e.getAttributes());
    m.put("createdAt", str(e.getCreatedAt()));
    m.put("updatedAt", str(e.getUpdatedAt()));
    return m;
  }

  private Map<String, Object> workloadMap(FacultyWorkloadEntity e) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", str(e.getId()));
    m.put("facultyUsername", e.getFacultyUsername());
    m.put("courseId", str(e.getCourseId()));
    m.put("termId", str(e.getTermId()));
    m.put("academicSessionId", e.getAcademicSessionId());
    m.put("lectureHours", e.getLectureHours());
    m.put("tutorialHours", e.getTutorialHours());
    m.put("practicalHours", e.getPracticalHours());
    m.put("ltp", e.getLectureHours() + "-" + e.getTutorialHours() + "-" + e.getPracticalHours());
    m.put("attributes", e.getAttributes());
    m.put("createdAt", str(e.getCreatedAt()));
    m.put("updatedAt", str(e.getUpdatedAt()));
    return m;
  }

  private Map<String, Object> placementMap(PlacementDriveEntity e) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", str(e.getId()));
    m.put("companyName", e.getCompanyName());
    m.put("roleTitle", e.getRoleTitle());
    m.put("driveDate", str(e.getDriveDate()));
    m.put("status", e.getStatus());
    m.put("academicSessionId", e.getAcademicSessionId());
    m.put("attributes", e.getAttributes());
    m.put("createdAt", str(e.getCreatedAt()));
    m.put("updatedAt", str(e.getUpdatedAt()));
    return m;
  }
}
