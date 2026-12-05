package com.sugamflow.school.student.service;

import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.lifecycle.EnrollmentSnapshotSupport;
import com.sugamflow.school.student.lifecycle.LifecycleCatalog;
import com.sugamflow.school.student.lifecycle.MigrationRunSupport;
import com.sugamflow.school.student.lifecycle.TcClearanceService;
import com.sugamflow.school.student.persistence.entity.LifecycleDefinitionEntity;
import com.sugamflow.school.student.persistence.entity.LifecycleEventEntity;
import com.sugamflow.school.student.persistence.entity.MigrationRunEntity;
import com.sugamflow.school.student.persistence.entity.StudentEnrollmentEntity;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.repo.LifecycleDefinitionRepository;
import com.sugamflow.school.student.persistence.repo.LifecycleEventRepository;
import com.sugamflow.school.student.persistence.repo.MigrationRunRepository;
import com.sugamflow.school.student.persistence.repo.StudentEnrollmentRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.web.StudentException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LifecycleService {

  private final LifecycleDefinitionRepository definitionRepo;
  private final LifecycleEventRepository eventRepo;
  private final MigrationRunRepository migrationRunRepo;
  private final StudentEnrollmentRepository enrollmentRepo;
  private final StudentRecordRepository studentRepo;
  private final ConfigEngineClient engines;
  private final StudentDocumentService documents;

  public LifecycleService(
      LifecycleDefinitionRepository definitionRepo,
      LifecycleEventRepository eventRepo,
      MigrationRunRepository migrationRunRepo,
      StudentEnrollmentRepository enrollmentRepo,
      StudentRecordRepository studentRepo,
      ConfigEngineClient engines,
      StudentDocumentService documents) {
    this.definitionRepo = definitionRepo;
    this.eventRepo = eventRepo;
    this.migrationRunRepo = migrationRunRepo;
    this.enrollmentRepo = enrollmentRepo;
    this.studentRepo = studentRepo;
    this.engines = engines;
    this.documents = documents;
  }

  @Transactional
  public Map<String, Object> bootstrap() {
    TenantScope scope = TenantContext.require();
    requireLifecycle(scope);
    ensureDefaults(scope);
    Map<String, Object> module = engines.getModuleSettings(scope, StudentRecordService.MODULE_STUDENT);
    Map<String, Object> settings = moduleSettingsMap(module);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("featureEnabled", true);
    out.put("reportBuilderEnabled", engines.isFeatureEnabled(scope, "FEATURE_REPORT_BUILDER"));
    out.put("settings", settings);
    out.put("promotionMaps", listDefinitions(LifecycleCatalog.TYPE_PROMOTION_MAP));
    out.put("statusPolicies", listDefinitions(LifecycleCatalog.TYPE_STATUS_POLICY));
    out.put("tcPolicies", listDefinitions(LifecycleCatalog.TYPE_TC_POLICY));
    out.put("sessions", listDefinitions(LifecycleCatalog.TYPE_ACADEMIC_SESSION));
    out.put("classFieldKey", stringOr(settings.get("classFieldKey"), "classApplied"));
    out.put("tcTemplateKey", stringOr(settings.get("tcTemplateKey"), "transfer_certificate"));
    return out;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listDefinitions(String type) {
    TenantScope scope = TenantContext.require();
    requireLifecycle(scope);
    return definitionRepo
        .findByOrganizationIdAndDefinitionTypeAndStatusOrderByDefinitionKeyAsc(
            scope.organizationId(), type, "ACTIVE")
        .stream()
        .map(this::toDefinitionDto)
        .toList();
  }

  @Transactional
  public Map<String, Object> saveDefinition(String type, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireLifecycle(scope);
    String key = stringOr(body.get("definitionKey"), stringOr(body.get("code"), null));
    if (key == null || key.isBlank()) {
      throw new StudentException("VALIDATION", "definitionKey is required");
    }
    key = key.trim();
    Map<String, Object> payload = new LinkedHashMap<>(body);
    payload.put("definitionKey", key);
    payload.remove("id");
    payload.remove("version");

    LifecycleDefinitionEntity existing =
        definitionRepo
            .findFirstByOrganizationIdAndDefinitionTypeAndDefinitionKeyAndStatusOrderByVersionDesc(
                scope.organizationId(), type, key, "ACTIVE")
            .orElse(null);

    LifecycleDefinitionEntity entity = new LifecycleDefinitionEntity();
    entity.setId(UUID.randomUUID().toString());
    entity.setOrganizationId(scope.organizationId());
    entity.setBranchId(scope.branchId());
    entity.setAcademicSessionId(scope.academicSessionId());
    entity.setDefinitionType(type);
    entity.setDefinitionKey(key);
    entity.setStatus("ACTIVE");
    entity.setVersion(existing == null ? 1 : existing.getVersion() + 1);
    entity.setPayload(payload);
    entity.setCreatedAt(Instant.now());
    entity.setUpdatedAt(Instant.now());

    if (existing != null) {
      existing.setStatus("SUPERSEDED");
      existing.setUpdatedAt(Instant.now());
      definitionRepo.save(existing);
    }
    return toDefinitionDto(definitionRepo.save(entity));
  }

  @Transactional
  public Map<String, Object> promoteByClass(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireLifecycleWrite(scope);
    String classValue = stringOr(body.get("classValue"), null);
    if (classValue == null || classValue.isBlank()) {
      throw new StudentException("VALIDATION", "classValue is required");
    }
    Map<String, Object> settings = lifecycleSettings(scope);
    String classField = stringOr(settings.get("classFieldKey"), "classApplied");
    List<UUID> studentIds = new ArrayList<>();
    for (StudentRecordEntity student : studentsInScope(scope)) {
      if (classValue.equals(stringOr(student.getAnswers().get(classField), ""))) {
        studentIds.add(student.getId());
      }
    }
    if (studentIds.isEmpty()) {
      throw new StudentException("NOT_FOUND", "No students found in class '" + classValue + "'");
    }
    Map<String, Object> promoteBody = new LinkedHashMap<>(body);
    promoteBody.put("studentIds", studentIds.stream().map(UUID::toString).toList());
    Map<String, Object> out = promote(promoteBody);
    out.put("classValue", classValue);
    return out;
  }

  @Transactional
  public Map<String, Object> rolloverByClass(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireLifecycleWrite(scope);
    String classValue = stringOr(body.get("classValue"), null);
    if (classValue == null || classValue.isBlank()) {
      throw new StudentException("VALIDATION", "classValue is required");
    }
    Map<String, Object> settings = lifecycleSettings(scope);
    String classField = stringOr(settings.get("classFieldKey"), "classApplied");
    List<UUID> studentIds = new ArrayList<>();
    for (StudentRecordEntity student : studentsInScope(scope)) {
      if (classValue.equals(stringOr(student.getAnswers().get(classField), ""))) {
        studentIds.add(student.getId());
      }
    }
    if (studentIds.isEmpty()) {
      throw new StudentException("NOT_FOUND", "No students found in class '" + classValue + "'");
    }
    Map<String, Object> rolloverBody = new LinkedHashMap<>(body);
    rolloverBody.put("studentIds", studentIds.stream().map(UUID::toString).toList());
    Map<String, Object> out = rollover(rolloverBody);
    out.put("classValue", classValue);
    return out;
  }

  @Transactional
  public Map<String, Object> promote(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireLifecycleWrite(scope);
    ensureDefaults(scope);
    List<UUID> studentIds = parseStudentIds(body);
    if (studentIds.isEmpty()) {
      throw new StudentException("VALIDATION", "studentIds is required");
    }
    Map<String, Object> settings = lifecycleSettings(scope);
    String classField = stringOr(settings.get("classFieldKey"), "classApplied");
    String mapKey =
        stringOr(body.get("promotionMapKey"), stringOr(settings.get("defaultPromotionMapKey"), "default_grade_map"));
    Map<String, Object> mapDef = requireDefinition(scope, LifecycleCatalog.TYPE_PROMOTION_MAP, mapKey);
    Map<String, String> mappings = stringMap(mapDef.get("mappings"));
    String explicitTarget = stringOr(body.get("targetClass"), null);
    String reason = stringOr(body.get("reason"), "Annual promotion");
    Map<String, Object> statusPolicy = statusPolicy(scope, settings);

    List<Map<String, Object>> results = new ArrayList<>();
    List<LifecycleEventEntity> batchEvents = new ArrayList<>();
    List<StudentEnrollmentEntity> batchEnrollments = new ArrayList<>();
    String sessionKey =
        stringOr(scope.academicSessionId(), stringOr(settings.get("currentSessionKey"), ""));
    for (UUID studentId : studentIds) {
      StudentRecordEntity student = requireStudent(studentId, scope.organizationId());
      assertNotTerminal(student, statusPolicy);
      String fromClass = stringOr(student.getAnswers().get(classField), "");
      String toClass =
          explicitTarget != null && !explicitTarget.isBlank()
              ? explicitTarget
              : mappings.get(fromClass);
      if (toClass == null || toClass.isBlank()) {
        throw new StudentException(
            "VALIDATION",
            "No promotion mapping for class '" + fromClass + "' (student " + studentId + ")");
      }
      String fromStatus = student.getStatus();
      String fromSession = stringOr(student.getAcademicSessionId(), sessionKey);
      // SPM-8: snapshot prior placement before mutating class/session (D8).
      StudentEnrollmentEntity enrollment =
          captureEnrollmentSnapshot(
              scope,
              student,
              classField,
              fromClass,
              toClass,
              fromSession,
              fromSession,
              LifecycleCatalog.EVENT_PROMOTE,
              reason,
              null);
      batchEnrollments.add(enrollment);

      student.getAnswers().put(classField, toClass);
      String promotedStatus = stringOr(statusPolicy.get("promotedStatus"), "ACTIVE");
      student.setStatus(promotedStatus);
      student.setUpdatedAt(Instant.now());
      appendHistory(
          student,
          LifecycleCatalog.EVENT_PROMOTE,
          reason,
          Map.of("fromClass", fromClass, "toClass", toClass, "fromStatus", fromStatus));

      LifecycleEventEntity event =
          newEvent(
              scope,
              student,
              LifecycleCatalog.EVENT_PROMOTE,
              "COMPLETED",
              stringOr(body.get("idempotencyKey"), null),
              Map.of(
                  "fromClass", fromClass,
                  "toClass", toClass,
                  "classFieldKey", classField,
                  "promotionMapKey", mapKey,
                  "reason", reason,
                  "fromSession", fromSession,
                  "toSession", fromSession,
                  "enrollmentId", enrollment.getId().toString()));
      enrollment.setLifecycleEventId(event.getId());
      enrollmentRepo.save(enrollment);
      batchEvents.add(event);
      studentRepo.save(student);
      boolean override =
          explicitTarget != null
              && !explicitTarget.isBlank()
              && !explicitTarget.equals(mappings.get(fromClass));
      engines.startWorkflowRuntime(
          scope,
          "promotion_override",
          "PROMOTION",
          event.getId().toString(),
          (override ? "Promotion override · " : "Promotion · ") + student.getAdmissionNo(),
          null,
          Map.of(
              "studentId",
              studentId.toString(),
              "fromClass",
              fromClass,
              "toClass",
              toClass,
              "override",
              override),
          true);
      Map<String, Object> row = new LinkedHashMap<>();
      row.put("studentId", student.getId().toString());
      row.put("admissionNo", student.getAdmissionNo());
      row.put("fromClass", fromClass);
      row.put("toClass", toClass);
      row.put("status", student.getStatus());
      row.put("eventId", event.getId().toString());
      row.put("referenceNo", event.getReferenceNo());
      results.add(row);
    }
    MigrationRunEntity run =
        persistMigrationRun(
            scope,
            LifecycleCatalog.EVENT_PROMOTE,
            sessionKey,
            sessionKey,
            reason,
            results,
            batchEvents,
            batchEnrollments,
            body);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("count", results.size());
    out.put("results", results);
    out.put("migrationRunId", run.getId().toString());
    return out;
  }

  @Transactional
  public Map<String, Object> rollover(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireLifecycleWrite(scope);
    ensureDefaults(scope);
    List<UUID> studentIds = parseStudentIds(body);
    if (studentIds.isEmpty()) {
      throw new StudentException("VALIDATION", "studentIds is required");
    }
    Map<String, Object> settings = lifecycleSettings(scope);
    String targetSession =
        stringOr(body.get("targetSessionId"), stringOr(body.get("targetSessionKey"), null));
    if (targetSession == null || targetSession.isBlank()) {
      String currentKey =
          stringOr(scope.academicSessionId(), stringOr(settings.get("currentSessionKey"), "2025-26"));
      Map<String, Object> sessionDef =
          requireDefinition(scope, LifecycleCatalog.TYPE_ACADEMIC_SESSION, currentKey);
      targetSession = stringOr(sessionDef.get("nextSessionKey"), null);
    }
    if (targetSession == null || targetSession.isBlank()) {
      throw new StudentException("VALIDATION", "targetSessionId is required (or configure nextSessionKey)");
    }
    boolean alsoPromote = Boolean.TRUE.equals(body.get("alsoPromote"));
    String reason = stringOr(body.get("reason"), "Session rollover to " + targetSession);
    Map<String, Object> statusPolicy = statusPolicy(scope, settings);
    String classField = stringOr(settings.get("classFieldKey"), "classApplied");
    Map<String, String> mappings = Map.of();
    if (alsoPromote) {
      String mapKey =
          stringOr(
              body.get("promotionMapKey"),
              stringOr(settings.get("defaultPromotionMapKey"), "default_grade_map"));
      mappings = stringMap(requireDefinition(scope, LifecycleCatalog.TYPE_PROMOTION_MAP, mapKey).get("mappings"));
    }

    List<Map<String, Object>> results = new ArrayList<>();
    List<LifecycleEventEntity> batchEvents = new ArrayList<>();
    List<StudentEnrollmentEntity> batchEnrollments = new ArrayList<>();
    String batchFromSession = null;
    for (UUID studentId : studentIds) {
      StudentRecordEntity student = requireStudent(studentId, scope.organizationId());
      assertNotTerminal(student, statusPolicy);
      String fromSession = student.getAcademicSessionId();
      if (batchFromSession == null) {
        batchFromSession = fromSession;
      }
      String fromClass = stringOr(student.getAnswers().get(classField), "");
      String toClass = fromClass;
      if (alsoPromote) {
        String mapped = mappings.get(fromClass);
        if (mapped != null && !mapped.isBlank()) {
          toClass = mapped;
        }
      }
      // SPM-8: snapshot prior placement before mutating class/session (D8).
      StudentEnrollmentEntity enrollment =
          captureEnrollmentSnapshot(
              scope,
              student,
              classField,
              fromClass,
              toClass,
              stringOr(fromSession, ""),
              targetSession,
              LifecycleCatalog.EVENT_ROLLOVER,
              reason,
              Map.of("alsoPromote", alsoPromote));
      batchEnrollments.add(enrollment);

      if (alsoPromote && !toClass.equals(fromClass)) {
        student.getAnswers().put(classField, toClass);
      }
      student.setAcademicSessionId(targetSession);
      student.setUpdatedAt(Instant.now());
      appendHistory(
          student,
          LifecycleCatalog.EVENT_ROLLOVER,
          reason,
          Map.of(
              "fromSession", stringOr(fromSession, ""),
              "toSession", targetSession,
              "fromClass", fromClass,
              "toClass", toClass));

      LifecycleEventEntity event =
          newEvent(
              scope,
              student,
              LifecycleCatalog.EVENT_ROLLOVER,
              "COMPLETED",
              stringOr(body.get("idempotencyKey"), null),
              Map.of(
                  "fromSession", stringOr(fromSession, ""),
                  "toSession", targetSession,
                  "fromClass", fromClass,
                  "toClass", toClass,
                  "alsoPromote", alsoPromote,
                  "reason", reason,
                  "enrollmentId", enrollment.getId().toString()));
      enrollment.setLifecycleEventId(event.getId());
      enrollmentRepo.save(enrollment);
      batchEvents.add(event);
      studentRepo.save(student);
      Map<String, Object> row = new LinkedHashMap<>();
      row.put("studentId", student.getId().toString());
      row.put("admissionNo", student.getAdmissionNo());
      row.put("fromSession", fromSession);
      row.put("toSession", targetSession);
      row.put("fromClass", fromClass);
      row.put("toClass", toClass);
      row.put("eventId", event.getId().toString());
      results.add(row);
    }
    MigrationRunEntity run =
        persistMigrationRun(
            scope,
            LifecycleCatalog.EVENT_ROLLOVER,
            stringOr(batchFromSession, stringOr(scope.academicSessionId(), "")),
            targetSession,
            reason,
            results,
            batchEvents,
            batchEnrollments,
            body);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("count", results.size());
    out.put("targetSessionId", targetSession);
    out.put("results", results);
    out.put("migrationRunId", run.getId().toString());
    return out;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> previewTcClearance(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireLifecycle(scope);
    ensureDefaults(scope);
    UUID studentId = parseUuid(body.get("studentId"), "studentId");
    Map<String, Object> settings = lifecycleSettings(scope);
    String tcPolicyKey =
        stringOr(body.get("tcPolicyKey"), stringOr(settings.get("defaultTcPolicyKey"), "default_tc"));
    Map<String, Object> tcPolicy = requireDefinition(scope, LifecycleCatalog.TYPE_TC_POLICY, tcPolicyKey);
    StudentRecordEntity student = requireStudent(studentId, scope.organizationId());
    return TcClearanceService.evaluate(scope, engines, student, tcPolicy, body);
  }

  @Transactional
  public Map<String, Object> issueTc(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireLifecycle(scope);
    ensureDefaults(scope);
    UUID studentId = parseUuid(body.get("studentId"), "studentId");
    String idempotencyKey = stringOr(body.get("idempotencyKey"), null);
    if (idempotencyKey != null && !idempotencyKey.isBlank()) {
      var existing =
          eventRepo.findByOrganizationIdAndIdempotencyKey(scope.organizationId(), idempotencyKey);
      if (existing.isPresent()) {
        return toEventDto(existing.get());
      }
    }

    Map<String, Object> settings = lifecycleSettings(scope);
    Map<String, Object> statusPolicy = statusPolicy(scope, settings);
    String tcPolicyKey =
        stringOr(body.get("tcPolicyKey"), stringOr(settings.get("defaultTcPolicyKey"), "default_tc"));
    Map<String, Object> tcPolicy = requireDefinition(scope, LifecycleCatalog.TYPE_TC_POLICY, tcPolicyKey);
    StudentRecordEntity student = requireStudent(studentId, scope.organizationId());
    if (Boolean.TRUE.equals(tcPolicy.get("blockIfTerminal"))) {
      assertNotTerminal(student, statusPolicy);
    }
    Map<String, Object> clearance = TcClearanceService.evaluate(scope, engines, student, tcPolicy, body);
    TcClearanceService.requireCleared(clearance);

    String reason = stringOr(body.get("reason"), "Transfer certificate issued");
    String leavingDate = stringOr(body.get("leavingDate"), LocalDate.now().toString());
    String remarks = stringOr(body.get("remarks"), "");
    String fromStatus = student.getStatus();
    String tcStatus = stringOr(statusPolicy.get("tcStatus"), "TRANSFERRED");
    student.setStatus(tcStatus);
    student.setUpdatedAt(Instant.now());

    String classField = stringOr(settings.get("classFieldKey"), "classApplied");
    Map<String, Object> tcMeta = new LinkedHashMap<>();
    tcMeta.put("reason", reason);
    tcMeta.put("leavingDate", leavingDate);
    tcMeta.put("remarks", remarks);
    tcMeta.put("fromStatus", fromStatus);
    tcMeta.put("toStatus", tcStatus);
    appendHistory(student, LifecycleCatalog.EVENT_TC, reason, tcMeta);

    String templateKey =
        stringOr(
            body.get("templateKey"),
            stringOr(tcPolicy.get("templateKey"), stringOr(settings.get("tcTemplateKey"), "transfer_certificate")));
    // CM-4: allocate series + QR token before render so the PDF includes verify binds.
    StudentDocumentService.TransferIssuePrep prep = documents.prepareTransferIssue();
    Map<String, Object> document =
        tryRenderTc(
            scope, student, templateKey, leavingDate, reason, remarks, classField, prep);

    Map<String, Object> issuedDoc = null;
    if (document != null && "READY".equals(document.get("status"))) {
      try {
        Map<String, Object> renderedPayload = new LinkedHashMap<>();
        renderedPayload.put("contentBase64", document.get("contentBase64"));
        renderedPayload.put("fileName", document.getOrDefault("fileName", templateKey + ".pdf"));
        renderedPayload.put("contentType", "application/pdf");
        if (document.get("byteLength") != null) {
          renderedPayload.put("byteLength", document.get("byteLength"));
        }
        issuedDoc =
            documents.persistTransferCertificate(
                student, templateKey, prep, renderedPayload, tcMeta);
        document.put("studentDocumentId", issuedDoc.get("id"));
        document.put("referenceNo", prep.referenceNo());
        document.put("verifyUrl", prep.verifyUrl());
        document.put("verificationToken", prep.verificationToken());
        document.put("downloadPath", issuedDoc.get("downloadPath"));
      } catch (RuntimeException ex) {
        document.put("persistError", ex.getMessage());
      }
    }

    Map<String, Object> payload = new LinkedHashMap<>(tcMeta);
    payload.put("templateKey", templateKey);
    payload.put("document", document);
    payload.put("tcPolicyKey", tcPolicyKey);
    payload.put("clearance", clearance);
    if (issuedDoc != null) {
      payload.put("studentDocumentId", issuedDoc.get("id"));
      payload.put("referenceNo", issuedDoc.get("referenceNo"));
    }

    LifecycleEventEntity event =
        newEvent(scope, student, LifecycleCatalog.EVENT_TC, "COMPLETED", idempotencyKey, payload);
    eventRepo.save(event);
    studentRepo.save(student);
    engines.startWorkflowRuntime(
        scope,
        "tc_withdrawal",
        "TC_WITHDRAWAL",
        event.getId().toString(),
        "TC · " + studentId,
        null,
        Map.of("studentId", studentId.toString(), "reason", reason),
        true);

    Map<String, Object> out = toEventDto(event);
    out.put("student", slimStudent(student, classField));
    out.put("hasTcDocument", document != null && "READY".equals(document.get("status")));
    if (issuedDoc != null) {
      out.put("studentDocumentId", issuedDoc.get("id"));
      out.put("referenceNo", issuedDoc.get("referenceNo"));
      out.put("verifyUrl", issuedDoc.get("verifyUrl"));
    }
    return out;
  }

  @Transactional
  public Map<String, Object> markDropout(Map<String, Object> body) {
    return statusTransition(body, LifecycleCatalog.EVENT_DROPOUT, "dropoutStatus", "DROPOUT");
  }

  @Transactional
  public Map<String, Object> markAlumni(Map<String, Object> body) {
    return statusTransition(body, LifecycleCatalog.EVENT_ALUMNI, "alumniStatus", "ALUMNI");
  }

  /** Move one student to another section without changing their status. */
  @Transactional
  public Map<String, Object> changeSection(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireLifecycle(scope);
    ensureDefaults(scope);
    UUID studentId = parseUuid(body.get("studentId"), "studentId");
    Map<String, Object> settings = lifecycleSettings(scope);
    Map<String, Object> statusPolicy = statusPolicy(scope, settings);
    StudentRecordEntity student = requireStudent(studentId, scope.organizationId());
    assertNotTerminal(student, statusPolicy);
    String classField = stringOr(settings.get("classFieldKey"), "classApplied");
    String toClass = stringOr(body.get("targetClass"), "");
    if (toClass.isBlank()) {
      throw new StudentException("VALIDATION", "targetClass is required");
    }
    String fromClass = stringOr(student.getAnswers().get(classField), "");
    if (toClass.equals(fromClass)) {
      throw new StudentException("VALIDATION", "The student is already in " + toClass);
    }
    String reason = stringOr(body.get("reason"), "Section change");
    student.getAnswers().put(classField, toClass);
    student.setUpdatedAt(Instant.now());
    appendHistory(
        student,
        LifecycleCatalog.EVENT_SECTION_CHANGE,
        reason,
        Map.of("fromClass", fromClass, "toClass", toClass));
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("fromClass", fromClass);
    payload.put("toClass", toClass);
    payload.put("classFieldKey", classField);
    payload.put("reason", reason);
    LifecycleEventEntity event =
        newEvent(
            scope,
            student,
            LifecycleCatalog.EVENT_SECTION_CHANGE,
            "COMPLETED",
            stringOr(body.get("idempotencyKey"), null),
            payload);
    eventRepo.save(event);
    studentRepo.save(student);
    Map<String, Object> out = toEventDto(event);
    out.put("student", slimStudent(student, classField));
    return out;
  }

  /** Move one student to another campus. The student id and admission number stay the same. */
  @Transactional
  public Map<String, Object> transferCampus(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireLifecycle(scope);
    ensureDefaults(scope);
    UUID studentId = parseUuid(body.get("studentId"), "studentId");
    Map<String, Object> settings = lifecycleSettings(scope);
    Map<String, Object> statusPolicy = statusPolicy(scope, settings);
    StudentRecordEntity student = requireStudent(studentId, scope.organizationId());
    assertNotTerminal(student, statusPolicy);
    String targetBranch = stringOr(body.get("targetBranchId"), "");
    if (targetBranch.isBlank()) {
      throw new StudentException("VALIDATION", "targetBranchId is required");
    }
    String fromBranch = stringOr(student.getBranchId(), "");
    if (targetBranch.equals(fromBranch)) {
      throw new StudentException("VALIDATION", "The student is already on that campus");
    }
    String classField = stringOr(settings.get("classFieldKey"), "classApplied");
    String targetClass = stringOr(body.get("targetClass"), "");
    Map<String, Object> answers =
        student.getAnswers() != null ? student.getAnswers() : new LinkedHashMap<>();
    if (student.getAnswers() == null) {
      student.setAnswers(answers);
    }
    String fromClass = stringOr(answers.get(classField), "");
    String reason = stringOr(body.get("reason"), "Campus transfer");
    student.setBranchId(targetBranch);
    if (!targetClass.isBlank()) {
      answers.put(classField, targetClass);
    }
    student.setUpdatedAt(Instant.now());
    Map<String, Object> meta = new LinkedHashMap<>();
    meta.put("fromBranchId", fromBranch);
    meta.put("toBranchId", targetBranch);
    meta.put("fromClass", fromClass);
    if (!targetClass.isBlank()) {
      meta.put("toClass", targetClass);
    }
    appendHistory(student, LifecycleCatalog.EVENT_CAMPUS_TRANSFER, reason, meta);
    LifecycleEventEntity event =
        newEvent(
            scope,
            student,
            LifecycleCatalog.EVENT_CAMPUS_TRANSFER,
            "COMPLETED",
            stringOr(body.get("idempotencyKey"), null),
            meta);
    eventRepo.save(event);
    studentRepo.save(student);
    Map<String, Object> out = toEventDto(event);
    out.put("studentId", student.getId().toString());
    out.put("branchId", student.getBranchId());
    return out;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listEvents(UUID studentId) {
    TenantScope scope = TenantContext.require();
    requireLifecycle(scope);
    List<LifecycleEventEntity> events;
    if (studentId != null) {
      events =
          eventRepo.findByOrganizationIdAndStudentIdOrderByCreatedAtDesc(
              scope.organizationId(), studentId);
    } else {
      events = eventRepo.findByOrganizationIdOrderByCreatedAtDesc(scope.organizationId());
    }
    return events.stream().limit(100).map(this::toEventDto).toList();
  }

  /** SPM-8: Prior academic placements preserved before promote/rollover. */
  @Transactional(readOnly = true)
  public List<Map<String, Object>> listEnrollments(UUID studentId) {
    TenantScope scope = TenantContext.require();
    requireLifecycle(scope);
    if (studentId == null) {
      throw new StudentException("VALIDATION", "studentId is required");
    }
    requireStudent(studentId, scope.organizationId());
    return enrollmentRepo
        .findByOrganizationIdAndStudentIdOrderByCreatedAtDesc(scope.organizationId(), studentId)
        .stream()
        .limit(100)
        .map(this::toEnrollmentDto)
        .toList();
  }

  /** SPM-7: Batch Migrations register — stored runs plus derived orphan promote/rollover groups. */
  @Transactional(readOnly = true)
  public List<Map<String, Object>> listMigrationRuns(String sessionFilter) {
    TenantScope scope = TenantContext.require();
    requireLifecycle(scope);
    List<Map<String, Object>> runs = new ArrayList<>();
    for (MigrationRunEntity run :
        migrationRunRepo.findByOrganizationIdOrderByCreatedAtDesc(scope.organizationId())) {
      Map<String, Object> dto = toMigrationRunDto(run);
      if (matchesSessionFilter(dto, sessionFilter)) {
        runs.add(dto);
      }
    }
    List<LifecycleEventEntity> orphans =
        eventRepo.findByOrganizationIdAndMigrationRunIdIsNullAndEventTypeInOrderByCreatedAtDesc(
            scope.organizationId(),
            List.of(LifecycleCatalog.EVENT_PROMOTE, LifecycleCatalog.EVENT_ROLLOVER));
    List<Map<String, Object>> orphanDtos =
        orphans.stream().limit(500).map(this::toEventDto).toList();
    for (Map<String, Object> derived : MigrationRunSupport.deriveOrphanRuns(orphanDtos)) {
      if (matchesSessionFilter(derived, sessionFilter)) {
        runs.add(derived);
      }
    }
    runs.sort(
        (a, b) -> {
          Instant ia = parseInstantSafe(stringOr(a.get("createdAt"), null));
          Instant ib = parseInstantSafe(stringOr(b.get("createdAt"), null));
          if (ia == null && ib == null) {
            return 0;
          }
          if (ia == null) {
            return 1;
          }
          if (ib == null) {
            return -1;
          }
          return ib.compareTo(ia);
        });
    return runs.stream().limit(200).toList();
  }

  @Transactional(readOnly = true)
  public Map<String, Object> migrationRunDetail(String runId) {
    TenantScope scope = TenantContext.require();
    requireLifecycle(scope);
    if (runId == null || runId.isBlank()) {
      throw new StudentException("VALIDATION", "runId is required");
    }
    if (runId.startsWith("derived:")) {
      return derivedMigrationDetail(scope, runId);
    }
    UUID id;
    try {
      id = UUID.fromString(runId);
    } catch (IllegalArgumentException ex) {
      throw new StudentException("VALIDATION", "runId must be a UUID");
    }
    MigrationRunEntity run =
        migrationRunRepo
            .findByIdAndOrganizationId(id, scope.organizationId())
            .orElseThrow(() -> new StudentException("NOT_FOUND", "Migration run not found"));
    List<LifecycleEventEntity> events =
        eventRepo.findByOrganizationIdAndMigrationRunIdOrderByCreatedAtAsc(
            scope.organizationId(), run.getId());
    Map<String, Object> out = toMigrationRunDto(run);
    out.put("students", events.stream().map(this::toMigrationStudentRow).toList());
    return out;
  }

  private Map<String, Object> derivedMigrationDetail(TenantScope scope, String runId) {
    List<Map<String, Object>> runs = listMigrationRuns(null);
    Map<String, Object> match =
        runs.stream()
            .filter(r -> runId.equals(String.valueOf(r.get("id"))))
            .findFirst()
            .orElseThrow(() -> new StudentException("NOT_FOUND", "Migration run not found"));
    @SuppressWarnings("unchecked")
    List<String> eventIds =
        match.get("eventIds") instanceof List<?> list
            ? list.stream().map(String::valueOf).toList()
            : List.of();
    List<Map<String, Object>> students = new ArrayList<>();
    for (String eventId : eventIds) {
      try {
        UUID eid = UUID.fromString(eventId);
        eventRepo
            .findByIdAndOrganizationId(eid, scope.organizationId())
            .ifPresent(e -> students.add(toMigrationStudentRow(e)));
      } catch (IllegalArgumentException ignored) {
        // skip bad ids
      }
    }
    Map<String, Object> out = new LinkedHashMap<>(match);
    out.put("students", students);
    return out;
  }

  private MigrationRunEntity persistMigrationRun(
      TenantScope scope,
      String runType,
      String fromSession,
      String toSession,
      String reason,
      List<Map<String, Object>> results,
      List<LifecycleEventEntity> events,
      List<StudentEnrollmentEntity> enrollments,
      Map<String, Object> body) {
    Map<String, String> agg = MigrationRunSupport.aggregateClassSections(results);
    Instant now = Instant.now();
    UUID runId = UUID.randomUUID();
    MigrationRunEntity run = new MigrationRunEntity();
    run.setId(runId);
    run.setOrganizationId(scope.organizationId());
    run.setBranchId(scope.branchId());
    run.setRunType(runType);
    run.setFromSession(fromSession);
    run.setToSession(toSession);
    run.setFromClasses(agg.get("fromClasses"));
    run.setFromSections(agg.get("fromSections"));
    run.setToClasses(agg.get("toClasses"));
    run.setToSections(agg.get("toSections"));
    run.setTotalStudents(results.size());
    run.setActorUserId(stringOr(scope.userId(), null));
    run.setActorRole(stringOr(scope.roleCode(), null));
    String actorLabel =
        firstNonBlank(
            stringOr(body.get("actorLabel"), null),
            stringOr(body.get("migratedBy"), null),
            actorDisplay(scope));
    run.setActorLabel(actorLabel);
    run.setReason(reason);
    run.setStatus("COMPLETED");
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("classValue", body.get("classValue"));
    payload.put("promotionMapKey", body.get("promotionMapKey"));
    payload.put("alsoPromote", body.get("alsoPromote"));
    run.setPayload(payload);
    run.setCreatedAt(now);
    run.setUpdatedAt(now);
    migrationRunRepo.save(run);
    for (LifecycleEventEntity event : events) {
      event.setMigrationRunId(runId);
      eventRepo.save(event);
    }
    if (enrollments != null) {
      for (StudentEnrollmentEntity enrollment : enrollments) {
        enrollment.setMigrationRunId(runId);
        enrollmentRepo.save(enrollment);
      }
    }
    return run;
  }

  /**
   * Persist an immutable prior-placement snapshot <em>before</em> mutate. Caller links
   * {@code lifecycleEventId} after the event is created.
   */
  private StudentEnrollmentEntity captureEnrollmentSnapshot(
      TenantScope scope,
      StudentRecordEntity student,
      String classField,
      String fromClass,
      String toClass,
      String fromSession,
      String toSession,
      String triggerEvent,
      String reason,
      Map<String, Object> extraPayload) {
    String classSectionRaw = stringOr(student.getAnswers().get(classField), fromClass);
    Map<String, Object> fields =
        EnrollmentSnapshotSupport.buildSnapshotFields(
            classSectionRaw,
            fromSession,
            toSession,
            fromClass,
            toClass,
            student.getStatus(),
            triggerEvent,
            classField,
            reason);
    StudentEnrollmentEntity row = new StudentEnrollmentEntity();
    row.setId(UUID.randomUUID());
    row.setOrganizationId(scope.organizationId());
    row.setBranchId(stringOr(student.getBranchId(), scope.branchId()));
    row.setStudentId(student.getId());
    row.setAcademicSessionId(stringOr(fields.get("academicSessionId"), fromSession));
    row.setClassValue(stringOr(fields.get("classValue"), ""));
    row.setSectionValue(stringOr(fields.get("sectionValue"), ""));
    row.setClassSection(stringOr(fields.get("classSection"), classSectionRaw));
    row.setStudentStatus(stringOr(fields.get("studentStatus"), student.getStatus()));
    row.setTriggerEvent(triggerEvent);
    row.setFromSession(stringOr(fields.get("fromSession"), fromSession));
    row.setToSession(stringOr(fields.get("toSession"), toSession));
    row.setFromClass(stringOr(fields.get("fromClass"), fromClass));
    row.setToClass(stringOr(fields.get("toClass"), toClass));
    row.setActorUserId(stringOr(scope.userId(), null));
    row.setReason(reason);
    Map<String, Object> payload = new LinkedHashMap<>(fields);
    if (extraPayload != null && !extraPayload.isEmpty()) {
      payload.putAll(extraPayload);
    }
    row.setPayload(payload);
    row.setCreatedAt(Instant.now());
    return enrollmentRepo.save(row);
  }

  private Map<String, Object> toEnrollmentDto(StudentEnrollmentEntity e) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", e.getId().toString());
    dto.put("studentId", e.getStudentId().toString());
    dto.put("academicSessionId", stringOr(e.getAcademicSessionId(), ""));
    dto.put("classValue", stringOr(e.getClassValue(), ""));
    dto.put("sectionValue", stringOr(e.getSectionValue(), ""));
    dto.put("classSection", stringOr(e.getClassSection(), ""));
    dto.put("studentStatus", stringOr(e.getStudentStatus(), ""));
    dto.put("triggerEvent", e.getTriggerEvent());
    dto.put("fromSession", stringOr(e.getFromSession(), ""));
    dto.put("toSession", stringOr(e.getToSession(), ""));
    dto.put("fromClass", stringOr(e.getFromClass(), ""));
    dto.put("toClass", stringOr(e.getToClass(), ""));
    dto.put(
        "lifecycleEventId",
        e.getLifecycleEventId() != null ? e.getLifecycleEventId().toString() : null);
    dto.put(
        "migrationRunId", e.getMigrationRunId() != null ? e.getMigrationRunId().toString() : null);
    dto.put("actorUserId", stringOr(e.getActorUserId(), ""));
    dto.put("reason", stringOr(e.getReason(), ""));
    dto.put("payload", e.getPayload() != null ? e.getPayload() : Map.of());
    dto.put("createdAt", e.getCreatedAt() != null ? e.getCreatedAt().toString() : null);
    return dto;
  }

  private Map<String, Object> toMigrationRunDto(MigrationRunEntity run) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", run.getId().toString());
    dto.put("derived", false);
    dto.put("runType", run.getRunType());
    dto.put("fromSession", stringOr(run.getFromSession(), ""));
    dto.put("toSession", stringOr(run.getToSession(), ""));
    dto.put("fromClasses", stringOr(run.getFromClasses(), ""));
    dto.put("fromSections", stringOr(run.getFromSections(), ""));
    dto.put("toClasses", stringOr(run.getToClasses(), ""));
    dto.put("toSections", stringOr(run.getToSections(), ""));
    dto.put("totalStudents", run.getTotalStudents());
    dto.put("actorUserId", stringOr(run.getActorUserId(), ""));
    dto.put("actorRole", stringOr(run.getActorRole(), ""));
    dto.put("actorLabel", stringOr(run.getActorLabel(), actorFallback(run)));
    dto.put("reason", stringOr(run.getReason(), ""));
    dto.put("status", run.getStatus());
    dto.put("createdAt", run.getCreatedAt() != null ? run.getCreatedAt().toString() : null);
    return dto;
  }

  private Map<String, Object> toMigrationStudentRow(LifecycleEventEntity event) {
    Map<String, Object> row = new LinkedHashMap<>();
    row.put("eventId", event.getId().toString());
    row.put("studentId", event.getStudentId().toString());
    row.put("eventType", event.getEventType());
    row.put("referenceNo", event.getReferenceNo());
    row.put("createdAt", event.getCreatedAt() != null ? event.getCreatedAt().toString() : null);
    Map<String, Object> payload = event.getPayload() != null ? event.getPayload() : Map.of();
    row.put("fromClass", stringOr(payload.get("fromClass"), ""));
    row.put("toClass", stringOr(payload.get("toClass"), ""));
    row.put("fromSession", stringOr(payload.get("fromSession"), ""));
    row.put("toSession", stringOr(payload.get("toSession"), ""));
    studentRepo
        .findByIdAndOrganizationId(event.getStudentId(), event.getOrganizationId())
        .ifPresent(
            s -> {
              row.put("admissionNo", s.getAdmissionNo());
              row.put(
                  "fullName",
                  stringOr(s.getAnswers() != null ? s.getAnswers().get("fullName") : null, ""));
              row.put("status", s.getStatus());
            });
    return row;
  }

  private static boolean matchesSessionFilter(Map<String, Object> dto, String sessionFilter) {
    if (sessionFilter == null || sessionFilter.isBlank()) {
      return true;
    }
    String needle = sessionFilter.trim();
    return needle.equalsIgnoreCase(stringOr(dto.get("fromSession"), ""))
        || needle.equalsIgnoreCase(stringOr(dto.get("toSession"), ""));
  }

  private static String actorDisplay(TenantScope scope) {
    String user = stringOr(scope.userId(), "");
    String role = stringOr(scope.roleCode(), "");
    if (!user.isBlank() && !role.isBlank()) {
      return user + " (" + role + ")";
    }
    if (!user.isBlank()) {
      return user;
    }
    return role;
  }

  private static String actorFallback(MigrationRunEntity run) {
    String user = stringOr(run.getActorUserId(), "");
    String role = stringOr(run.getActorRole(), "");
    if (!user.isBlank() && !role.isBlank()) {
      return user + " (" + role + ")";
    }
    if (!user.isBlank()) {
      return user;
    }
    return role;
  }

  private static String firstNonBlank(String... values) {
    if (values == null) {
      return "";
    }
    for (String v : values) {
      if (v != null && !v.isBlank()) {
        return v;
      }
    }
    return "";
  }

  private static Instant parseInstantSafe(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    try {
      return Instant.parse(raw);
    } catch (Exception ex) {
      return null;
    }
  }

  private Map<String, Object> statusTransition(
      Map<String, Object> body, String eventType, String statusKey, String defaultStatus) {
    TenantScope scope = TenantContext.require();
    requireLifecycle(scope);
    ensureDefaults(scope);
    UUID studentId = parseUuid(body.get("studentId"), "studentId");
    Map<String, Object> settings = lifecycleSettings(scope);
    Map<String, Object> statusPolicy = statusPolicy(scope, settings);
    StudentRecordEntity student = requireStudent(studentId, scope.organizationId());
    assertNotTerminal(student, statusPolicy);
    String reason = stringOr(body.get("reason"), eventType);
    String fromStatus = student.getStatus();
    String toStatus = stringOr(statusPolicy.get(statusKey), defaultStatus);
    student.setStatus(toStatus);
    student.setUpdatedAt(Instant.now());
    appendHistory(
        student,
        eventType,
        reason,
        Map.of("fromStatus", fromStatus, "toStatus", toStatus));

    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("reason", reason);
    payload.put("fromStatus", fromStatus);
    payload.put("toStatus", toStatus);
    LifecycleEventEntity event =
        newEvent(
            scope,
            student,
            eventType,
            "COMPLETED",
            stringOr(body.get("idempotencyKey"), null),
            payload);
    eventRepo.save(event);
    studentRepo.save(student);
    Map<String, Object> out = toEventDto(event);
    out.put("studentId", student.getId().toString());
    out.put("status", student.getStatus());
    return out;
  }

  private Map<String, Object> tryRenderTc(
      TenantScope scope,
      StudentRecordEntity student,
      String templateKey,
      String leavingDate,
      String reason,
      String remarks,
      String classField,
      StudentDocumentService.TransferIssuePrep prep) {
    Map<String, Object> data = new LinkedHashMap<>();
    Map<String, Object> studentData = new LinkedHashMap<>();
    studentData.put("id", student.getId().toString());
    studentData.put("name", stringOr(student.getAnswers().get("fullName"), student.getAdmissionNo()));
    studentData.put("admissionNo", student.getAdmissionNo());
    studentData.put("classSection", stringOr(student.getAnswers().get(classField), ""));
    studentData.put("status", student.getStatus());
    studentData.putAll(student.getAnswers());
    data.put("student", studentData);
    Map<String, Object> tc = new LinkedHashMap<>();
    tc.put("leavingDate", leavingDate);
    tc.put("reason", reason);
    tc.put("remarks", remarks);
    tc.put("issuedAt", Instant.now().toString());
    data.put("tc", tc);
    Map<String, Object> documentBind = new LinkedHashMap<>();
    documentBind.put("type", StudentDocumentService.TYPE_TRANSFER);
    documentBind.put("templateKey", templateKey);
    documentBind.put("referenceNo", prep.referenceNo());
    data.put("document", documentBind);
    Map<String, Object> context = new LinkedHashMap<>();
    context.put("organizationId", scope.organizationId());
    context.put("branchId", stringOr(scope.branchId(), ""));
    context.put(
        "academicSessionId",
        stringOr(student.getAcademicSessionId(), stringOr(scope.academicSessionId(), "")));
    context.put("verifyUrl", prep.verifyUrl());
    context.put("verificationToken", prep.verificationToken());
    context.put("issuedAt", Instant.now().toString());
    data.put("context", context);

    try {
      Map<String, Object> rendered = engines.renderReport(scope, templateKey, data);
      if (rendered == null || rendered.isEmpty()) {
        return failedDoc(templateKey, "Report render returned empty");
      }
      Object content = rendered.get("contentBase64");
      if (content == null || String.valueOf(content).isBlank()) {
        content = rendered.get("pdfBase64");
      }
      if (content == null || String.valueOf(content).isBlank()) {
        return failedDoc(templateKey, "Report render returned no PDF");
      }
      Map<String, Object> doc = new LinkedHashMap<>();
      doc.put("type", "TRANSFER_CERTIFICATE");
      doc.put("templateKey", templateKey);
      doc.put("status", "READY");
      doc.put("fileName", rendered.getOrDefault("fileName", templateKey + ".pdf"));
      doc.put("contentBase64", content);
      doc.put("byteLength", rendered.get("byteLength"));
      doc.put("referenceNo", prep.referenceNo());
      doc.put("verifyUrl", prep.verifyUrl());
      doc.put("renderedAt", Instant.now().toString());
      return doc;
    } catch (Exception ex) {
      return failedDoc(templateKey, ex.getMessage());
    }
  }

  private static Map<String, Object> failedDoc(String templateKey, String error) {
    Map<String, Object> failed = new LinkedHashMap<>();
    failed.put("type", "TRANSFER_CERTIFICATE");
    failed.put("templateKey", templateKey);
    failed.put("status", "FAILED");
    failed.put("error", error != null ? error : "render failed");
    failed.put("renderedAt", Instant.now().toString());
    return failed;
  }

  @Transactional
  public void ensureDefaults(TenantScope scope) {
    if (!definitionRepo.existsByOrganizationIdAndDefinitionType(
        scope.organizationId(), LifecycleCatalog.TYPE_PROMOTION_MAP)) {
      for (Map<String, Object> m : LifecycleCatalog.defaultPromotionMaps()) {
        saveSeed(scope, LifecycleCatalog.TYPE_PROMOTION_MAP, m);
      }
    }
    if (!definitionRepo.existsByOrganizationIdAndDefinitionType(
        scope.organizationId(), LifecycleCatalog.TYPE_STATUS_POLICY)) {
      for (Map<String, Object> m : LifecycleCatalog.defaultStatusPolicies()) {
        saveSeed(scope, LifecycleCatalog.TYPE_STATUS_POLICY, m);
      }
    }
    if (!definitionRepo.existsByOrganizationIdAndDefinitionType(
        scope.organizationId(), LifecycleCatalog.TYPE_TC_POLICY)) {
      for (Map<String, Object> m : LifecycleCatalog.defaultTcPolicies()) {
        saveSeed(scope, LifecycleCatalog.TYPE_TC_POLICY, m);
      }
    }
    if (!definitionRepo.existsByOrganizationIdAndDefinitionType(
        scope.organizationId(), LifecycleCatalog.TYPE_ACADEMIC_SESSION)) {
      for (Map<String, Object> m : LifecycleCatalog.defaultSessions()) {
        saveSeed(scope, LifecycleCatalog.TYPE_ACADEMIC_SESSION, m);
      }
    }
  }

  private void saveSeed(TenantScope scope, String type, Map<String, Object> payload) {
    String key = stringOr(payload.get("definitionKey"), "default");
    LifecycleDefinitionEntity entity = new LifecycleDefinitionEntity();
    entity.setId(UUID.randomUUID().toString());
    entity.setOrganizationId(scope.organizationId());
    entity.setBranchId(scope.branchId());
    entity.setAcademicSessionId(scope.academicSessionId());
    entity.setDefinitionType(type);
    entity.setDefinitionKey(key);
    entity.setStatus("ACTIVE");
    entity.setVersion(1);
    entity.setPayload(new LinkedHashMap<>(payload));
    entity.setCreatedAt(Instant.now());
    entity.setUpdatedAt(Instant.now());
    definitionRepo.save(entity);
  }

  private LifecycleEventEntity newEvent(
      TenantScope scope,
      StudentRecordEntity student,
      String eventType,
      String status,
      String idempotencyKey,
      Map<String, Object> payload) {
    UUID id = UUID.randomUUID();
    LifecycleEventEntity event = new LifecycleEventEntity();
    event.setId(id);
    event.setOrganizationId(scope.organizationId());
    event.setBranchId(scope.branchId());
    event.setAcademicSessionId(student.getAcademicSessionId());
    event.setEventType(eventType);
    event.setStatus(status);
    event.setStudentId(student.getId());
    event.setReferenceNo(eventType.substring(0, Math.min(3, eventType.length())).toUpperCase()
        + "-"
        + id.toString().substring(0, 8).toUpperCase());
    event.setIdempotencyKey(idempotencyKey);
    event.setPayload(new LinkedHashMap<>(payload));
    event.setCreatedAt(Instant.now());
    event.setUpdatedAt(Instant.now());
    return event;
  }

  private void appendHistory(
      StudentRecordEntity student, String type, String message, Map<String, Object> extra) {
    List<Map<String, Object>> history = student.getHistory();
    if (history == null) {
      history = new ArrayList<>();
      student.setHistory(history);
    }
    Map<String, Object> event = new LinkedHashMap<>();
    event.put("type", type);
    event.put("at", Instant.now().toString());
    event.put("userId", TenantContext.require().userId());
    event.put("role", TenantContext.require().roleCode());
    event.put("message", message);
    if (extra != null) {
      event.putAll(extra);
    }
    history.add(event);
  }

  private List<StudentRecordEntity> studentsInScope(TenantScope scope) {
    if (scope.branchId() != null && !scope.branchId().isBlank()
        && scope.academicSessionId() != null && !scope.academicSessionId().isBlank()) {
      return studentRepo.findByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
          scope.organizationId(), scope.branchId(), scope.academicSessionId());
    }
    return studentRepo.findByOrganizationIdAndDeletedAtIsNullOrderByUpdatedAtDesc(scope.organizationId());
  }

  private void requireLifecycle(TenantScope scope) {
    if (!engines.isFeatureEnabled(scope, StudentRecordService.FEATURE_STUDENT_MASTER)) {
      throw new StudentException(
          "FEATURE_OFF", "FEATURE_STUDENT_MASTER is off for this subscription plan.");
    }
    if (!engines.isFeatureEnabled(scope, LifecycleCatalog.FEATURE_ACADEMIC_LIFECYCLE)) {
      throw new StudentException(
          "FEATURE_OFF", "FEATURE_ACADEMIC_LIFECYCLE is off for this subscription plan.");
    }
  }

  /** SPM-9 / D12 — promote / rollover mutations need MANAGE_STUDENTS (reads stay feature-gated). */
  private void requireLifecycleWrite(TenantScope scope) {
    requireLifecycle(scope);
    try {
      SchoolPermissions.requireManageStudents(scope);
    } catch (SecurityException ex) {
      throw new StudentException("FORBIDDEN", ex.getMessage());
    }
  }

  private Map<String, Object> lifecycleSettings(TenantScope scope) {
    return moduleSettingsMap(engines.getModuleSettings(scope, StudentRecordService.MODULE_STUDENT));
  }

  private Map<String, Object> statusPolicy(TenantScope scope, Map<String, Object> settings) {
    String key =
        stringOr(settings.get("defaultStatusPolicyKey"), "default_statuses");
    return requireDefinition(scope, LifecycleCatalog.TYPE_STATUS_POLICY, key);
  }

  private void assertNotTerminal(StudentRecordEntity student, Map<String, Object> statusPolicy) {
    Object raw = statusPolicy.get("terminalStatuses");
    if (!(raw instanceof List<?> list)) {
      return;
    }
    for (Object item : list) {
      if (String.valueOf(item).equalsIgnoreCase(student.getStatus())) {
        throw new StudentException(
            "VALIDATION",
            "Student is in terminal status " + student.getStatus() + " and cannot be changed");
      }
    }
  }

  private Map<String, Object> requireDefinition(TenantScope scope, String type, String key) {
    LifecycleDefinitionEntity entity =
        definitionRepo
            .findFirstByOrganizationIdAndDefinitionTypeAndDefinitionKeyAndStatusOrderByVersionDesc(
                scope.organizationId(), type, key, "ACTIVE")
            .orElseThrow(
                () ->
                    new StudentException(
                        "NOT_FOUND", "Lifecycle definition not found: " + type + "/" + key));
    return entity.getPayload() != null ? entity.getPayload() : Map.of();
  }

  private StudentRecordEntity requireStudent(UUID id, String orgId) {
    return studentRepo
        .findByIdAndOrganizationId(id, orgId)
        .orElseThrow(() -> new StudentException("NOT_FOUND", "Student not found"));
  }

  private Map<String, Object> toDefinitionDto(LifecycleDefinitionEntity e) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", e.getId());
    dto.put("definitionType", e.getDefinitionType());
    dto.put("definitionKey", e.getDefinitionKey());
    dto.put("status", e.getStatus());
    dto.put("version", e.getVersion());
    dto.put("payload", e.getPayload());
    dto.put("branchId", e.getBranchId());
    dto.put("academicSessionId", e.getAcademicSessionId());
    dto.put("createdAt", e.getCreatedAt() != null ? e.getCreatedAt().toString() : null);
    dto.put("updatedAt", e.getUpdatedAt() != null ? e.getUpdatedAt().toString() : null);
    if (e.getPayload() != null) {
      e.getPayload().forEach((k, v) -> {
        if (!dto.containsKey(k)) {
          dto.put(k, v);
        }
      });
    }
    return dto;
  }

  private Map<String, Object> toEventDto(LifecycleEventEntity e) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", e.getId().toString());
    dto.put("eventType", e.getEventType());
    dto.put("status", e.getStatus());
    dto.put("studentId", e.getStudentId().toString());
    dto.put("referenceNo", e.getReferenceNo());
    dto.put("academicSessionId", e.getAcademicSessionId());
    dto.put(
        "migrationRunId", e.getMigrationRunId() != null ? e.getMigrationRunId().toString() : null);
    Map<String, Object> payload = slimEventPayload(e.getPayload());
    dto.put("payload", payload);
    dto.put("hasDocument", Boolean.TRUE.equals(payload.get("hasDocument")));
    dto.put("createdAt", e.getCreatedAt() != null ? e.getCreatedAt().toString() : null);
    return dto;
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> slimEventPayload(Map<String, Object> payload) {
    if (payload == null) {
      return Map.of();
    }
    Map<String, Object> out = new LinkedHashMap<>(payload);
    Object docRaw = out.get("document");
    boolean hasDocument = false;
    if (docRaw instanceof Map<?, ?> doc) {
      Map<String, Object> slimDoc = new LinkedHashMap<>((Map<String, Object>) doc);
      hasDocument =
          slimDoc.get("contentBase64") != null
              && !String.valueOf(slimDoc.get("contentBase64")).isBlank()
              && "READY".equalsIgnoreCase(String.valueOf(slimDoc.get("status")));
      slimDoc.remove("contentBase64");
      out.put("document", slimDoc);
    }
    out.put("hasDocument", hasDocument);
    return out;
  }

  @Transactional(readOnly = true)
  public byte[] eventDocumentPdf(UUID eventId) {
    TenantScope scope = TenantContext.require();
    LifecycleEventEntity event =
        eventRepo
            .findByIdAndOrganizationId(eventId, scope.organizationId())
            .orElseThrow(() -> new StudentException("NOT_FOUND", "Lifecycle event not found"));
    Object docRaw = event.getPayload() != null ? event.getPayload().get("document") : null;
    if (!(docRaw instanceof Map<?, ?> doc) || doc.get("contentBase64") == null) {
      throw new StudentException("PDF_MISSING", "No PDF stored on this lifecycle event");
    }
    try {
      return java.util.Base64.getDecoder().decode(String.valueOf(doc.get("contentBase64")));
    } catch (IllegalArgumentException ex) {
      throw new StudentException("PDF_CORRUPT", "Stored lifecycle PDF is not valid base64");
    }
  }

  private Map<String, Object> slimStudent(StudentRecordEntity s, String classField) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", s.getId().toString());
    m.put("admissionNo", s.getAdmissionNo());
    m.put("status", s.getStatus());
    m.put("academicSessionId", s.getAcademicSessionId());
    m.put("fullName", s.getAnswers().get("fullName"));
    m.put("classApplied", s.getAnswers().get(classField));
    return m;
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> moduleSettingsMap(Map<String, Object> module) {
    if (module == null) {
      return Map.of();
    }
    Object settings = module.get("settings");
    if (settings instanceof Map<?, ?> m) {
      return new LinkedHashMap<>((Map<String, Object>) m);
    }
    return new LinkedHashMap<>(module);
  }

  @SuppressWarnings("unchecked")
  private static Map<String, String> stringMap(Object raw) {
    Map<String, String> out = new LinkedHashMap<>();
    if (raw instanceof Map<?, ?> m) {
      for (Map.Entry<?, ?> e : m.entrySet()) {
        if (e.getKey() != null && e.getValue() != null) {
          out.put(String.valueOf(e.getKey()), String.valueOf(e.getValue()));
        }
      }
    }
    return out;
  }

  private static List<UUID> parseStudentIds(Map<String, Object> body) {
    List<UUID> ids = new ArrayList<>();
    Object raw = body.get("studentIds");
    if (raw instanceof List<?> list) {
      for (Object item : list) {
        ids.add(parseUuid(item, "studentIds"));
      }
    } else if (body.get("studentId") != null) {
      ids.add(parseUuid(body.get("studentId"), "studentId"));
    }
    return ids;
  }

  private static UUID parseUuid(Object raw, String field) {
    if (raw == null) {
      throw new StudentException("VALIDATION", field + " is required");
    }
    try {
      return UUID.fromString(String.valueOf(raw));
    } catch (IllegalArgumentException ex) {
      throw new StudentException("VALIDATION", field + " must be a UUID");
    }
  }

  private static String stringOr(Object value, String fallback) {
    if (value == null) {
      return fallback;
    }
    String s = String.valueOf(value).trim();
    return s.isEmpty() || "null".equalsIgnoreCase(s) ? fallback : s;
  }
}
