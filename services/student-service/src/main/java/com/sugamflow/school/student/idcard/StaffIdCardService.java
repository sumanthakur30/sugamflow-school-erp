package com.sugamflow.school.student.idcard;

import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.config.StudentProperties;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.integration.StaffClient;
import com.sugamflow.school.student.persistence.entity.StudentDocumentEntity;
import com.sugamflow.school.student.persistence.repo.StudentDocumentRepository;
import com.sugamflow.school.student.service.CertificateNumberSeriesService;
import com.sugamflow.school.student.service.IdCardIssueDates;
import com.sugamflow.school.student.service.IdCardLineComposer;
import com.sugamflow.school.student.service.StudentDocumentService;
import com.sugamflow.school.student.web.StudentException;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * IC-5 staff / teacher ID cards on the shared {@code student_document} spine (subject STAFF).
 * Reuses render, numbering series {@code ID}, and QR verify — no second PDF engine.
 */
@Service
public class StaffIdCardService {

  public static final String SUBJECT_STAFF = "STAFF";
  public static final String DEFAULT_TEMPLATE = "staff_id_card";
  public static final int MAX_BULK_ISSUE = StudentDocumentService.MAX_BULK_ISSUE;

  private static final DateTimeFormatter CARD_DATE =
      DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.ENGLISH).withZone(ZoneId.of("Asia/Kolkata"));

  private final StudentDocumentRepository documents;
  private final StaffClient staffClient;
  private final ConfigEngineClient engines;
  private final StudentProperties properties;
  private final CertificateNumberSeriesService numberSeries;

  public StaffIdCardService(
      StudentDocumentRepository documents,
      StaffClient staffClient,
      ConfigEngineClient engines,
      StudentProperties properties,
      CertificateNumberSeriesService numberSeries) {
    this.documents = documents;
    this.staffClient = staffClient;
    this.engines = engines;
    this.properties = properties;
    this.numberSeries = numberSeries;
  }

  @Transactional
  public Map<String, Object> issue(UUID staffId, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireManageCertificates(scope);
    return issueOne(scope, staffId, body == null ? Map.of() : body);
  }

  public BulkStaffIssuePlan beginBulkIssue(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireManageCertificates(scope);
    Map<String, Object> raw = body == null ? Map.of() : body;
    String templateKey = stringOr(raw.get("templateKey"), DEFAULT_TEMPLATE);
    if (templateKey.isBlank()) {
      templateKey = DEFAULT_TEMPLATE;
    }
    List<UUID> staffIds = parseIds(raw.get("staffIds"));
    if (staffIds.isEmpty()) {
      String staffGroup = stringOr(raw.get("staffGroup"), "").toUpperCase(Locale.ROOT);
      if (!staffGroup.isBlank()) {
        staffIds = resolveDirectoryIds(scope, staffGroup);
      }
    }
    if (staffIds.isEmpty()) {
      throw new StudentException("VALIDATION", "staffIds or staffGroup is required");
    }
    if (staffIds.size() > MAX_BULK_ISSUE) {
      throw new StudentException(
          "VALIDATION",
          "Bulk staff ID issue is limited to "
              + MAX_BULK_ISSUE
              + " at a time ("
              + staffIds.size()
              + " selected). Narrow the selection.");
    }
    Map<String, Object> issueBody = new LinkedHashMap<>();
    issueBody.put("type", StudentDocumentService.TYPE_ID_CARD);
    issueBody.put("templateKey", templateKey);
    String expiresAt = stringOr(raw.get("expiresAt"), "");
    if (!expiresAt.isBlank()) {
      issueBody.put("expiresAt", expiresAt);
    }
    return new BulkStaffIssuePlan(templateKey, List.copyOf(staffIds), Map.copyOf(issueBody));
  }

  public Map<String, Object> bulkFailure(UUID staffId, RuntimeException ex) {
    Map<String, Object> row = new LinkedHashMap<>();
    row.put("staffId", staffId == null ? null : staffId.toString());
    if (staffId != null) {
      try {
        TenantScope scope = TenantContext.require();
        Map<String, Object> staff = staffClient.getStaff(scope, staffId.toString());
        if (staff != null) {
          row.put("employeeNo", stringOr(staff.get("employeeNo"), ""));
          row.put("staffName", stringOr(staff.get("fullName"), firstAnswer(staff, "fullName")));
        }
      } catch (RuntimeException ignored) {
        // keep failure row minimal
      }
    }
    if (ex instanceof StudentException se) {
      row.put("code", se.getCode());
      row.put("message", se.getMessage());
    } else {
      row.put("code", "ERROR");
      row.put(
          "message",
          ex.getMessage() == null || ex.getMessage().isBlank() ? "Issue failed" : ex.getMessage());
    }
    return row;
  }

  public Map<String, Object> finishBulkIssue(
      BulkStaffIssuePlan plan, List<Map<String, Object>> issued, List<Map<String, Object>> failures) {
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("type", StudentDocumentService.TYPE_ID_CARD);
    out.put("subjectType", SUBJECT_STAFF);
    out.put("templateKey", plan.templateKey());
    out.put("requested", plan.staffIds().size());
    out.put("issuedCount", issued == null ? 0 : issued.size());
    out.put("failureCount", failures == null ? 0 : failures.size());
    out.put("maxBatch", MAX_BULK_ISSUE);
    out.put("issued", issued == null ? List.of() : issued);
    out.put("failures", failures == null ? List.of() : failures);
    return out;
  }

  private List<UUID> resolveDirectoryIds(TenantScope scope, String staffGroup) {
    List<Map<String, Object>> rows =
        staffClient.searchDirectory(scope, staffGroup, "ACTIVE", MAX_BULK_ISSUE + 1);
    List<UUID> ids = new ArrayList<>();
    for (Map<String, Object> row : rows) {
      Object id = row.get("id");
      if (id == null) {
        continue;
      }
      try {
        ids.add(UUID.fromString(String.valueOf(id)));
      } catch (IllegalArgumentException ignored) {
        // skip bad ids
      }
      if (ids.size() > MAX_BULK_ISSUE) {
        break;
      }
    }
    return ids;
  }

  private Map<String, Object> issueOne(TenantScope scope, UUID staffId, Map<String, Object> body) {
    Map<String, Object> staff = staffClient.getStaff(scope, staffId.toString());
    if (staff == null || staff.isEmpty()) {
      throw new StudentException("NOT_FOUND", "Staff not found");
    }
    String status = stringOr(staff.get("status"), "ACTIVE");
    if ("DELETED".equalsIgnoreCase(status)) {
      throw new StudentException("VALIDATION", "Cannot issue ID card for deleted staff");
    }
    // SPA-401: re-issue revokes previous active staff ID cards (one active card per subject).
    revokeActiveStaffIdCards(
        scope.organizationId(),
        staffId,
        body.get("revokeReason") != null
            ? String.valueOf(body.get("revokeReason"))
            : "Superseded by reissue");

    String templateKey = stringOr(body.get("templateKey"), DEFAULT_TEMPLATE);
    if (templateKey.isBlank()) {
      templateKey = DEFAULT_TEMPLATE;
    }
    String token = UUID.randomUUID().toString().replace("-", "");
    String verifyUrl = publicVerifyUrl(token);
    Instant now = Instant.now();
    String referenceNo = numberSeries.allocateForDocumentType(StudentDocumentService.TYPE_ID_CARD);

    Map<String, Object> answers = staffAnswers(staff);
    String employeeNo = stringOr(staff.get("employeeNo"), firstAnswer(staff, "employeeNo"));
    String fullName = stringOr(staff.get("fullName"), firstAnswer(staff, "fullName"));
    if (fullName.isBlank()) {
      fullName = "Staff";
    }
    String designation = stringOr(staff.get("designation"), firstAnswer(staff, "designation"));
    String department = stringOr(staff.get("department"), firstAnswer(staff, "department"));
    String mobile = stringOr(staff.get("mobile"), firstAnswer(staff, "mobile"));
    String email = stringOr(staff.get("email"), firstAnswer(staff, "email"));
    String employmentType =
        stringOr(staff.get("employmentType"), firstAnswer(staff, "employmentType"));
    String joiningDate = stringOr(staff.get("joiningDate"), firstAnswer(staff, "joiningDate"));
    String gender = stringOr(staff.get("gender"), firstAnswer(staff, "gender"));

    Map<String, Object> values = new LinkedHashMap<>();
    values.put("name", fullName);
    values.put("fullName", fullName);
    values.put("employeeNo", employeeNo);
    values.put("designation", designation);
    values.put("department", department);
    values.put("mobile", mobile);
    values.put("email", email);
    values.put("employmentType", employmentType);
    values.put("joiningDate", joiningDate);
    values.put("gender", gender);
    // Merge answers so composer can resolve any employee_master showOnIdCard key.
    for (Map.Entry<String, Object> e : answers.entrySet()) {
      values.putIfAbsent(e.getKey(), e.getValue());
    }

    List<Map<String, Object>> idCardLines = composeStaffIdCardLines(scope, answers, values);
    StaffPhoto photo = resolveStaffPhoto(staff, answers);

    Map<String, Object> employeePayload = new LinkedHashMap<>();
    employeePayload.put("name", fullName);
    employeePayload.put("fullName", fullName);
    employeePayload.put("employeeNo", employeeNo);
    employeePayload.put("designation", designation.isBlank() ? "—" : designation);
    employeePayload.put("department", department.isBlank() ? "—" : department);
    employeePayload.put("photoDirectUrl", photo.directUrl());
    employeePayload.put("photoBase64", photo.base64());
    employeePayload.put("photoUrl", photo.directUrl());
    employeePayload.put("idCardLines", idCardLines);

    // Student binds stay filled for templates that still use student.* tokens.
    Map<String, Object> studentAlias = new LinkedHashMap<>(employeePayload);
    studentAlias.put("admissionNo", employeeNo);
    studentAlias.put("classSection", designation.isBlank() ? department : designation);
    studentAlias.put("idCardLines", idCardLines);

    Map<String, Object> data = new LinkedHashMap<>();
    data.put("employee", employeePayload);
    data.put("staff", employeePayload);
    data.put("student", studentAlias);
    data.put(
        "document",
        Map.of(
            "type",
            StudentDocumentService.TYPE_ID_CARD,
            "referenceNo",
            referenceNo,
            "templateKey",
            templateKey,
            "subjectType",
            SUBJECT_STAFF));
    Map<String, Object> context = new LinkedHashMap<>();
    context.put("organizationId", scope.organizationId());
    context.put("organizationName", humanizeId(scope.organizationId()));
    context.put("branchId", scope.branchId());
    context.put("branchName", humanizeId(scope.branchId()));
    context.put("academicSessionId", scope.academicSessionId());
    context.put("sessionLabel", sessionLabel(scope.academicSessionId()));
    context.put("issuedAt", CARD_DATE.format(now));
    String expiresAtRaw = stringOr(body.get("expiresAt"), "");
    String expiresAtDisplay =
        IdCardIssueDates.displayExpiresAt(expiresAtRaw, scope.academicSessionId());
    context.put("expiresAt", expiresAtDisplay.isBlank() ? "—" : expiresAtDisplay);
    context.put("verifyUrl", verifyUrl);
    context.put("verificationToken", token);
    context.put("logoUrl", "");
    data.put("context", context);

    Map<String, Object> rendered = engines.renderReport(scope, templateKey, data);
    if (rendered == null || rendered.get("contentBase64") == null) {
      throw new StudentException("RENDER_FAILED", "Report render returned no PDF for " + templateKey);
    }

    StudentDocumentEntity entity = new StudentDocumentEntity();
    entity.setId(UUID.randomUUID());
    entity.setOrganizationId(scope.organizationId());
    entity.setBranchId(scope.branchId());
    entity.setAcademicSessionId(scope.academicSessionId());
    entity.setStudentId(null);
    entity.setSubjectType(SUBJECT_STAFF);
    entity.setSubjectId(staffId);
    entity.setAdmissionNo(employeeNo);
    entity.setDocumentType(StudentDocumentService.TYPE_ID_CARD);
    entity.setTemplateKey(templateKey);
    entity.setReferenceNo(referenceNo);
    entity.setVerificationToken(token);
    entity.setStatus("ISSUED");
    entity.setFileName(String.valueOf(rendered.getOrDefault("fileName", templateKey + ".pdf")));
    entity.setContentType(String.valueOf(rendered.getOrDefault("contentType", "application/pdf")));
    entity.setContentBase64(String.valueOf(rendered.get("contentBase64")));
    Object bytes = rendered.get("byteLength");
    entity.setByteLength(bytes instanceof Number n ? n.intValue() : null);
    entity.setIssuedBy(scope.userId());
    entity.setIssuedAt(now);
    Map<String, Object> meta = new LinkedHashMap<>();
    meta.put("verifyUrl", verifyUrl);
    meta.put("subjectType", SUBJECT_STAFF);
    meta.put("staffId", staffId.toString());
    meta.put("studentName", fullName);
    meta.put("staffName", fullName);
    meta.put("classSection", designation.isBlank() ? department : designation);
    meta.put("designation", designation);
    meta.put("department", department);
    meta.put("employeeNo", employeeNo);
    String expiresAtMeta =
        IdCardIssueDates.metaExpiresAt(expiresAtRaw, scope.academicSessionId());
    if (!expiresAtMeta.isBlank()) {
      meta.put("expiresAt", expiresAtMeta);
    }
    entity.setMeta(meta);
    return toStaffDto(documents.save(entity));
  }

  void revokeActiveStaffIdCards(String organizationId, UUID staffId, String reason) {
    List<StudentDocumentEntity> active =
        documents
            .findByOrganizationIdAndSubjectTypeAndSubjectIdAndDocumentTypeAndStatusOrderByIssuedAtDesc(
                organizationId,
                SUBJECT_STAFF,
                staffId,
                StudentDocumentService.TYPE_ID_CARD,
                "ISSUED");
    Instant now = Instant.now();
    String revokeReason =
        reason == null || reason.isBlank() ? "Superseded by reissue" : reason.trim();
    for (StudentDocumentEntity entity : active) {
      entity.setStatus("REVOKED");
      entity.setRevokedAt(now);
      entity.setRevokeReason(revokeReason);
      documents.save(entity);
    }
  }

  /**
   * IC-CFG-4 / D3 — compose staff lines from {@code employee_master} showOnIdCard (+ idCardOrder).
   * Never absorbs student_master / admission_form.
   */
  private List<Map<String, Object>> composeStaffIdCardLines(
      TenantScope scope, Map<String, Object> answers, Map<String, Object> values) {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(fields, loadEmployeeMasterForm(scope));
    return IdCardLineComposer.compose(
            fields.values(), answers, values, IdCardLineComposer.staffSafetyNetLines(values))
        .lines();
  }

  private Map<String, Object> loadEmployeeMasterForm(TenantScope scope) {
    try {
      return engines.getForm(scope, "employee_master");
    } catch (RuntimeException ex) {
      return null;
    }
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> staffAnswers(Map<String, Object> staff) {
    Object answers = staff.get("answers");
    if (!(answers instanceof Map<?, ?> raw) || raw.isEmpty()) {
      return Map.of();
    }
    Map<String, Object> out = new LinkedHashMap<>();
    for (Map.Entry<?, ?> e : raw.entrySet()) {
      if (e.getKey() != null) {
        out.put(String.valueOf(e.getKey()), e.getValue());
      }
    }
    return out;
  }

  /**
   * IC-CFG-4 / D8 — wire staff photo when present on the staff record or answers (no student vault).
   */
  private static StaffPhoto resolveStaffPhoto(
      Map<String, Object> staff, Map<String, Object> answers) {
    String[] keys = {
      "photoDirectUrl",
      "photoUrl",
      "photoBase64",
      "photo",
      "staffPhoto",
      "employeePhoto"
    };
    for (String key : keys) {
      String fromTop = stringOr(staff.get(key), "");
      if (!fromTop.isBlank()) {
        return normalizePhoto(fromTop);
      }
      String fromAnswers = stringOr(answers.get(key), "");
      if (!fromAnswers.isBlank()) {
        return normalizePhoto(fromAnswers);
      }
    }
    return StaffPhoto.empty();
  }

  private static StaffPhoto normalizePhoto(String raw) {
    String value = raw == null ? "" : raw.trim();
    if (value.isEmpty() || "null".equalsIgnoreCase(value)) {
      return StaffPhoto.empty();
    }
    if (value.startsWith("data:") || value.startsWith("http://") || value.startsWith("https://")) {
      return new StaffPhoto(value, value.startsWith("data:") ? value : "");
    }
    // Bare base64 → data URL for report renderer binds.
    String dataUrl = "data:image/jpeg;base64," + value;
    return new StaffPhoto(dataUrl, dataUrl);
  }

  private record StaffPhoto(String directUrl, String base64) {
    static StaffPhoto empty() {
      return new StaffPhoto("", "");
    }
  }

  Map<String, Object> toStaffDto(StudentDocumentEntity e) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", e.getId().toString());
    dto.put("studentId", e.getStudentId() == null ? null : e.getStudentId().toString());
    dto.put("subjectType", e.getSubjectType() == null ? SUBJECT_STAFF : e.getSubjectType());
    dto.put("subjectId", e.getSubjectId() == null ? null : e.getSubjectId().toString());
    dto.put("staffId", e.getSubjectId() == null ? null : e.getSubjectId().toString());
    dto.put("admissionNo", e.getAdmissionNo());
    dto.put("employeeNo", e.getAdmissionNo());
    dto.put("documentType", e.getDocumentType());
    dto.put("templateKey", e.getTemplateKey());
    dto.put("referenceNo", e.getReferenceNo());
    dto.put("status", e.getStatus());
    dto.put("fileName", e.getFileName());
    dto.put("contentType", e.getContentType());
    dto.put("byteLength", e.getByteLength());
    dto.put("issuedBy", e.getIssuedBy());
    dto.put("issuedAt", e.getIssuedAt().toString());
    dto.put("revokedAt", e.getRevokedAt() != null ? e.getRevokedAt().toString() : null);
    dto.put("revokeReason", e.getRevokeReason());
    Map<String, Object> meta = e.getMeta() == null ? Map.of() : e.getMeta();
    String token = e.getVerificationToken();
    String liveVerify =
        token == null || token.isBlank()
            ? stringOr(meta.get("verifyUrl"), "")
            : publicVerifyUrl(token);
    dto.put("verifyUrl", liveVerify.isBlank() ? null : liveVerify);
    dto.put("verificationToken", token);
    dto.put("studentName", meta.get("studentName"));
    dto.put("staffName", meta.getOrDefault("staffName", meta.get("studentName")));
    dto.put("classSection", meta.get("classSection"));
    dto.put("designation", meta.get("designation"));
    dto.put("department", meta.get("department"));
    dto.put("downloadPath", "/api/student/documents/" + e.getId() + "/pdf");
    return dto;
  }

  private String publicVerifyUrl(String token) {
    String base = properties.getIntegrations().getPublicUiBaseUrl();
    if (base == null || base.isBlank()) {
      base = properties.getIntegrations().getPublicApiBaseUrl();
    }
    if (base == null) {
      base = "";
    }
    if (base.endsWith("/")) {
      base = base.substring(0, base.length() - 1);
    }
    if (base.contains("9090")) {
      return base + "/api/student/public/documents/verify/" + token;
    }
    return base + "/verify/document/" + token;
  }

  private static void requireManageCertificates(TenantScope scope) {
    try {
      SchoolPermissions.requireManageCertificates(scope);
    } catch (SecurityException ex) {
      throw new StudentException("FORBIDDEN", ex.getMessage());
    }
  }

  @SuppressWarnings("unchecked")
  private static String firstAnswer(Map<String, Object> staff, String key) {
    Object answers = staff.get("answers");
    if (answers instanceof Map<?, ?> m && m.get(key) != null) {
      return String.valueOf(m.get(key)).trim();
    }
    return "";
  }

  private static List<UUID> parseIds(Object raw) {
    if (!(raw instanceof List<?> list) || list.isEmpty()) {
      return List.of();
    }
    List<UUID> out = new ArrayList<>();
    for (Object item : list) {
      if (item == null) {
        continue;
      }
      try {
        out.add(UUID.fromString(String.valueOf(item).trim()));
      } catch (IllegalArgumentException ignored) {
        // skip
      }
    }
    return out;
  }

  private static String stringOr(Object value, String fallback) {
    if (value == null) {
      return fallback == null ? "" : fallback;
    }
    String s = String.valueOf(value).trim();
    return s.isEmpty() || "null".equalsIgnoreCase(s) ? (fallback == null ? "" : fallback) : s;
  }

  private static String humanizeId(String id) {
    if (id == null || id.isBlank()) {
      return "";
    }
    return id.replace('-', ' ').replace('_', ' ');
  }

  private static String sessionLabel(String sessionId) {
    if (sessionId == null || sessionId.isBlank()) {
      return "";
    }
    return sessionId;
  }

  public record BulkStaffIssuePlan(
      String templateKey, List<UUID> staffIds, Map<String, Object> issueBody) {}
}
