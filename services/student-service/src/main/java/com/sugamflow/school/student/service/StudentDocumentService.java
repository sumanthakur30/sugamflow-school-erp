package com.sugamflow.school.student.service;

import com.sugamflow.school.common.api.PageQuery;
import com.sugamflow.school.common.api.PageResult;
import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.security.BranchAccess;
import com.sugamflow.school.common.security.PersonaRoles;
import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.config.StudentProperties;
import com.sugamflow.school.student.idcard.IdCardIssueGuard;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.StudentAttachmentEntity;
import com.sugamflow.school.student.persistence.entity.StudentDocumentEntity;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.repo.StudentAttachmentRepository;
import com.sugamflow.school.student.persistence.repo.StudentDocumentRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.web.StudentException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StudentDocumentService {

  private static final DateTimeFormatter CARD_DATE =
      DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.ENGLISH).withZone(ZoneId.of("Asia/Kolkata"));

  public static final String TYPE_ID_CARD = "ID_CARD";
  public static final String TYPE_BONAFIDE = "BONAFIDE";
  public static final String TYPE_CHARACTER = "CHARACTER_CERTIFICATE";
  public static final String TYPE_TRANSFER = "TRANSFER_CERTIFICATE";
  /** CM-7 sync bulk issue cap (D4). Async school-wide jobs stay deferred. */
  public static final int MAX_BULK_ISSUE = 80;

  private final StudentDocumentRepository documents;
  private final StudentRecordRepository students;
  private final StudentAttachmentRepository attachments;
  private final ConfigEngineClient engines;
  private final StudentProperties properties;
  private final StudentVaultAccess vaultAccess;
  private final CertificateNumberSeriesService numberSeries;

  public StudentDocumentService(
      StudentDocumentRepository documents,
      StudentRecordRepository students,
      StudentAttachmentRepository attachments,
      ConfigEngineClient engines,
      StudentProperties properties,
      StudentVaultAccess vaultAccess,
      CertificateNumberSeriesService numberSeries) {
    this.documents = documents;
    this.students = students;
    this.attachments = attachments;
    this.engines = engines;
    this.properties = properties;
    this.vaultAccess = vaultAccess;
    this.numberSeries = numberSeries;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listForStudent(UUID studentId) {
    TenantScope scope = TenantContext.require();
    StudentRecordEntity student = requireStudent(studentId, scope.organizationId());
    try {
      BranchAccess.requireEntityBranch(scope, student.getBranchId());
    } catch (SecurityException ex) {
      throw new StudentException("FORBIDDEN", ex.getMessage());
    }
    if (!vaultAccess.allows(vaultAccess.resolve(scope), student, false)) {
      throw new StudentException("NOT_FOUND", "Student not found");
    }
    return documents
        .findByOrganizationIdAndStudentIdOrderByIssuedAtDesc(scope.organizationId(), studentId)
        .stream()
        .map(this::toDto)
        .toList();
  }

  /**
   * CM-2 school-wide issued-certificate register over {@code student_document}. Lifecycle-only TC
   * rows are not included until CM-4 writes them into this table.
   */
  @Transactional(readOnly = true)
  public PageResult<Map<String, Object>> listRegister(
      String type,
      String status,
      String admission,
      String classSection,
      String issuedFrom,
      String issuedTo,
      String q,
      Integer page,
      Integer size) {
    return listRegister(
        type, status, admission, classSection, issuedFrom, issuedTo, q, null, page, size);
  }

  /** IC-5: optional {@code subjectType} filter ({@code STUDENT}|{@code STAFF}). */
  public PageResult<Map<String, Object>> listRegister(
      String type,
      String status,
      String admission,
      String classSection,
      String issuedFrom,
      String issuedTo,
      String q,
      String subjectType,
      Integer page,
      Integer size) {
    TenantScope scope = TenantContext.require();
    requireManageCertificates(scope);
    AccessScope access = vaultAccess.resolve(scope);
    PageQuery pq = PageQuery.of(page, size);

    String typeFilter = normalizeRegisterTypeFilter(type);
    String statusFilter = normalizeStatusFilter(status);
    String admissionFilter = trimLower(admission);
    String classFilter = trimLower(classSection);
    String query = trimLower(q);
    String subjectFilter = normalizeSubjectTypeFilter(subjectType);
    Instant from = parseStartOfDay(issuedFrom);
    Instant to = parseEndOfDay(issuedTo);

    List<Map<String, Object>> filtered = new ArrayList<>();
    for (StudentDocumentEntity entity :
        documents.findByOrganizationIdOrderByIssuedAtDesc(scope.organizationId())) {
      if (!branchAllowed(scope, entity.getBranchId())) {
        continue;
      }
      String entitySubject =
          entity.getSubjectType() == null || entity.getSubjectType().isBlank()
              ? "STUDENT"
              : entity.getSubjectType();
      if (subjectFilter != null && !subjectFilter.equalsIgnoreCase(entitySubject)) {
        continue;
      }
      // Staff ID cards are not in the parent/student vault — MANAGE_CERTIFICATES already required.
      if (!"STAFF".equalsIgnoreCase(entitySubject)
          && !vaultAccess.allowsStudent(
              access,
              entity.getStudentId() == null ? null : entity.getStudentId().toString(),
              entity.getAdmissionNo())) {
        continue;
      }
      if (typeFilter != null && !typeFilter.equalsIgnoreCase(entity.getDocumentType())) {
        continue;
      }
      if (statusFilter != null && !statusFilter.equalsIgnoreCase(entity.getStatus())) {
        continue;
      }
      if (from != null
          && (entity.getIssuedAt() == null || entity.getIssuedAt().isBefore(from))) {
        continue;
      }
      if (to != null && (entity.getIssuedAt() == null || entity.getIssuedAt().isAfter(to))) {
        continue;
      }
      if (!admissionFilter.isEmpty()) {
        String adm = entity.getAdmissionNo() == null ? "" : entity.getAdmissionNo().toLowerCase(Locale.ROOT);
        if (!adm.contains(admissionFilter)) {
          continue;
        }
      }
      String classValue =
          stringOr(entity.getMeta() == null ? null : entity.getMeta().get("classSection"), "")
              .toLowerCase(Locale.ROOT);
      if (!classFilter.isEmpty() && !classValue.contains(classFilter)) {
        continue;
      }
      if (!query.isEmpty() && !matchesRegisterQuery(entity, query)) {
        continue;
      }
      filtered.add(toDto(entity));
    }

    int fromIdx = Math.min(pq.page() * pq.size(), filtered.size());
    int toIdx = Math.min(fromIdx + pq.size(), filtered.size());
    return PageResult.of(filtered.subList(fromIdx, toIdx), pq.page(), pq.size(), filtered.size());
  }

  @Transactional
  public Map<String, Object> issue(UUID studentId, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireManageCertificates(scope);
    return issueOne(scope, studentId, body == null ? Map.of() : body);
  }

  /**
   * CM-7: validate bulk request (permission, type, ≤{@link #MAX_BULK_ISSUE} ids). Controller issues
   * each student via {@link #issue} so every row gets its own transaction and series allocate.
   */
  public BulkIssuePlan beginBulkIssue(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireManageCertificates(scope);
    Map<String, Object> raw = body == null ? Map.of() : body;
    String type = normalizeType(String.valueOf(raw.getOrDefault("type", "")));
    String templateKey = templateFor(type, raw.get("templateKey"));
    List<UUID> studentIds = parseBulkStudentIds(raw.get("studentIds"));
    if (studentIds.isEmpty()) {
      throw new StudentException("VALIDATION", "studentIds is required");
    }
    if (studentIds.size() > MAX_BULK_ISSUE) {
      throw new StudentException(
          "VALIDATION",
          "Bulk issue is limited to "
              + MAX_BULK_ISSUE
              + " students at a time ("
              + studentIds.size()
              + " selected). Narrow the selection.");
    }
    Map<String, Object> issueBody = new LinkedHashMap<>();
    issueBody.put("type", type);
    issueBody.put("templateKey", templateKey);
    String expiresAt = stringOr(raw.get("expiresAt"), "");
    if (!expiresAt.isBlank()) {
      issueBody.put("expiresAt", expiresAt);
    }
    String revokeReason = stringOr(raw.get("revokeReason"), "");
    if (!revokeReason.isBlank()) {
      issueBody.put("revokeReason", revokeReason);
    }
    // IC-4: optional test/ops overrides for fee clearance (never auto-charges).
    if (raw.get("clearanceOverrides") instanceof Map<?, ?>) {
      issueBody.put("clearanceOverrides", raw.get("clearanceOverrides"));
    }
    return new BulkIssuePlan(type, templateKey, List.copyOf(studentIds), Map.copyOf(issueBody));
  }

  public Map<String, Object> bulkFailure(UUID studentId, RuntimeException ex) {
    Map<String, Object> row = new LinkedHashMap<>();
    row.put("studentId", studentId == null ? null : studentId.toString());
    if (studentId != null) {
      try {
        TenantScope scope = TenantContext.require();
        students
            .findByIdAndOrganizationId(studentId, scope.organizationId())
            .ifPresent(
                student -> {
                  row.put("admissionNo", student.getAdmissionNo());
                  Map<String, Object> summary =
                      StudentRecordService.toIdentitySummary(studentAnswersDto(student));
                  row.put("studentName", stringOr(summary.get("fullName"), ""));
                });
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
      BulkIssuePlan plan, List<Map<String, Object>> issued, List<Map<String, Object>> failures) {
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("type", plan.type());
    out.put("templateKey", plan.templateKey());
    out.put("requested", plan.studentIds().size());
    out.put("issuedCount", issued == null ? 0 : issued.size());
    out.put("failureCount", failures == null ? 0 : failures.size());
    out.put("maxBatch", MAX_BULK_ISSUE);
    out.put("issued", issued == null ? List.of() : issued);
    out.put("failures", failures == null ? List.of() : failures);
    return out;
  }

  private Map<String, Object> issueOne(
      TenantScope scope, UUID studentId, Map<String, Object> body) {
    StudentRecordEntity student = requireStudent(studentId, scope.organizationId());
    try {
      BranchAccess.requireEntityBranch(scope, student.getBranchId());
    } catch (SecurityException ex) {
      throw new StudentException("FORBIDDEN", ex.getMessage());
    }
    String type = normalizeType(String.valueOf(body.getOrDefault("type", "")));
    // IC-4 / D9: block ID_CARD when rule engine returns DISABLE_ID_CARD (e.g. fees pending > 90
    // days). Bulk issue calls issue() per student, so the same gate covers CM-7. Never auto-charges.
    if (TYPE_ID_CARD.equals(type)) {
      IdCardIssueGuard.requireAllowed(scope, engines, student, body);
      // SPA-401: re-issue revokes previous active ID cards so only one ISSUED card remains.
      revokeActiveStudentIdCards(
          scope.organizationId(),
          studentId,
          body != null && body.get("revokeReason") != null
              ? String.valueOf(body.get("revokeReason"))
              : "Superseded by reissue");
    }
    String templateKey = templateFor(type, body.get("templateKey"));
    String token = UUID.randomUUID().toString().replace("-", "");
    String verifyUrl = publicVerifyUrl(token);
    Instant now = Instant.now();
    // CM-3: PREFIX[-SESSION]-SEQ for new issues only; historical rows keep timestamp refs.
    String referenceNo = numberSeries.allocateForDocumentType(type);

    Map<String, Object> studentDto = StudentRecordService.toIdentitySummary(studentAnswersDto(student));
    StudentPhoto photo = resolveStudentPhoto(scope.organizationId(), studentId, student);
    Map<String, Object> studentPayload =
        buildIdCardStudentPayload(scope, student, studentDto, photo, type);
    Map<String, Object> data = new LinkedHashMap<>();
    data.put("student", studentPayload);
    data.put(
        "document",
        Map.of(
            "type", type,
            "referenceNo", referenceNo,
            "templateKey", templateKey));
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
    entity.setStudentId(studentId);
    entity.setSubjectType("STUDENT");
    entity.setSubjectId(studentId);
    entity.setAdmissionNo(student.getAdmissionNo());
    entity.setDocumentType(type);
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
    meta.put("subjectType", "STUDENT");
    meta.put("studentName", stringOr(studentDto.get("fullName"), ""));
    meta.put("classSection", stringOr(studentDto.get("classSection"), ""));
    String expiresAtMeta =
        IdCardIssueDates.metaExpiresAt(expiresAtRaw, scope.academicSessionId());
    if (!expiresAtMeta.isBlank()) {
      meta.put("expiresAt", expiresAtMeta);
    }
    entity.setMeta(meta);
    return toDto(documents.save(entity));
  }

  static List<UUID> parseBulkStudentIds(Object raw) {
    if (!(raw instanceof List<?> list) || list.isEmpty()) {
      return List.of();
    }
    LinkedHashMap<UUID, Boolean> unique = new LinkedHashMap<>();
    for (Object item : list) {
      if (item == null) {
        continue;
      }
      try {
        unique.putIfAbsent(UUID.fromString(String.valueOf(item).trim()), Boolean.TRUE);
      } catch (IllegalArgumentException ex) {
        throw new StudentException("VALIDATION", "Invalid studentId: " + item);
      }
    }
    return List.copyOf(unique.keySet());
  }

  public record BulkIssuePlan(
      String type, String templateKey, List<UUID> studentIds, Map<String, Object> issueBody) {}

  /**
   * CM-4: Allocate series number + verification token for a lifecycle TC render, then persist the
   * issued PDF into {@code student_document} after render succeeds.
   */
  public TransferIssuePrep prepareTransferIssue() {
    TenantScope scope = TenantContext.require();
    String token = UUID.randomUUID().toString().replace("-", "");
    String verifyUrl = publicVerifyUrl(token);
    String referenceNo = numberSeries.allocateForDocumentType(TYPE_TRANSFER);
    return new TransferIssuePrep(referenceNo, token, verifyUrl);
  }

  @Transactional
  public Map<String, Object> persistTransferCertificate(
      StudentRecordEntity student,
      String templateKey,
      TransferIssuePrep prep,
      Map<String, Object> rendered,
      Map<String, Object> tcMeta) {
    TenantScope scope = TenantContext.require();
    if (student == null || prep == null || rendered == null || rendered.get("contentBase64") == null) {
      throw new StudentException("VALIDATION", "Transfer certificate PDF is required to persist");
    }
    Instant now = Instant.now();
    StudentDocumentEntity entity = new StudentDocumentEntity();
    entity.setId(UUID.randomUUID());
    entity.setOrganizationId(scope.organizationId());
    entity.setBranchId(
        student.getBranchId() != null && !student.getBranchId().isBlank()
            ? student.getBranchId()
            : scope.branchId());
    entity.setAcademicSessionId(
        student.getAcademicSessionId() != null && !student.getAcademicSessionId().isBlank()
            ? student.getAcademicSessionId()
            : scope.academicSessionId());
    entity.setStudentId(student.getId());
    entity.setAdmissionNo(student.getAdmissionNo());
    entity.setDocumentType(TYPE_TRANSFER);
    entity.setTemplateKey(
        templateKey == null || templateKey.isBlank() ? "transfer_certificate" : templateKey.trim());
    entity.setReferenceNo(prep.referenceNo());
    entity.setVerificationToken(prep.verificationToken());
    entity.setStatus("ISSUED");
    entity.setFileName(String.valueOf(rendered.getOrDefault("fileName", entity.getTemplateKey() + ".pdf")));
    entity.setContentType(String.valueOf(rendered.getOrDefault("contentType", "application/pdf")));
    entity.setContentBase64(String.valueOf(rendered.get("contentBase64")));
    Object bytes = rendered.get("byteLength");
    entity.setByteLength(bytes instanceof Number n ? n.intValue() : null);
    entity.setIssuedBy(scope.userId());
    entity.setIssuedAt(now);
    Map<String, Object> meta = new LinkedHashMap<>();
    meta.put("verifyUrl", prep.verifyUrl());
    Map<String, Object> answers = student.getAnswers() != null ? student.getAnswers() : Map.of();
    meta.put("studentName", stringOr(answers.get("fullName"), student.getAdmissionNo()));
    meta.put(
        "classSection",
        stringOr(
            answers.get("classApplied"),
            stringOr(answers.get("classSection"), "")));
    if (tcMeta != null) {
      if (tcMeta.get("leavingDate") != null) {
        meta.put("leavingDate", String.valueOf(tcMeta.get("leavingDate")));
      }
      if (tcMeta.get("reason") != null) {
        meta.put("reason", String.valueOf(tcMeta.get("reason")));
      }
      if (tcMeta.get("remarks") != null) {
        meta.put("remarks", String.valueOf(tcMeta.get("remarks")));
      }
    }
    entity.setMeta(meta);
    return toDto(documents.save(entity));
  }

  /**
   * Parent/student mine: latest ISSUED document for an admission + type (includes PDF payload).
   */
  @Transactional(readOnly = true)
  public Map<String, Object> latestIssuedForAdmission(String admissionNo, String documentType) {
    TenantScope scope = TenantContext.require();
    String admission = admissionNo == null ? "" : admissionNo.trim();
    if (admission.isBlank()) {
      throw new StudentException("VALIDATION", "admissionNo is required");
    }
    String type = normalizeMineType(documentType);
    AccessScope access = vaultAccess.resolve(scope);
    if (access.restricted()
        && !vaultAccess.allowsStudent(access, null, admission)) {
      throw new StudentException("NOT_FOUND", "Document not found");
    }
    StudentDocumentEntity entity =
        documents
            .findFirstByOrganizationIdAndAdmissionNoAndDocumentTypeAndStatusOrderByIssuedAtDesc(
                scope.organizationId(), admission, type, "ISSUED")
            .orElse(null);
    if (entity == null) {
      return null;
    }
    Map<String, Object> out = toDto(entity);
    out.put("contentBase64", entity.getContentBase64());
    out.put("source", "student_document");
    return out;
  }

  /** Issued documents whose expiry still matches the document rule. */
  @Transactional(readOnly = true)
  public List<Map<String, Object>> expiring() {
    TenantScope scope = TenantContext.require();
    AccessScope access = vaultAccess.resolve(scope);
    LocalDate today = LocalDate.now(ZoneId.of("Asia/Kolkata"));
    List<Map<String, Object>> rows = new ArrayList<>();
    for (StudentDocumentEntity entity :
        documents.findTop200ByOrganizationIdAndStatusOrderByIssuedAtDesc(
            scope.organizationId(), "ISSUED")) {
      if (rows.size() >= 25) {
        break;
      }
      if (!vaultAccess.allowsStudent(
          access,
          entity.getStudentId() == null ? null : entity.getStudentId().toString(),
          entity.getAdmissionNo())) {
        continue;
      }
      Object raw = entity.getMeta() == null ? null : entity.getMeta().get("expiresAt");
      if (raw == null || String.valueOf(raw).isBlank()) {
        continue;
      }
      LocalDate expires;
      try {
        expires = LocalDate.parse(String.valueOf(raw).substring(0, 10));
      } catch (RuntimeException ex) {
        continue;
      }
      long days = ChronoUnit.DAYS.between(today, expires);
      boolean matched;
      try {
        matched =
            engines
                .evaluateRules(scope, Map.of("document", Map.of("daysToExpiry", days)))
                .contains("NOTIFY_DOCUMENT");
      } catch (RuntimeException ex) {
        matched = days <= 30;
      }
      if (!matched) {
        continue;
      }
      Map<String, Object> row = toDto(entity);
      row.put("daysToExpiry", days);
      row.put("expiresAt", expires.toString());
      rows.add(row);
    }
    return rows;
  }

  @Transactional(readOnly = true)
  public byte[] pdfBytes(UUID documentId) {
    TenantScope scope = TenantContext.require();
    StudentDocumentEntity entity =
        documents
            .findByIdAndOrganizationId(documentId, scope.organizationId())
            .orElseThrow(() -> new StudentException("NOT_FOUND", "Document not found"));
    AccessScope access = vaultAccess.resolve(scope);
    if (access.restricted()
        && !vaultAccess.allowsStudent(
            access,
            entity.getStudentId() == null ? null : entity.getStudentId().toString(),
            entity.getAdmissionNo())) {
      throw new StudentException("NOT_FOUND", "Document not found");
    }
    return decodePdf(entity);
  }

  /** CM-6 Certificates dashboard: issued-by-type, revoked total, expiring preview. */
  @Transactional(readOnly = true)
  public Map<String, Object> dashboard() {
    TenantScope scope = TenantContext.require();
    requireManageCertificates(scope);
    String org = scope.organizationId();
    long issuedTotal = documents.countByOrganizationIdAndStatus(org, "ISSUED");
    long revokedTotal = documents.countByOrganizationIdAndStatus(org, "REVOKED");
    List<Map<String, Object>> issuedByType = new ArrayList<>();
    for (Object[] row : documents.countByOrganizationIdAndStatusGroupByDocumentType(org, "ISSUED")) {
      Map<String, Object> item = new LinkedHashMap<>();
      item.put("documentType", row[0] == null ? "" : String.valueOf(row[0]));
      item.put("count", row[1] instanceof Number n ? n.longValue() : 0L);
      issuedByType.add(item);
    }
    List<Map<String, Object>> expiring = expiring();
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("issuedTotal", issuedTotal);
    out.put("revokedTotal", revokedTotal);
    out.put("expiringCount", expiring.size());
    out.put("issuedByType", issuedByType);
    out.put("expiring", expiring);
    return out;
  }

  /**
   * SPA-401 ID Card Management dashboard. Counts come from student_record + student_document —
   * never hardcoded. Requires MANAGE_CERTIFICATES (or campus admin via SchoolPermissions).
   */
  @Transactional(readOnly = true)
  public Map<String, Object> idCardDashboard() {
    TenantScope scope = TenantContext.require();
    requireManageCertificates(scope);
    String org = scope.organizationId();
    long totalStudents = students.countByOrganizationIdAndStatusAndDeletedAtIsNull(org, "ACTIVE");
    long cardsIssued =
        documents.countByOrganizationIdAndDocumentTypeAndStatus(org, TYPE_ID_CARD, "ISSUED");
    long pendingIssuance = documents.countStudentsPendingIdCard(org);
    long reissueRequired = documents.countStudentsReissueRequired(org);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("totalStudents", totalStudents);
    out.put("cardsIssued", cardsIssued);
    out.put("pendingIssuance", pendingIssuance);
    out.put("reissueRequired", reissueRequired);
    out.put("academicSessionId", scope.academicSessionId());
    return out;
  }

  /** Revoke all active student ID cards for a subject before issuing a replacement. */
  void revokeActiveStudentIdCards(String organizationId, UUID studentId, String reason) {
    List<StudentDocumentEntity> active =
        documents.findByOrganizationIdAndStudentIdAndDocumentTypeAndStatusOrderByIssuedAtDesc(
            organizationId, studentId, TYPE_ID_CARD, "ISSUED");
    Instant now = Instant.now();
    String revokeReason =
        reason == null || reason.isBlank() ? "Superseded by reissue" : reason.trim();
    for (StudentDocumentEntity entity : active) {
      String subjectType =
          entity.getSubjectType() == null || entity.getSubjectType().isBlank()
              ? "STUDENT"
              : entity.getSubjectType();
      if (!"STUDENT".equalsIgnoreCase(subjectType)) {
        continue;
      }
      entity.setStatus("REVOKED");
      entity.setRevokedAt(now);
      entity.setRevokeReason(revokeReason);
      documents.save(entity);
    }
  }

  @Transactional
  public Map<String, Object> revoke(UUID documentId, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireManageCertificates(scope);
    StudentDocumentEntity entity =
        documents
            .findByIdAndOrganizationId(documentId, scope.organizationId())
            .orElseThrow(() -> new StudentException("NOT_FOUND", "Document not found"));
    if ("REVOKED".equalsIgnoreCase(entity.getStatus())) {
      return toDto(entity);
    }
    entity.setStatus("REVOKED");
    entity.setRevokedAt(Instant.now());
    entity.setRevokeReason(
        body != null && body.get("reason") != null
            ? String.valueOf(body.get("reason"))
            : "Revoked by staff");
    return toDto(documents.save(entity));
  }

  @Transactional(readOnly = true)
  public Map<String, Object> verifyPublic(String token) {
    if (token == null || token.isBlank()) {
      throw new StudentException("NOT_FOUND", "Verification token is required");
    }
    StudentDocumentEntity entity =
        documents
            .findByVerificationToken(token.trim())
            .orElseThrow(() -> new StudentException("NOT_FOUND", "Document not found"));
    Map<String, Object> out = new LinkedHashMap<>();
    Map<String, Object> meta = entity.getMeta() == null ? Map.of() : entity.getMeta();
    String subjectType =
        entity.getSubjectType() == null || entity.getSubjectType().isBlank()
            ? stringOr(meta.get("subjectType"), "STUDENT")
            : entity.getSubjectType();
    out.put("valid", "ISSUED".equalsIgnoreCase(entity.getStatus()));
    out.put("status", entity.getStatus());
    out.put("documentType", entity.getDocumentType());
    out.put("subjectType", subjectType);
    out.put("referenceNo", entity.getReferenceNo());
    out.put("admissionNo", entity.getAdmissionNo());
    out.put("employeeNo", meta.getOrDefault("employeeNo", entity.getAdmissionNo()));
    out.put("organizationId", entity.getOrganizationId());
    out.put("branchId", entity.getBranchId());
    out.put("academicSessionId", entity.getAcademicSessionId());
    out.put("issuedAt", entity.getIssuedAt().toString());
    out.put("revokedAt", entity.getRevokedAt() != null ? entity.getRevokedAt().toString() : null);
    out.put("studentName", meta.get("studentName"));
    out.put("staffName", meta.getOrDefault("staffName", meta.get("studentName")));
    out.put("classSection", meta.get("classSection"));
    out.put("designation", meta.get("designation"));
    out.put(
        "message",
        "ISSUED".equalsIgnoreCase(entity.getStatus())
            ? "Document is authentic and currently valid."
            : "Document was revoked and is no longer valid.");
    return out;
  }

  private static void requireManageCertificates(TenantScope scope) {
    try {
      SchoolPermissions.requireManageCertificates(scope);
    } catch (SecurityException ex) {
      throw new StudentException("FORBIDDEN", ex.getMessage());
    }
  }

  private StudentRecordEntity requireStudent(UUID studentId, String org) {
    return students
        .findByIdAndOrganizationId(studentId, org)
        .orElseThrow(() -> new StudentException("NOT_FOUND", "Student not found"));
  }

  private static boolean branchAllowed(TenantScope scope, String entityBranchId) {
    try {
      BranchAccess.requireEntityBranch(scope, entityBranchId);
      return true;
    } catch (SecurityException ex) {
      return false;
    }
  }

  private static boolean matchesRegisterQuery(StudentDocumentEntity entity, String query) {
    Map<String, Object> meta = entity.getMeta() == null ? Map.of() : entity.getMeta();
    String studentName = stringOr(meta.get("studentName"), "");
    String staffName = stringOr(meta.get("staffName"), "");
    String classSection = stringOr(meta.get("classSection"), "");
    String designation = stringOr(meta.get("designation"), "");
    String haystack =
        (studentName
                + " "
                + staffName
                + " "
                + classSection
                + " "
                + designation
                + " "
                + stringOr(entity.getAdmissionNo(), "")
                + " "
                + stringOr(entity.getReferenceNo(), "")
                + " "
                + stringOr(entity.getDocumentType(), "")
                + " "
                + stringOr(entity.getSubjectType(), "")
                + " "
                + stringOr(entity.getTemplateKey(), ""))
            .toLowerCase(Locale.ROOT);
    return haystack.contains(query);
  }

  /** Soft filter for register lists — blank means all known issued types. */
  private static String normalizeRegisterTypeFilter(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    String type = raw.trim().toUpperCase(Locale.ROOT).replace('-', '_');
    return switch (type) {
      case TYPE_ID_CARD, "ID", "STUDENT_ID" -> TYPE_ID_CARD;
      case TYPE_BONAFIDE, "BONAFIDE_CERTIFICATE" -> TYPE_BONAFIDE;
      case TYPE_CHARACTER, "CHARACTER" -> TYPE_CHARACTER;
      case "TRANSFER_CERTIFICATE", "TC" -> "TRANSFER_CERTIFICATE";
      default -> type;
    };
  }

  private static String normalizeStatusFilter(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    String status = raw.trim().toUpperCase(Locale.ROOT);
    if ("ISSUED".equals(status) || "REVOKED".equals(status)) {
      return status;
    }
    throw new StudentException("VALIDATION", "Supported statuses: ISSUED, REVOKED");
  }

  private static String trimLower(String raw) {
    return raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
  }

  private static Instant parseStartOfDay(String raw) {
    LocalDate day = parseLocalDate(raw);
    return day == null ? null : day.atStartOfDay(ZoneId.of("Asia/Kolkata")).toInstant();
  }

  private static Instant parseEndOfDay(String raw) {
    LocalDate day = parseLocalDate(raw);
    return day == null
        ? null
        : day.plusDays(1).atStartOfDay(ZoneId.of("Asia/Kolkata")).toInstant().minusMillis(1);
  }

  private static LocalDate parseLocalDate(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    String value = raw.trim();
    try {
      if (value.length() >= 10) {
        return LocalDate.parse(value.substring(0, 10));
      }
      return LocalDate.parse(value);
    } catch (RuntimeException ex) {
      throw new StudentException("VALIDATION", "Invalid date: " + raw);
    }
  }

  private Map<String, Object> studentAnswersDto(StudentRecordEntity student) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", student.getId().toString());
    dto.put("admissionNo", student.getAdmissionNo());
    dto.put("status", student.getStatus());
    dto.put("branchId", student.getBranchId());
    dto.put("academicSessionId", student.getAcademicSessionId());
    dto.put("answers", student.getAnswers());
    return dto;
  }

  private static String normalizeType(String raw) {
    String type = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
    return switch (type) {
      case TYPE_ID_CARD, "ID", "STUDENT_ID" -> TYPE_ID_CARD;
      case TYPE_BONAFIDE, "BONAFIDE_CERTIFICATE" -> TYPE_BONAFIDE;
      case TYPE_CHARACTER, "CHARACTER" -> TYPE_CHARACTER;
      default -> throw new StudentException(
          "VALIDATION",
          "Supported document types: ID_CARD, BONAFIDE, CHARACTER_CERTIFICATE");
    };
  }

  private static String normalizeMineType(String raw) {
    if (raw == null || raw.isBlank()) {
      throw new StudentException("VALIDATION", "document type is required");
    }
    String lower = raw.trim().toLowerCase(Locale.ROOT).replace('-', '_');
    return switch (lower) {
      case "id_card", "id", "student_id", "idcard" -> TYPE_ID_CARD;
      case "transfer_certificate", "migration_certificate", "transfer", "tc" -> TYPE_TRANSFER;
      case "bonafide", "bonafide_certificate" -> TYPE_BONAFIDE;
      case "character_certificate", "character" -> TYPE_CHARACTER;
      default -> {
        String upper = lower.toUpperCase(Locale.ROOT);
        if (TYPE_ID_CARD.equals(upper)
            || TYPE_TRANSFER.equals(upper)
            || TYPE_BONAFIDE.equals(upper)
            || TYPE_CHARACTER.equals(upper)) {
          yield upper;
        }
        throw new StudentException("VALIDATION", "Unsupported mine document type: " + raw);
      }
    };
  }

  private static String templateFor(String type, Object override) {
    if (override != null && !String.valueOf(override).isBlank()) {
      return String.valueOf(override).trim();
    }
    return switch (type) {
      case TYPE_ID_CARD -> "id_card";
      case TYPE_BONAFIDE -> "bonafide";
      case TYPE_CHARACTER -> "character_certificate";
      case TYPE_TRANSFER -> "transfer_certificate";
      default -> throw new StudentException("VALIDATION", "Unknown document type: " + type);
    };
  }

  public record TransferIssuePrep(String referenceNo, String verificationToken, String verifyUrl) {}

  private String publicVerifyUrl(String token) {
    String base = properties.getIntegrations().getPublicUiBaseUrl();
    if (base == null || base.isBlank()) {
      base = properties.getIntegrations().getPublicApiBaseUrl();
    }
    if (base.endsWith("/")) {
      base = base.substring(0, base.length() - 1);
    }
    if (base.contains("9090")) {
      return base + "/api/student/public/documents/verify/" + token;
    }
    return base + "/verify/document/" + token;
  }

  private static byte[] decodePdf(StudentDocumentEntity entity) {
    if (entity.getContentBase64() == null || entity.getContentBase64().isBlank()) {
      throw new StudentException("PDF_MISSING", "PDF content is missing for this document");
    }
    try {
      return Base64.getDecoder().decode(entity.getContentBase64());
    } catch (IllegalArgumentException ex) {
      throw new StudentException("PDF_CORRUPT", "Stored PDF is not valid base64");
    }
  }

  private Map<String, Object> toDto(StudentDocumentEntity e) {
    Map<String, Object> meta = e.getMeta() == null ? Map.of() : e.getMeta();
    String subjectType =
        e.getSubjectType() == null || e.getSubjectType().isBlank()
            ? stringOr(meta.get("subjectType"), "STUDENT")
            : e.getSubjectType();
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", e.getId().toString());
    dto.put("studentId", e.getStudentId() == null ? null : e.getStudentId().toString());
    dto.put("subjectType", subjectType);
    dto.put("subjectId", e.getSubjectId() == null ? null : e.getSubjectId().toString());
    if ("STAFF".equalsIgnoreCase(subjectType)) {
      dto.put("staffId", e.getSubjectId() == null ? null : e.getSubjectId().toString());
      dto.put("employeeNo", meta.getOrDefault("employeeNo", e.getAdmissionNo()));
      dto.put("staffName", meta.getOrDefault("staffName", meta.get("studentName")));
      dto.put("designation", meta.get("designation"));
      dto.put("department", meta.get("department"));
    }
    dto.put("admissionNo", e.getAdmissionNo());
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
    // Always rebuild from current public UI base + token so Verify links are not stuck on a
    // stale meta.verifyUrl (e.g. localhost:4300 baked before STUDENT_PUBLIC_UI_URL was set).
    String token = e.getVerificationToken();
    String liveVerify =
        token == null || token.isBlank() ? stringOr(meta.get("verifyUrl"), "") : publicVerifyUrl(token);
    dto.put("verifyUrl", liveVerify.isBlank() ? null : liveVerify);
    dto.put("verificationToken", token);
    dto.put("studentName", meta.get("studentName"));
    dto.put("classSection", meta.get("classSection"));
    dto.put("downloadPath", "/api/student/documents/" + e.getId() + "/pdf");
    return dto;
  }

  private static String normalizeSubjectTypeFilter(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    String upper = raw.trim().toUpperCase(Locale.ROOT);
    if ("STUDENT".equals(upper) || "STAFF".equals(upper)) {
      return upper;
    }
    return null;
  }

  /**
   * Build ID-card student payload. For ID_CARD, only include values whose form fields have
   * {@code showOnIdCard=true} (photo always kept for layout). Other document types keep full payload.
   */
  private Map<String, Object> buildIdCardStudentPayload(
      TenantScope scope,
      StudentRecordEntity student,
      Map<String, Object> studentDto,
      StudentPhoto photo,
      String documentType) {
    String contentUrl =
        photo.contentUrl().isBlank()
            ? stringOr(studentDto.get("photoUrl"), "")
            : photo.contentUrl();
    Map<String, Object> full = new LinkedHashMap<>();
    full.put("name", stringOr(studentDto.get("fullName"), "Student"));
    full.put("fullName", stringOr(studentDto.get("fullName"), "Student"));
    full.put("admissionNo", stringOr(student.getAdmissionNo(), ""));
    Map<String, Object> answers = student.getAnswers() != null ? student.getAnswers() : Map.of();
    String[] gradeSection = gradeAndSection(answers, stringOr(studentDto.get("classSection"), ""));
    full.put("grade", dashIfBlank(gradeSection[0]));
    full.put("section", dashIfBlank(gradeSection[1]));
    full.put("classSection", classLine(gradeSection[0], gradeSection[1]));
    full.put("classApplied", classLine(gradeSection[0], gradeSection[1]));
    full.put("rollNo", stringOr(studentDto.get("rollNo"), ""));
    full.put("house", stringOr(studentDto.get("house"), ""));
    full.put("gender", stringOr(studentDto.get("gender"), ""));
    full.put("photoUrl", contentUrl);
    full.put("photoContentUrl", contentUrl);
    full.put("photoBase64", photo.base64());
    full.put("photoDirectUrl", photo.dataUrl());
    String rollNo = stringOr(studentDto.get("rollNo"), "");
    String admissionNo = stringOr(student.getAdmissionNo(), "");
    full.put(
        "rollLine",
        rollNo.isBlank() ? "Adm  " + admissionNo : "Roll  " + rollNo + "  ·  " + admissionNo);
    String dob = dobLabel(firstAnswer(answers, "dateOfBirth", "dob", "birthDate"));
    full.put("dob", dob);
    full.put("dateOfBirth", dob);
    full.put("bloodGroup", dashIfBlank(firstAnswer(answers, "bloodGroup", "blood_group", "bloodType")));
    String mobile = mobileNo(answers);
    String emergency = emergencyNo(answers, mobile);
    full.put("mobileNo", mobile);
    full.put("mobile", mobile);
    full.put("emergencyNo", emergency);
    full.put("emergencyContact", emergency);
    full.put("transportMode", transportLabel(answers));
    String pen = firstAnswer(answers, "penNumber", "pen");
    if (pen.isBlank()) {
      pen = stringOr(studentDto.get("penNumber"), "");
    }
    pen = dashIfBlank(pen);
    full.put("pen", pen);
    full.put("penNumber", pen);
    full.put("apaarId", dashIfBlank(stringOr(studentDto.get("apaarId"), "")));
    full.put("samagraId", stringOr(studentDto.get("samagraId"), ""));
    full.put("schoolStudentId", stringOr(studentDto.get("schoolStudentId"), ""));
    // Mirror preview values so scalar template binds (Guardian Name / Father) resolve on issue.
    String father = firstAnswer(answers, "fatherName", "parentName", "guardianName");
    if (father.isBlank()) {
      father = guardianName(answers, "Father");
    }
    if (father.isBlank()) {
      Map<String, Object> primary = IdCardLineComposer.primaryGuardian(answers);
      father = stringOr(primary.get("fullName"), stringOr(primary.get("name"), ""));
    }
    full.put("fatherName", father);
    full.put("guardianName", father);
    full.put("guardianFullName", father);
    String mother = firstAnswer(answers, "motherName");
    if (mother.isBlank()) {
      mother = guardianName(answers, "Mother");
    }
    full.put("motherName", mother);
    if (TYPE_ID_CARD.equals(documentType)) {
      full.put("idCardLines", buildIdCardLines(scope, student, answers, full));
    }
    if (!TYPE_ID_CARD.equals(documentType)) {
      return full;
    }
    java.util.Set<String> allowed = idCardAllowedKeys(scope);
    if (allowed.isEmpty()) {
      return full;
    }
    allowed.add("name");
    allowed.add("fullName");
    allowed.add("photoBase64");
    allowed.add("photoUrl");
    allowed.add("photoDirectUrl");
    allowed.add("photoContentUrl");
    allowed.add("idCardLines");
    Map<String, Object> filtered = new LinkedHashMap<>();
    for (Map.Entry<String, Object> e : full.entrySet()) {
      filtered.put(e.getKey(), allowed.contains(e.getKey()) ? e.getValue() : "");
    }
    return filtered;
  }

  /**
   * IC-CFG-3 — same composer as {@link #previewIdCardLines}. Lines for fields with {@code
   * showOnIdCard=true} on the student form and the admission form.
   */
  private List<Map<String, Object>> buildIdCardLines(
      TenantScope scope,
      StudentRecordEntity student,
      Map<String, Object> answers,
      Map<String, Object> values) {
    Map<String, IdCardLineComposer.Field> fields = absorbIdCardFieldCatalog(scope, student, null);
    if (resolveIncludeParentForm(scope, null)) {
      IdCardLineComposer.putGuardianIdCardValues(values, answers);
    }
    return IdCardLineComposer.compose(fields.values(), answers, values).lines();
  }

  /**
   * IC-CFG-3 / D5 — server preview using the same line composer as issue. Optional {@code
   * studentId} loads live answers; otherwise sample/body student values are used. Optional {@code
   * fieldOverrides} apply draft panel toggles/order before compose. IC-CFG-4: {@code subjectType=
   * STAFF} absorbs only {@code employee_master} (never student forms).
   */
  @Transactional(readOnly = true)
  public Map<String, Object> previewIdCardLines(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    Map<String, Object> req = body == null ? Map.of() : body;
    String subjectType = stringOr(req.get("subjectType"), "STUDENT").toUpperCase(Locale.ROOT);
    if ("STAFF".equals(subjectType) || "EMPLOYEE".equals(subjectType) || "TEACHER".equals(subjectType)) {
      return previewStaffIdCardLines(scope, req);
    }
    StudentRecordEntity student = null;
    Object rawId = req.get("studentId");
    if (rawId != null && !String.valueOf(rawId).isBlank()) {
      try {
        student = requireStudent(UUID.fromString(String.valueOf(rawId).trim()), scope.organizationId());
        try {
          BranchAccess.requireEntityBranch(scope, student.getBranchId());
        } catch (SecurityException ex) {
          throw new StudentException("FORBIDDEN", ex.getMessage());
        }
      } catch (IllegalArgumentException ex) {
        throw new StudentException("VALIDATION", "studentId must be a UUID");
      }
    }

    Boolean includeParentOverride = null;
    if (req.containsKey("includeParentForm")) {
      includeParentOverride = truthy(req.get("includeParentForm"));
    }
    boolean includeParent = resolveIncludeParentForm(scope, includeParentOverride);
    Map<String, IdCardLineComposer.Field> fields =
        absorbIdCardFieldCatalog(scope, student, includeParentOverride);
    IdCardLineComposer.applyOverrides(fields, req.get("fieldOverrides"));

    Map<String, Object> answers;
    Map<String, Object> values;
    String name;
    if (student != null) {
      answers = student.getAnswers() != null ? student.getAnswers() : Map.of();
      Map<String, Object> studentDto =
          StudentRecordService.toIdentitySummary(studentAnswersDto(student));
      values = buildIdCardPreviewValues(student, studentDto, answers);
      Object overlay = req.get("student");
      if (overlay instanceof Map<?, ?> map) {
        for (Map.Entry<?, ?> e : map.entrySet()) {
          if (e.getKey() != null) {
            values.put(String.valueOf(e.getKey()), e.getValue());
          }
        }
      }
      name = stringOr(values.get("fullName"), stringOr(studentDto.get("fullName"), "Student"));
    } else {
      values = new LinkedHashMap<>(IdCardLineComposer.sampleStudentValues());
      Object overlay = req.get("student");
      if (overlay instanceof Map<?, ?> map) {
        for (Map.Entry<?, ?> e : map.entrySet()) {
          if (e.getKey() != null) {
            values.put(String.valueOf(e.getKey()), e.getValue());
          }
        }
      }
      Object rawAnswers = req.get("answers");
      if (rawAnswers instanceof Map<?, ?> map) {
        answers = new LinkedHashMap<>();
        for (Map.Entry<?, ?> e : map.entrySet()) {
          if (e.getKey() != null) {
            answers.put(String.valueOf(e.getKey()), e.getValue());
          }
        }
      } else {
        answers = new LinkedHashMap<>(values);
      }
      name = stringOr(values.get("fullName"), "Student");
    }
    if (includeParent) {
      IdCardLineComposer.putGuardianIdCardValues(values, answers);
    }

    IdCardLineComposer.ComposeResult composed =
        IdCardLineComposer.compose(fields.values(), answers, values);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("lines", composed.lines());
    out.put("name", name);
    out.put("usedFallback", composed.usedFallback());
    out.put("source", "server");
    out.put("subjectType", "STUDENT");
    out.put("includeParentForm", includeParent);
    out.put("maxLines", IdCardLineOrder.MAX_ID_CARD_LINES);
    return out;
  }

  /** IC-CFG-4 — staff preview absorbs only employee_master (D3: never mix with student). */
  private Map<String, Object> previewStaffIdCardLines(
      TenantScope scope, Map<String, Object> req) {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(fields, loadForm(scope, "employee_master"));
    IdCardLineComposer.applyOverrides(fields, req.get("fieldOverrides"));

    Map<String, Object> values = new LinkedHashMap<>(IdCardLineComposer.sampleStaffValues());
    Object overlay = req.get("staff");
    if (!(overlay instanceof Map<?, ?>)) {
      overlay = req.get("employee");
    }
    if (!(overlay instanceof Map<?, ?>)) {
      overlay = req.get("student"); // panel may reuse student key for sample map
    }
    if (overlay instanceof Map<?, ?> map) {
      for (Map.Entry<?, ?> e : map.entrySet()) {
        if (e.getKey() != null) {
          values.put(String.valueOf(e.getKey()), e.getValue());
        }
      }
    }
    Map<String, Object> answers;
    Object rawAnswers = req.get("answers");
    if (rawAnswers instanceof Map<?, ?> map) {
      answers = new LinkedHashMap<>();
      for (Map.Entry<?, ?> e : map.entrySet()) {
        if (e.getKey() != null) {
          answers.put(String.valueOf(e.getKey()), e.getValue());
        }
      }
    } else {
      answers = new LinkedHashMap<>(values);
    }
    String name = stringOr(values.get("fullName"), stringOr(values.get("name"), "Staff"));

    IdCardLineComposer.ComposeResult composed =
        IdCardLineComposer.compose(
            fields.values(),
            answers,
            values,
            IdCardLineComposer.staffSafetyNetLines(values));
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("lines", composed.lines());
    out.put("name", name);
    out.put("usedFallback", composed.usedFallback());
    out.put("source", "server");
    out.put("subjectType", "STAFF");
    out.put("maxLines", IdCardLineOrder.MAX_ID_CARD_LINES);
    return out;
  }

  private Map<String, IdCardLineComposer.Field> absorbIdCardFieldCatalog(
      TenantScope scope, StudentRecordEntity student) {
    return absorbIdCardFieldCatalog(scope, student, null);
  }

  /**
   * IC-CFG-6 / D7 — absorb student + admission always; absorb {@code parent_master} only when
   * {@code idCardIncludeParentForm} is on (or preview override). Parent keys remap to guardian*
   * so they never collide with student chrome (fullName / mobile).
   */
  private Map<String, IdCardLineComposer.Field> absorbIdCardFieldCatalog(
      TenantScope scope, StudentRecordEntity student, Boolean includeParentOverride) {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    if (student != null) {
      String studentForm = student.getFormKey();
      if (studentForm != null && !studentForm.isBlank()) {
        IdCardLineComposer.absorb(fields, loadForm(scope, studentForm.trim()));
      }
    }
    IdCardLineComposer.absorb(fields, loadForm(scope, "student_master"));
    IdCardLineComposer.absorb(fields, loadForm(scope, "admission_form"));
    if (resolveIncludeParentForm(scope, includeParentOverride)) {
      String parentFormKey = resolveParentFormKey(scope);
      IdCardLineComposer.absorb(
          fields, loadForm(scope, parentFormKey), IdCardLineComposer.PARENT_TO_ID_CARD_KEY);
    }
    return fields;
  }

  @SuppressWarnings("unchecked")
  private boolean resolveIncludeParentForm(TenantScope scope, Boolean override) {
    if (override != null) {
      return override;
    }
    try {
      Map<String, Object> module = engines.getModuleSettings(scope, "student");
      Object settings = module.get("settings");
      if (settings instanceof Map<?, ?> sm) {
        return truthy(sm.get("idCardIncludeParentForm"));
      }
      return truthy(module.get("idCardIncludeParentForm"));
    } catch (RuntimeException ex) {
      return false;
    }
  }

  @SuppressWarnings("unchecked")
  private String resolveParentFormKey(TenantScope scope) {
    try {
      Map<String, Object> module = engines.getModuleSettings(scope, "student");
      Object settings = module.get("settings");
      if (settings instanceof Map<?, ?> sm && sm.get("parentFormKey") != null) {
        String key = String.valueOf(sm.get("parentFormKey")).trim();
        if (!key.isEmpty()) {
          return key;
        }
      }
    } catch (RuntimeException ignored) {
      // default
    }
    return "parent_master";
  }

  /** Values map for line compose — mirrors issue payload fields without photo bytes / lines. */
  private Map<String, Object> buildIdCardPreviewValues(
      StudentRecordEntity student,
      Map<String, Object> studentDto,
      Map<String, Object> answers) {
    Map<String, Object> full = new LinkedHashMap<>();
    full.put("name", stringOr(studentDto.get("fullName"), "Student"));
    full.put("fullName", stringOr(studentDto.get("fullName"), "Student"));
    full.put("admissionNo", stringOr(student.getAdmissionNo(), ""));
    String[] gradeSection = gradeAndSection(answers, stringOr(studentDto.get("classSection"), ""));
    full.put("grade", dashIfBlank(gradeSection[0]));
    full.put("section", dashIfBlank(gradeSection[1]));
    full.put("classSection", classLine(gradeSection[0], gradeSection[1]));
    full.put("classApplied", classLine(gradeSection[0], gradeSection[1]));
    full.put("rollNo", stringOr(studentDto.get("rollNo"), ""));
    full.put("house", stringOr(studentDto.get("house"), ""));
    full.put("gender", stringOr(studentDto.get("gender"), ""));
    String dob = dobLabel(firstAnswer(answers, "dateOfBirth", "dob", "birthDate"));
    full.put("dob", dob);
    full.put("dateOfBirth", dob);
    full.put("bloodGroup", dashIfBlank(firstAnswer(answers, "bloodGroup", "blood_group", "bloodType")));
    String mobile = mobileNo(answers);
    full.put("mobileNo", mobile);
    full.put("mobile", mobile);
    String pen = firstAnswer(answers, "penNumber", "pen");
    if (pen.isBlank()) {
      pen = stringOr(studentDto.get("penNumber"), "");
    }
    pen = dashIfBlank(pen);
    full.put("pen", pen);
    full.put("penNumber", pen);
    full.put("apaarId", dashIfBlank(stringOr(studentDto.get("apaarId"), "")));
    full.put("samagraId", stringOr(studentDto.get("samagraId"), ""));
    full.put("schoolStudentId", stringOr(studentDto.get("schoolStudentId"), ""));
    String father = firstAnswer(answers, "fatherName", "parentName", "guardianName");
    if (father.isBlank()) {
      father = guardianName(answers, "Father");
    }
    if (father.isBlank()) {
      Map<String, Object> primary = IdCardLineComposer.primaryGuardian(answers);
      father = stringOr(primary.get("fullName"), stringOr(primary.get("name"), ""));
    }
    full.put("fatherName", father);
    full.put("guardianName", father);
    full.put("guardianFullName", father);
    String mother = firstAnswer(answers, "motherName");
    if (mother.isBlank()) {
      mother = guardianName(answers, "Mother");
    }
    full.put("motherName", mother);
    return full;
  }

  @SuppressWarnings("unchecked")
  private Map<String, Object> loadForm(TenantScope scope, String formKey) {
    try {
      return engines.getForm(scope, formKey);
    } catch (RuntimeException ex) {
      return null;
    }
  }

  @SuppressWarnings("unchecked")
  private static String guardianName(Map<String, Object> answers, String relation) {
    Object raw = answers.get("guardians");
    if (!(raw instanceof List<?> guardians)) {
      return "";
    }
    for (Object row : guardians) {
      if (!(row instanceof Map<?, ?> guardian)) {
        continue;
      }
      String rel = stringOr(guardian.get("relation"), "");
      if (!relation.equalsIgnoreCase(rel)) {
        continue;
      }
      String name = stringOr(guardian.get("fullName"), "");
      if (name.isBlank()) {
        name = stringOr(guardian.get("name"), "");
      }
      if (!name.isBlank()) {
        return name;
      }
    }
    return "";
  }

  /**
   * IC-CFG-6 — derive bind allow-list from the same absorb catalog as lines (trims prior
   * single-form hardcoded walk). Empty set = do not filter payload keys.
   */
  private java.util.Set<String> idCardAllowedKeys(TenantScope scope) {
    java.util.Set<String> keys = new java.util.LinkedHashSet<>();
    try {
      Map<String, IdCardLineComposer.Field> fields = absorbIdCardFieldCatalog(scope, null, null);
      boolean sawFlag = false;
      for (IdCardLineComposer.Field field : fields.values()) {
        if (field == null || field.key == null || field.key.isBlank()) {
          continue;
        }
        sawFlag = true;
        if (!field.on) {
          continue;
        }
        String key = field.key.trim();
        keys.add(key);
        // Minimal template bind aliases (shared chrome / dual names).
        if ("fullName".equals(key)) {
          keys.add("name");
        }
        if (IdCardLineOrder.isClassKey(key) || "sectionLetter".equals(key)) {
          keys.add("classSection");
          keys.add("classApplied");
          keys.add("grade");
          keys.add("section");
        }
        if ("dateOfBirth".equals(key) || "dob".equals(key)) {
          keys.add("dob");
          keys.add("dateOfBirth");
        }
        if ("mobile".equals(key) || "mobileNo".equals(key)) {
          keys.add("mobile");
          keys.add("mobileNo");
        }
        if ("penNumber".equals(key) || "pen".equals(key)) {
          keys.add("pen");
          keys.add("penNumber");
        }
        if (key.startsWith("emergency")) {
          keys.add("emergencyNo");
          keys.add("emergencyContact");
        }
        if ("guardianMobile".equals(key)) {
          keys.add("guardianMobile");
        }
        if ("guardianFullName".equals(key)
            || "guardianName".equals(key)
            || "fatherName".equals(key)) {
          keys.add("guardianFullName");
          keys.add("guardianName");
          keys.add("fatherName");
        }
      }
      if (!sawFlag) {
        keys.clear();
      }
    } catch (Exception ignored) {
      keys.clear();
    }
    return keys;
  }

  private static boolean truthy(Object v) {
    if (v instanceof Boolean b) {
      return b;
    }
    if (v == null) {
      return false;
    }
    String s = String.valueOf(v).trim().toLowerCase(Locale.ROOT);
    return "true".equals(s) || "1".equals(s) || "yes".equals(s);
  }

  private static String stringOr(Object value, String fallback) {
    if (value == null) {
      return fallback;
    }
    String s = String.valueOf(value).trim();
    return s.isEmpty() ? fallback : s;
  }

  private static String firstAnswer(Map<String, Object> answers, String... keys) {
    for (String key : keys) {
      String value = stringOr(answers.get(key), "");
      if (!value.isBlank()) {
        return value;
      }
    }
    return "";
  }

  private static String dashIfBlank(String value) {
    return value == null || value.isBlank() ? "—" : value;
  }

  /** "demo-school" → "Demo School". */
  private static String humanizeId(String raw) {
    if (raw == null || raw.isBlank()) {
      return "School";
    }
    String[] parts = raw.trim().replace('_', ' ').replace('-', ' ').split("\\s+");
    StringBuilder sb = new StringBuilder();
    for (String part : parts) {
      if (part.isBlank()) {
        continue;
      }
      if (sb.length() > 0) {
        sb.append(' ');
      }
      sb.append(Character.toUpperCase(part.charAt(0)));
      if (part.length() > 1) {
        sb.append(part.substring(1).toLowerCase(Locale.ROOT));
      }
    }
    return sb.isEmpty() ? "School" : sb.toString();
  }

  /** "2025-26" → "2025-2026". Other session ids stay as stored. */
  private static String sessionLabel(String raw) {
    if (raw == null || raw.isBlank()) {
      return "—";
    }
    String value = raw.trim();
    if (value.matches("\\d{4}-\\d{2}")) {
      int start = Integer.parseInt(value.substring(0, 4));
      return start + "-" + (start + 1);
    }
    return value;
  }

  /** Grade plus section, as "Grade 9 - A" when a section is stored. */
  private static String[] gradeAndSection(Map<String, Object> answers, String fallbackClass) {
    String grade = firstAnswer(answers, "classGrade", "grade", "className");
    String section = firstAnswer(answers, "sectionLetter", "section");
    String combined = firstAnswer(answers, "classSection", "classApplied");
    if (combined.isBlank()) {
      combined = fallbackClass == null ? "" : fallbackClass.trim();
    }
    if (grade.isBlank() && !combined.isBlank()) {
      String[] parts = splitGradeSection(combined);
      grade = parts[0];
      if (section.isBlank()) {
        section = parts[1];
      }
    }
    if (grade.matches("\\d{1,2}") || grade.matches("(?i)[IVX]+")) {
      grade = "Grade " + grade;
    }
    if (section.length() <= 3) {
      section = section.toUpperCase(Locale.ROOT);
    }
    return new String[] {grade, section};
  }

  private static String classLine(String grade, String section) {
    if (grade == null || grade.isBlank()) {
      return "—";
    }
    if (section == null || section.isBlank()) {
      return grade;
    }
    return grade + " - " + section;
  }

  private static String[] splitGradeSection(String raw) {
    String value = raw.trim();
    int paren = value.lastIndexOf('(');
    if (paren > 0 && value.endsWith(")")) {
      String section = value.substring(paren + 1, value.length() - 1).trim();
      if (!section.isBlank() && section.length() <= 3) {
        return new String[] {value.substring(0, paren).trim(), section};
      }
    }
    int spaced = value.lastIndexOf(" - ");
    if (spaced > 0) {
      return new String[] {value.substring(0, spaced).trim(), value.substring(spaced + 3).trim()};
    }
    int dash = Math.max(value.lastIndexOf('-'), value.lastIndexOf('–'));
    if (dash > 0 && value.length() - dash <= 3) {
      return new String[] {value.substring(0, dash).trim(), value.substring(dash + 1).trim()};
    }
    return new String[] {value, ""};
  }

  private static String dobLabel(String raw) {
    if (raw == null || raw.isBlank() || "—".equals(raw.trim())) {
      return "—";
    }
    String value = raw.trim();
    try {
      if (value.matches("\\d{2}/\\d{2}/\\d{4}")) {
        return value;
      }
      if (value.matches("\\d{2}-\\d{2}-\\d{4}")) {
        return LocalDate.parse(value, DateTimeFormatter.ofPattern("dd-MM-yyyy"))
            .format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));
      }
      if (value.length() >= 10 && value.charAt(4) == '-' && value.charAt(7) == '-') {
        return LocalDate.parse(value.substring(0, 10))
            .format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));
      }
    } catch (RuntimeException ignored) {
      return value;
    }
    return value;
  }

  private static String mobileNo(Map<String, Object> answers) {
    return dashIfBlank(
        firstAnswer(answers, "mobileNo", "mobile", "contactNo", "contactNumber", "phone", "studentMobile"));
  }

  /** Emergency contact. The student's own mobile stays on the Mobile line. */
  private static String emergencyNo(Map<String, Object> answers, String mobile) {
    String direct =
        firstAnswer(
            answers,
            "emergencyNo",
            "emergencyContact",
            "emergencyMobile",
            "emergencyPhone",
            "alternateMobile");
    if (!direct.isBlank() && !samePhone(direct, mobile)) {
      return direct;
    }
    String guardian = guardianPhone(answers);
    if (!guardian.isBlank() && !samePhone(guardian, mobile)) {
      return guardian;
    }
    return direct.isBlank() ? "—" : direct;
  }

  private static String guardianPhone(Map<String, Object> answers) {
    Object guardians = answers.get("guardians");
    if (!(guardians instanceof List<?> list)) {
      return "";
    }
    String fallback = "";
    for (Object item : list) {
      if (!(item instanceof Map<?, ?> row)) {
        continue;
      }
      String mobile = stringOr(row.get("mobile"), stringOr(row.get("phone"), ""));
      if (mobile.isBlank()) {
        continue;
      }
      Object primary = row.get("isPrimary");
      if (Boolean.TRUE.equals(primary) || "true".equalsIgnoreCase(String.valueOf(primary))) {
        return mobile;
      }
      if (fallback.isBlank()) {
        fallback = mobile;
      }
    }
    return fallback;
  }

  private static boolean samePhone(String left, String right) {
    String a = left == null ? "" : left.replaceAll("\\D", "");
    String b = right == null ? "" : right.replaceAll("\\D", "");
    return !a.isBlank() && a.equals(b);
  }

  private static String transportLabel(Map<String, Object> answers) {
    String mode = firstAnswer(answers, "transportMode", "modeOfTransport", "conveyance");
    if (!mode.isBlank()) {
      return humanizeId(mode);
    }
    if (!answers.containsKey("transport")) {
      return "—";
    }
    Object flag = answers.get("transport");
    boolean on =
        Boolean.TRUE.equals(flag)
            || "true".equalsIgnoreCase(String.valueOf(flag))
            || "yes".equalsIgnoreCase(String.valueOf(flag))
            || "1".equals(String.valueOf(flag).trim());
    return on ? "Bus" : "Walker";
  }

  private static String shortDate(String raw) {
    String value = raw.trim();
    try {
      if (value.length() >= 20 && value.contains("T")) {
        return CARD_DATE.format(Instant.parse(value));
      }
      if (value.length() >= 10) {
        return LocalDate.parse(value.substring(0, 10))
            .format(DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.ENGLISH));
      }
    } catch (RuntimeException ignored) {
      return value;
    }
    return value;
  }

  /**
   * Prefer vault STUDENT_PHOTO bytes. {@code photoDirectUrl} is a data URL so the ID card canvas
   * and PDF can draw it without a second authenticated fetch.
   */
  private StudentPhoto resolveStudentPhoto(
      String organizationId, UUID studentId, StudentRecordEntity student) {
    List<StudentAttachmentEntity> photos =
        attachments.findByOrganizationIdAndStudentIdAndAttachmentTypeOrderByCreatedAtDesc(
            organizationId, studentId, StudentAttachmentService.TYPE_STUDENT_PHOTO);
    if (!photos.isEmpty()) {
      StudentAttachmentEntity photo = photos.get(0);
      String b64 = stripBase64(photo.getContentBase64());
      String mime = photo.getContentType();
      if (mime == null || !mime.toLowerCase(Locale.ROOT).startsWith("image/")) {
        mime = "image/jpeg";
      }
      String dataUrl = b64.isBlank() ? "" : "data:" + mime + ";base64," + b64;
      String contentUrl = "/api/student/attachments/" + photo.getId() + "/content";
      return new StudentPhoto(b64, dataUrl, contentUrl);
    }
    Map<String, Object> answers = student.getAnswers() != null ? student.getAnswers() : Map.of();
    String raw = embeddedImage(answers);
    String b64 = stripBase64(raw);
    String dataUrl = "";
    if (!b64.isBlank()) {
      dataUrl = raw.startsWith("data:") ? raw : "data:image/jpeg;base64," + b64;
    }
    return new StudentPhoto(b64, dataUrl, stringOr(answers.get("photoUrl"), ""));
  }

  /** Inline photograph saved under the school's form-builder field key. */
  private static String embeddedImage(Map<String, Object> answers) {
    for (String key : List.of("photoBase64", "photo", "studentPhoto")) {
      String value = stringOr(answers.get(key), "");
      if (value.startsWith("data:image/")) {
        return value;
      }
    }
    String only = "";
    int images = 0;
    for (Object value : answers.values()) {
      if (!(value instanceof String text) || !text.startsWith("data:image/")) {
        continue;
      }
      images++;
      only = text;
    }
    return images == 1 ? only : "";
  }

  private static String stripBase64(String value) {
    if (value == null || value.isBlank()) {
      return "";
    }
    String trimmed = value.trim();
    int comma = trimmed.indexOf(',');
    if (trimmed.regionMatches(true, 0, "data:", 0, 5) && comma > 0) {
      return trimmed.substring(comma + 1);
    }
    return trimmed;
  }

  private record StudentPhoto(String base64, String dataUrl, String contentUrl) {}
}
