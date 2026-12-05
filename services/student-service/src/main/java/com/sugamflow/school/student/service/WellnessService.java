package com.sugamflow.school.student.service;

import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.entity.StudentWellnessRecordEntity;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.persistence.repo.StudentWellnessRecordRepository;
import com.sugamflow.school.student.web.StudentException;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WellnessService {

  public static final String FEATURE_STUDENT_MASTER = StudentRecordService.FEATURE_STUDENT_MASTER;

  public static final Set<String> CATEGORIES = Set.of("HEALTH", "DISCIPLINE");

  public static final Set<String> STATUSES = Set.of("OPEN", "MONITORING", "RESOLVED", "CLOSED");

  public static final Set<String> SEVERITIES = Set.of("LOW", "MEDIUM", "HIGH", "CRITICAL");

  public static final Set<String> HEALTH_TYPES =
      Set.of("INFIRMARY_VISIT", "ALLERGY", "MEDICATION", "COUNSELING", "OTHER_HEALTH");

  public static final Set<String> DISCIPLINE_TYPES =
      Set.of("INCIDENT", "WARNING", "DETENTION", "SUSPENSION", "OTHER_DISCIPLINE");

  private final StudentWellnessRecordRepository wellnessRepository;
  private final StudentRecordRepository studentRepository;
  private final ConfigEngineClient engines;

  public WellnessService(
      StudentWellnessRecordRepository wellnessRepository,
      StudentRecordRepository studentRepository,
      ConfigEngineClient engines) {
    this.wellnessRepository = wellnessRepository;
    this.studentRepository = studentRepository;
    this.engines = engines;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> desk(Map<String, String> query) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);

    String category = normalizeOptional(query == null ? null : query.get("category"), CATEGORIES);
    String status = normalizeOptional(query == null ? null : query.get("status"), STATUSES);
    UUID studentId = parseUuid(query == null ? null : query.get("studentId"));
    String q = blankToEmpty(query == null ? null : query.get("q")).toLowerCase(Locale.ROOT);

    List<StudentWellnessRecordEntity> rows =
        wellnessRepository.findFiltered(
            scope.organizationId(),
            category,
            category == null,
            status,
            status == null,
            studentId,
            studentId == null);

    Map<UUID, StudentRecordEntity> students = loadStudents(scope.organizationId(), rows);

    List<Map<String, Object>> records = new ArrayList<>();
    for (StudentWellnessRecordEntity row : rows) {
      if (!q.isBlank() && !matchesQuery(row, students.get(row.getStudentId()), q)) {
        continue;
      }
      records.add(toDto(row, students.get(row.getStudentId())));
    }

    Map<String, Object> summary = new LinkedHashMap<>();
    summary.put("total", records.size());
    summary.put(
        "healthOpen",
        wellnessRepository.countByOrganizationIdAndCategoryAndStatus(
            scope.organizationId(), "HEALTH", "OPEN"));
    summary.put(
        "disciplineOpen",
        wellnessRepository.countByOrganizationIdAndCategoryAndStatus(
            scope.organizationId(), "DISCIPLINE", "OPEN"));
    summary.put(
        "monitoring",
        wellnessRepository.countByOrganizationIdAndStatus(scope.organizationId(), "MONITORING"));

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("featureEnabled", true);
    out.put("canManage", SchoolPermissions.canManageStudents(scope));
    out.put("categories", List.of("HEALTH", "DISCIPLINE"));
    out.put("statuses", List.of("OPEN", "MONITORING", "RESOLVED", "CLOSED"));
    out.put("severities", List.of("LOW", "MEDIUM", "HIGH", "CRITICAL"));
    out.put(
        "recordTypes",
        Map.of(
            "HEALTH", List.copyOf(HEALTH_TYPES),
            "DISCIPLINE", List.copyOf(DISCIPLINE_TYPES)));
    out.put("filters", Map.of(
        "category", category == null ? "" : category,
        "status", status == null ? "" : status,
        "studentId", studentId == null ? "" : studentId.toString(),
        "q", blankToEmpty(query == null ? null : query.get("q"))));
    out.put("summary", summary);
    out.put("records", records);
    if (records.isEmpty()) {
      out.put(
          "emptyHint",
          "No health or discipline records yet. Create a visit, allergy note, or incident for a student.");
    }
    return out;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> searchStudents(String q) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);

    String needle = blankToEmpty(q).trim();
    if (needle.length() < 2) {
      return List.of();
    }

    var page =
        studentRepository.searchDirectory(
            scope.organizationId(),
            blankToEmpty(scope.branchId()),
            blankToEmpty(scope.branchId()).isBlank(),
            blankToEmpty(scope.academicSessionId()),
            blankToEmpty(scope.academicSessionId()).isBlank(),
            "",
            true,
            needle,
            false,
            "",
            true,
            "",
            true,
            "",
            true,
            "",
            true,
            "",
            true,
            false,
            false,
            false,
            null,
            PageRequest.of(0, 12));

    List<Map<String, Object>> out = new ArrayList<>();
    for (StudentRecordEntity student : page.getContent()) {
      out.add(studentSummary(student));
    }
    return out;
  }

  @Transactional
  public Map<String, Object> create(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    SchoolPermissions.requireManageStudents(scope);

    Map<String, Object> payload = body == null ? Map.of() : body;
    UUID studentId = requireUuid(payload.get("studentId"), "studentId is required");
    StudentRecordEntity student =
        studentRepository
            .findByIdAndOrganizationId(studentId, scope.organizationId())
            .filter(s -> s.getDeletedAt() == null)
            .orElseThrow(() -> new StudentException("NOT_FOUND", "Student not found"));

    String category = requireEnum(payload.get("category"), CATEGORIES, "category");
    String recordType = requireRecordType(category, payload.get("recordType"));
    String status =
        normalizeOptional(string(payload.get("status")), STATUSES);
    if (status == null) {
      status = "OPEN";
    }
    String severity = normalizeOptional(string(payload.get("severity")), SEVERITIES);
    String title = requireText(payload.get("title"), "title is required");
    Instant occurredAt = parseInstant(payload.get("occurredAt"), Instant.now());

    StudentWellnessRecordEntity entity = new StudentWellnessRecordEntity();
    entity.setId(UUID.randomUUID());
    entity.setOrganizationId(scope.organizationId());
    entity.setBranchId(firstNonBlank(scope.branchId(), student.getBranchId()));
    entity.setAcademicSessionId(
        firstNonBlank(scope.academicSessionId(), student.getAcademicSessionId()));
    entity.setStudentId(studentId);
    entity.setCategory(category);
    entity.setRecordType(recordType);
    entity.setSeverity(severity);
    entity.setStatus(status);
    entity.setTitle(title);
    entity.setNotes(blankToNull(string(payload.get("notes"))));
    entity.setOccurredAt(occurredAt);
    entity.setCreatedBy(scope.userId());
    Instant now = Instant.now();
    entity.setCreatedAt(now);
    entity.setUpdatedAt(now);

    StudentWellnessRecordEntity saved = wellnessRepository.save(entity);
    return toDto(saved, student);
  }

  @Transactional
  public Map<String, Object> update(UUID id, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    SchoolPermissions.requireManageStudents(scope);

    StudentWellnessRecordEntity entity =
        wellnessRepository
            .findByIdAndOrganizationId(id, scope.organizationId())
            .orElseThrow(() -> new StudentException("NOT_FOUND", "Wellness record not found"));

    Map<String, Object> payload = body == null ? Map.of() : body;

    if (payload.containsKey("category") || payload.containsKey("recordType")) {
      String category =
          payload.containsKey("category")
              ? requireEnum(payload.get("category"), CATEGORIES, "category")
              : entity.getCategory();
      String recordType =
          payload.containsKey("recordType")
              ? requireRecordType(category, payload.get("recordType"))
              : requireRecordType(category, entity.getRecordType());
      entity.setCategory(category);
      entity.setRecordType(recordType);
    }

    if (payload.containsKey("status")) {
      String status = requireEnum(payload.get("status"), STATUSES, "status");
      entity.setStatus(status);
    }
    if (payload.containsKey("severity")) {
      String severity = normalizeOptional(string(payload.get("severity")), SEVERITIES);
      entity.setSeverity(severity);
    }
    if (payload.containsKey("title")) {
      entity.setTitle(requireText(payload.get("title"), "title is required"));
    }
    if (payload.containsKey("notes")) {
      entity.setNotes(blankToNull(string(payload.get("notes"))));
    }
    if (payload.containsKey("occurredAt")) {
      entity.setOccurredAt(parseInstant(payload.get("occurredAt"), entity.getOccurredAt()));
    }
    if (payload.containsKey("studentId")) {
      UUID studentId = requireUuid(payload.get("studentId"), "studentId is required");
      StudentRecordEntity student =
          studentRepository
              .findByIdAndOrganizationId(studentId, scope.organizationId())
              .filter(s -> s.getDeletedAt() == null)
              .orElseThrow(() -> new StudentException("NOT_FOUND", "Student not found"));
      entity.setStudentId(studentId);
      entity.setBranchId(firstNonBlank(entity.getBranchId(), student.getBranchId()));
    }

    entity.setUpdatedAt(Instant.now());
    StudentWellnessRecordEntity saved = wellnessRepository.save(entity);
    StudentRecordEntity student =
        studentRepository
            .findByIdAndOrganizationId(saved.getStudentId(), scope.organizationId())
            .orElse(null);
    return toDto(saved, student);
  }

  private Map<UUID, StudentRecordEntity> loadStudents(
      String organizationId, List<StudentWellnessRecordEntity> rows) {
    Set<UUID> ids =
        rows.stream().map(StudentWellnessRecordEntity::getStudentId).collect(Collectors.toSet());
    if (ids.isEmpty()) {
      return Map.of();
    }
    Map<UUID, StudentRecordEntity> out = new LinkedHashMap<>();
    for (UUID id : ids) {
      studentRepository
          .findByIdAndOrganizationId(id, organizationId)
          .ifPresent(student -> out.put(id, student));
    }
    return out;
  }

  private static boolean matchesQuery(
      StudentWellnessRecordEntity row, StudentRecordEntity student, String q) {
    if (containsIgnoreCase(row.getTitle(), q)
        || containsIgnoreCase(row.getNotes(), q)
        || containsIgnoreCase(row.getRecordType(), q)
        || containsIgnoreCase(row.getCategory(), q)
        || containsIgnoreCase(row.getStatus(), q)) {
      return true;
    }
    if (student == null) {
      return false;
    }
    Map<String, Object> summary = studentSummary(student);
    return containsIgnoreCase(string(summary.get("fullName")), q)
        || containsIgnoreCase(string(summary.get("admissionNo")), q)
        || containsIgnoreCase(string(summary.get("classSection")), q);
  }

  private Map<String, Object> toDto(StudentWellnessRecordEntity row, StudentRecordEntity student) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", row.getId().toString());
    dto.put("studentId", row.getStudentId().toString());
    dto.put("category", row.getCategory());
    dto.put("recordType", row.getRecordType());
    dto.put("severity", row.getSeverity());
    dto.put("status", row.getStatus());
    dto.put("title", row.getTitle());
    dto.put("notes", row.getNotes() == null ? "" : row.getNotes());
    dto.put("occurredAt", row.getOccurredAt() == null ? null : row.getOccurredAt().toString());
    dto.put("createdBy", row.getCreatedBy());
    dto.put("createdAt", row.getCreatedAt() == null ? null : row.getCreatedAt().toString());
    dto.put("updatedAt", row.getUpdatedAt() == null ? null : row.getUpdatedAt().toString());
    dto.put("student", student == null ? null : studentSummary(student));
    return dto;
  }

  private static Map<String, Object> studentSummary(StudentRecordEntity student) {
    Map<String, Object> answers =
        student.getAnswers() == null ? Map.of() : student.getAnswers();
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("id", student.getId().toString());
    out.put("admissionNo", blankToEmpty(student.getAdmissionNo()));
    out.put(
        "fullName",
        firstNonBlank(
            stringVal(answers, "fullName"),
            stringVal(answers, "studentName"),
            joinName(stringVal(answers, "firstName"), stringVal(answers, "lastName"))));
    out.put(
        "classSection",
        firstNonBlank(stringVal(answers, "classSection"), stringVal(answers, "classApplied")));
    out.put("status", student.getStatus());
    out.put("bloodGroup", stringVal(answers, "bloodGroup"));
    out.put("allergies", stringVal(answers, "allergies"));
    return out;
  }

  private void requireFeature(TenantScope scope) {
    if (!engines.isFeatureEnabled(scope, FEATURE_STUDENT_MASTER)) {
      throw new StudentException(
          "FEATURE_DISABLED", "FEATURE_STUDENT_MASTER is off for this subscription plan.");
    }
  }

  private static String requireRecordType(String category, Object raw) {
    Set<String> allowed = "HEALTH".equals(category) ? HEALTH_TYPES : DISCIPLINE_TYPES;
    return requireEnum(raw, allowed, "recordType");
  }

  private static String requireEnum(Object raw, Set<String> allowed, String field) {
    String value = normalizeOptional(string(raw), allowed);
    if (value == null) {
      throw new StudentException(
          "VALIDATION", field + " must be one of: " + String.join(", ", allowed));
    }
    return value;
  }

  private static String normalizeOptional(String raw, Set<String> allowed) {
    String value = blankToEmpty(raw).trim().toUpperCase(Locale.ROOT).replace('-', '_');
    if (value.isBlank()) {
      return null;
    }
    if (!allowed.contains(value)) {
      return null;
    }
    return value;
  }

  private static String requireText(Object raw, String message) {
    String value = string(raw).trim();
    if (value.isBlank()) {
      throw new StudentException("VALIDATION", message);
    }
    if (value.length() > 256) {
      throw new StudentException("VALIDATION", "title must be at most 256 characters");
    }
    return value;
  }

  private static UUID requireUuid(Object raw, String message) {
    UUID id = parseUuid(raw);
    if (id == null) {
      throw new StudentException("VALIDATION", message);
    }
    return id;
  }

  private static UUID parseUuid(Object raw) {
    if (raw == null) {
      return null;
    }
    String value = string(raw).trim();
    if (value.isBlank()) {
      return null;
    }
    try {
      return UUID.fromString(value);
    } catch (IllegalArgumentException ex) {
      return null;
    }
  }

  private static Instant parseInstant(Object raw, Instant fallback) {
    String value = string(raw).trim();
    if (value.isBlank()) {
      return fallback;
    }
    try {
      return Instant.parse(value);
    } catch (DateTimeParseException ex) {
      // Accept date-only (YYYY-MM-DD) as start-of-day UTC for the desk form.
      try {
        return Instant.parse(value + "T00:00:00Z");
      } catch (DateTimeParseException nested) {
        throw new StudentException("VALIDATION", "occurredAt must be an ISO-8601 timestamp");
      }
    }
  }

  private static boolean containsIgnoreCase(String haystack, String needle) {
    return haystack != null && haystack.toLowerCase(Locale.ROOT).contains(needle);
  }

  private static String stringVal(Map<String, Object> answers, String key) {
    return string(answers.get(key));
  }

  private static String string(Object raw) {
    return raw == null ? "" : String.valueOf(raw).trim();
  }

  private static String blankToEmpty(String value) {
    return value == null ? "" : value.trim();
  }

  private static String blankToNull(String value) {
    String trimmed = blankToEmpty(value);
    return trimmed.isBlank() ? null : trimmed;
  }

  private static String firstNonBlank(String... values) {
    for (String value : values) {
      if (value != null && !value.isBlank()) {
        return value.trim();
      }
    }
    return "";
  }

  private static String joinName(String first, String last) {
    String combined = (blankToEmpty(first) + " " + blankToEmpty(last)).trim();
    return combined;
  }
}
