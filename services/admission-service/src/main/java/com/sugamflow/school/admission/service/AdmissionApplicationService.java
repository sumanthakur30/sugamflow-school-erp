package com.sugamflow.school.admission.service;

import com.sugamflow.school.admission.config.AdmissionProperties;
import com.sugamflow.school.admission.integration.ConfigEngineClient;
import com.sugamflow.school.admission.integration.NotificationDeliveryClient;
import com.sugamflow.school.admission.integration.PublicCaptchaVerifier;
import com.sugamflow.school.admission.integration.StudentEnrollmentClient;
import com.sugamflow.school.admission.persistence.entity.AdmissionApplicationEntity;
import com.sugamflow.school.admission.persistence.repo.AdmissionApplicationRepository;
import com.sugamflow.school.admission.web.AdmissionException;
import com.sugamflow.school.common.api.PageQuery;
import com.sugamflow.school.common.api.PageResult;
import com.sugamflow.school.common.form.FormAnswerValidator;
import com.sugamflow.school.common.security.PersonaRoles;
import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdmissionApplicationService {

  public static final String FEATURE_ADMISSION = "FEATURE_ADMISSION";
  public static final String FEATURE_WEBSITE_ADMISSION = "FEATURE_WEBSITE_ADMISSION";
  public static final String MODULE_ADMISSION = "admission";
  public static final String ACTION_BLOCK = "BLOCK_ADMISSION";
  public static final String ACTION_NOTIFY = "NOTIFY_ADMISSION";
  public static final String DOC_OFFER_LETTER = "OFFER_LETTER";
  public static final String DOC_ENROLLMENT = "ENROLLMENT";

  private final AdmissionApplicationRepository repository;
  private final ConfigEngineClient engines;
  private final NotificationDeliveryClient notificationDelivery;
  private final StudentEnrollmentClient studentEnrollment;
  private final AdmissionProperties properties;
  private final PublicCaptchaVerifier captchaVerifier;

  public AdmissionApplicationService(
      AdmissionApplicationRepository repository,
      ConfigEngineClient engines,
      NotificationDeliveryClient notificationDelivery,
      StudentEnrollmentClient studentEnrollment,
      AdmissionProperties properties,
      PublicCaptchaVerifier captchaVerifier) {
    this.repository = repository;
    this.engines = engines;
    this.notificationDelivery = notificationDelivery;
    this.studentEnrollment = studentEnrollment;
    this.properties = properties;
    this.captchaVerifier = captchaVerifier;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> bootstrap() {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);

    Map<String, Object> module = engines.getModuleSettings(scope, MODULE_ADMISSION);
    String formKey = resolveFormKey(module);
    String workflowKey = resolveWorkflowKey(module);

    Map<String, Object> form = engines.getForm(scope, formKey);
    Map<String, Object> workflow = engines.getWorkflow(scope, workflowKey);
    if (form == null) {
      throw new AdmissionException("FORM_MISSING", "Form definition not found: " + formKey);
    }
    if (workflow == null) {
      throw new AdmissionException("WORKFLOW_MISSING", "Workflow definition not found: " + workflowKey);
    }

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("featureEnabled", true);
    out.put("module", module);
    out.put("formKey", formKey);
    out.put("formVersion", FormAnswerValidator.resolveFormVersion(null, form));
    out.put("workflowKey", workflowKey);
    out.put("form", form);
    out.put("workflow", workflow);
    return out;
  }

  /** Lightweight counts for the role dashboard aggregator. */
  @Transactional(readOnly = true)
  public Map<String, Object> summary() {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    String branch = blankToEmpty(scope.branchId());
    String session = blankToEmpty(scope.academicSessionId());
    Map<String, Long> counts = new LinkedHashMap<>();
    long total = 0;
    long inProgress = 0;
    for (Object[] row :
        repository.countByStatus(
            scope.organizationId(),
            branch,
            branch.isBlank(),
            session,
            session.isBlank())) {
      String key = String.valueOf(row[0] == null ? "UNKNOWN" : row[0]).toUpperCase();
      long count = ((Number) row[1]).longValue();
      counts.put(key, count);
      total += count;
      if ("IN_PROGRESS".equals(key) || "UNDER_REVIEW".equals(key)) {
        inProgress += count;
      }
    }
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("total", total);
    body.put("inProgress", inProgress);
    body.put("totalElements", inProgress > 0 ? inProgress : total);
    body.put("counts", counts);
    body.put("items", List.of());
    return body;
  }

  @Transactional(readOnly = true)
  public PageResult<Map<String, Object>> list(
      Integer page, Integer size, String q, String status, String sortBy, String sortDir) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    PageQuery pq = PageQuery.of(page, size);
    // Native query already applies ORDER BY; keep Pageable unsorted to avoid double-sort conflict.
    Pageable pageable = PageRequest.of(pq.page(), pq.size());

    String branch = blankToEmpty(scope.branchId());
    String session = blankToEmpty(scope.academicSessionId());
    String statusFilter = blankToEmpty(status);
    String query = blankToEmpty(q);
    String sortKey = normalizeSortKey(sortBy);
    boolean sortAsc = "ASC".equalsIgnoreCase(blankToEmpty(sortDir));

    Page<AdmissionApplicationEntity> result =
        repository.search(
            scope.organizationId(),
            branch,
            branch.isBlank(),
            session,
            session.isBlank(),
            statusFilter,
            statusFilter.isBlank(),
            query,
            query.isBlank(),
            sortKey,
            sortAsc,
            pageable);
    return PageResult.of(
        result.map(this::toDto).getContent(), pq.page(), pq.size(), result.getTotalElements());
  }

  /** Admission register export (PDF/Excel/CSV) — columns from published form listColumns (AM-5 / D5). */
  @Transactional(readOnly = true)
  public Map<String, Object> registerExport(String status, String q, String format) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    SchoolPermissions.requireManageAdmissions(scope);
    Map<String, Object> module = engines.getModuleSettings(scope, MODULE_ADMISSION);
    String formKey = resolveFormKey(module);
    Map<String, Object> form = engines.getForm(scope, formKey);
    PageResult<Map<String, Object>> page = list(0, 500, q, status, "updatedAt", "DESC");
    // D7: export columns follow form listColumns (not UI hide). Sensitive meta needs
    // EXPORT_SENSITIVE_DATA or institution-settings admin — not merely MANAGE_ADMISSIONS.
    boolean includeSensitive =
        SchoolPermissions.canManageInstitutionSettings(scope)
            || scope.hasPermission(SchoolPermissions.EXPORT_SENSITIVE_DATA);
    List<Map<String, Object>> columns =
        AdmissionListingColumns.resolveRegisterColumns(form, includeSensitive);
    List<Map<String, Object>> rows = new ArrayList<>();
    for (Map<String, Object> app : page.items()) {
      Map<String, Object> row = new LinkedHashMap<>();
      for (Map<String, Object> col : columns) {
        String key = str(col.get("key"));
        row.put(key, AdmissionListingColumns.cellValue(app, key));
      }
      rows.add(row);
    }
    Map<String, Object> data = new LinkedHashMap<>();
    data.put("title", "Admission Register");
    data.put(
        "subtitle",
        "Org "
            + scope.organizationId()
            + (status != null && !status.isBlank() ? " · Status " + status : "")
            + " · "
            + rows.size()
            + " rows");
    data.put("columns", columns);
    data.put("rows", rows);
    Map<String, Object> rendered =
        engines.renderReport(scope, "admission_register", data, format == null ? "PDF" : format);
    if (rendered == null || rendered.get("contentBase64") == null) {
      throw new AdmissionException("RENDER_FAILED", "Admission register render returned no content");
    }
    return rendered;
  }

  private static String str(Object v) {
    return v == null ? "" : String.valueOf(v).trim();
  }

  private static String firstNonBlank(String a, String b) {
    if (a != null && !a.isBlank()) return a;
    return b == null ? "" : b;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> get(UUID id) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    return toDto(requireApp(id, scope.organizationId()));
  }

  /**
   * Update applicant answers on a non-terminal application (Open = view, Edit = this path).
   * Does not advance workflow — only corrects form data.
   */
  @Transactional
  public Map<String, Object> update(UUID id, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    SchoolPermissions.requireManageAdmissions(scope);
    requireModuleEnabled(scope);

    AdmissionApplicationEntity entity = requireApp(id, scope.organizationId());
    // Allow correcting applicant details even after approval/rejection.
    // Workflow status and enrollment are not changed by this path.

    String formKey = stringOr(body.get("formKey"), entity.getFormKey());
    @SuppressWarnings("unchecked")
    Map<String, Object> answers =
        body.get("answers") instanceof Map<?, ?> m
            ? new LinkedHashMap<>((Map<String, Object>) m)
            : new LinkedHashMap<>();

    Map<String, Object> form = engines.getForm(scope, formKey);
    if (form == null) {
      throw new AdmissionException("FORM_MISSING", "Form definition not found: " + formKey);
    }
    applyDocumentsAndSync(entity, form, answers, body);
    validateAnswers(form, answers);

    entity.setFormKey(formKey);
    Integer formVersion = FormAnswerValidator.resolveFormVersion(body, form);
    if (formVersion != null) {
      entity.setFormVersion(formVersion);
    }
    entity.setAnswers(answers);
    entity.setUpdatedAt(Instant.now());

    List<Map<String, Object>> history =
        entity.getHistory() != null ? new ArrayList<>(entity.getHistory()) : new ArrayList<>();
    history.add(
        event(
            "UPDATED",
            scope.userId(),
            scope.roleCode(),
            isTerminal(entity.getStatus())
                ? "Application details updated after " + entity.getStatus()
                : "Application details updated",
            entity.getCurrentStepSequence(),
            entity.getCurrentStepName()));
    entity.setHistory(history);

    return toDto(repository.save(entity));
  }

  @Transactional
  public Map<String, Object> submit(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    SchoolPermissions.requireManageAdmissions(scope);
    requireModuleEnabled(scope);

    Map<String, Object> module = engines.getModuleSettings(scope, MODULE_ADMISSION);
    String formKey =
        stringOr(body.get("formKey"), resolveFormKey(module));
    String workflowKey =
        stringOr(body.get("workflowKey"), resolveWorkflowKey(module));

    @SuppressWarnings("unchecked")
    Map<String, Object> answers =
        body.get("answers") instanceof Map<?, ?> m
            ? new LinkedHashMap<>((Map<String, Object>) m)
            : new LinkedHashMap<>();

    Map<String, Object> form = engines.getForm(scope, formKey);
    if (form == null) {
      throw new AdmissionException("FORM_MISSING", "Form definition not found: " + formKey);
    }
    AdmissionApplicationEntity entity = new AdmissionApplicationEntity();
    entity.setId(UUID.randomUUID());
    entity.setDocuments(new ArrayList<>());
    applyDocumentsAndSync(entity, form, answers, body);
    validateAnswers(form, answers);
    refuseOpenDuplicate(scope, stringOr(answers.get("mobile"), ""));

    Map<String, Object> workflow = engines.getWorkflow(scope, workflowKey);
    if (workflow == null) {
      throw new AdmissionException("WORKFLOW_MISSING", "Workflow definition not found: " + workflowKey);
    }

    Map<String, Object> ruleContext = new LinkedHashMap<>();
    ruleContext.put("application", answers);
    ruleContext.put("admission", Map.of("formKey", formKey, "workflowKey", workflowKey));
    List<String> matched = engines.evaluateRules(scope, ruleContext);
    if (matched.contains(ACTION_BLOCK)) {
      throw new AdmissionException(
          ACTION_BLOCK, "Admission blocked by rule engine (BLOCK_ADMISSION).");
    }

    WorkflowStep first = firstStep(workflow);

    entity.setOrganizationId(scope.organizationId());
    entity.setBranchId(scope.branchId());
    entity.setAcademicSessionId(scope.academicSessionId());
    entity.setFormKey(formKey);
    entity.setFormVersion(FormAnswerValidator.resolveFormVersion(body, form));
    entity.setWorkflowKey(workflowKey);
    entity.setStatus("IN_PROGRESS");
    entity.setCurrentStepSequence(first.sequence());
    entity.setCurrentStepName(first.name());
    entity.setAssigneeRole(first.assignRole());
    entity.setAnswers(answers);
    entity.setMatchedActions(matched);
    entity.setCreatedBy(scope.userId());
    entity.setCreatedAt(Instant.now());
    entity.setUpdatedAt(Instant.now());

    List<Map<String, Object>> history = new ArrayList<>();
    history.add(
        event(
            "SUBMITTED",
            scope.userId(),
            scope.roleCode(),
            "Application submitted",
            first.sequence(),
            first.name()));
    entity.setHistory(history);

    List<Map<String, Object>> intents = new ArrayList<>();
    intents.add(recordNotification(scope, entity, "ADMISSION_SUBMITTED"));
    if (matched.contains(ACTION_NOTIFY)) {
      intents.add(recordNotification(scope, entity, "ADMISSION_RULE_NOTIFY"));
    }
    entity.setNotificationIntents(intents);

    AdmissionApplicationEntity saved = repository.save(entity);
    startAdmissionRuntime(scope, saved);
    return toDto(saved);
  }

  /**
   * AM-6 — create an application from a lead desk convert. Copies answers, fills missing mandatory
   * placeholders (staff completes later), starts the same workflow runtime as staff submit (D4).
   * Does not re-run strict EMAIL/PHONE validation on placeholders.
   */
  @Transactional
  public Map<String, Object> submitFromLead(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    SchoolPermissions.requireManageAdmissions(scope);
    requireModuleEnabled(scope);

    Map<String, Object> module = engines.getModuleSettings(scope, MODULE_ADMISSION);
    String formKey = stringOr(body.get("formKey"), resolveFormKey(module));
    String workflowKey = stringOr(body.get("workflowKey"), resolveWorkflowKey(module));
    String sourceLeadId = stringOr(body.get("sourceLeadId"), "");

    @SuppressWarnings("unchecked")
    Map<String, Object> answers =
        body.get("answers") instanceof Map<?, ?> m
            ? new LinkedHashMap<>((Map<String, Object>) m)
            : new LinkedHashMap<>();
    if (!sourceLeadId.isBlank()) {
      answers.put("sourceLeadId", sourceLeadId);
    }
    answers.putIfAbsent("source", "LEAD_CONVERT");

    Map<String, Object> form = engines.getForm(scope, formKey);
    if (form == null) {
      throw new AdmissionException("FORM_MISSING", "Form definition not found: " + formKey);
    }
    fillMissingMandatoryPlaceholders(form, answers);
    refuseOpenDuplicate(scope, stringOr(answers.get("mobile"), ""));

    Map<String, Object> workflow = engines.getWorkflow(scope, workflowKey);
    if (workflow == null) {
      throw new AdmissionException("WORKFLOW_MISSING", "Workflow definition not found: " + workflowKey);
    }

    Map<String, Object> ruleContext = new LinkedHashMap<>();
    ruleContext.put("application", answers);
    ruleContext.put(
        "admission",
        Map.of("formKey", formKey, "workflowKey", workflowKey, "source", "LEAD_CONVERT"));
    List<String> matched = engines.evaluateRules(scope, ruleContext);
    if (matched.contains(ACTION_BLOCK)) {
      throw new AdmissionException(
          ACTION_BLOCK, "Admission blocked by rule engine (BLOCK_ADMISSION).");
    }

    WorkflowStep first = firstStep(workflow);
    AdmissionApplicationEntity entity = new AdmissionApplicationEntity();
    entity.setId(UUID.randomUUID());
    entity.setOrganizationId(scope.organizationId());
    entity.setBranchId(scope.branchId());
    entity.setAcademicSessionId(scope.academicSessionId());
    entity.setFormKey(formKey);
    entity.setFormVersion(FormAnswerValidator.resolveFormVersion(body, form));
    entity.setWorkflowKey(workflowKey);
    entity.setStatus("IN_PROGRESS");
    entity.setCurrentStepSequence(first.sequence());
    entity.setCurrentStepName(first.name());
    entity.setAssigneeRole(first.assignRole());
    entity.setAnswers(answers);
    entity.setMatchedActions(matched);
    entity.setCreatedBy(scope.userId());
    entity.setCreatedAt(Instant.now());
    entity.setUpdatedAt(Instant.now());

    String historyMsg =
        sourceLeadId.isBlank()
            ? "Application converted from lead"
            : "Application converted from lead " + sourceLeadId;
    List<Map<String, Object>> history = new ArrayList<>();
    history.add(
        event(
            "LEAD_CONVERTED",
            scope.userId(),
            scope.roleCode(),
            historyMsg,
            first.sequence(),
            first.name()));
    entity.setHistory(history);

    List<Map<String, Object>> intents = new ArrayList<>();
    intents.add(recordNotification(scope, entity, "ADMISSION_SUBMITTED"));
    if (matched.contains(ACTION_NOTIFY)) {
      intents.add(recordNotification(scope, entity, "ADMISSION_RULE_NOTIFY"));
    }
    entity.setNotificationIntents(intents);

    AdmissionApplicationEntity saved = repository.save(entity);
    startAdmissionRuntime(scope, saved);
    Map<String, Object> dto = toDto(saved);
    dto.put("convertedFromLead", true);
    if (!sourceLeadId.isBlank()) {
      dto.put("sourceLeadId", sourceLeadId);
    }
    return dto;
  }

  /** Suggested fields from an uploaded paper. This does not create an application or a student. */
  public Map<String, Object> suggestFields(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    SchoolPermissions.requireManageAdmissions(scope);
    String fileName = body == null ? null : stringOr(body.get("fileName"), "");
    String text = body == null ? null : stringOr(body.get("text"), "");
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("fields", AdmissionFieldSuggest.suggest(fileName, text));
    out.put("saved", false);
    return out;
  }

  /** Public field list for the school's configured admission form. No workflow or internal ids. */
  public Map<String, Object> publicFormSchema(String organizationId, String branchId) {
    if (organizationId == null || organizationId.isBlank()) {
      throw new AdmissionException("VALIDATION", "organizationId is required");
    }
    String branch = branchId == null || branchId.isBlank() ? "main" : branchId.trim();
    String session = engines.resolveCurrentAcademicSession(organizationId.trim(), branch);
    TenantScope scope =
        new TenantScope(
            organizationId.trim(),
            branch,
            session,
            "website-public",
            "PUBLIC");
    TenantContext.set(scope);
    try {
      Map<String, Object> module = engines.getModuleSettings(scope, MODULE_ADMISSION);
      String formKey = resolveFormKey(module);
      Map<String, Object> form = engines.getForm(scope, formKey);
      Map<String, Object> out = new LinkedHashMap<>();
      out.put("formKey", formKey);
      out.put("sections", sanitizeFormSections(form));
      return out;
    } finally {
      TenantContext.clear();
    }
  }

  /**
   * Public website admission inquiry. Tenant comes from organizationId (already resolved by website
   * host mapping); does not trust client for anything beyond the applicant fields.
   */
  @Transactional
  public Map<String, Object> submitFromWebsite(Map<String, Object> body) {
    captchaVerifier.verifyIfRequired(stringOr(body.get("captchaToken"), ""));
    String organizationId = stringOr(body.get("organizationId"), "").trim();
    if (organizationId.isBlank()) {
      throw new AdmissionException("VALIDATION", "organizationId is required");
    }
    String fullName = stringOr(body.get("fullName"), "").trim();
    String mobile = stringOr(body.get("mobile"), "").trim();
    String email = stringOr(body.get("email"), "").trim();
    String classApplied = stringOr(body.get("classApplied"), "").trim();
    String message = stringOr(firstNonBlank(body.get("message"), body.get("notes")), "").trim();
    String age = stringOr(body.get("age"), "").trim();

    if (fullName.isBlank()) {
      throw new AdmissionException("VALIDATION", "fullName is required");
    }
    if (mobile.isBlank()) {
      throw new AdmissionException("VALIDATION", "mobile is required");
    }
    if (classApplied.isBlank()) {
      throw new AdmissionException("VALIDATION", "classApplied is required");
    }

    String branch = stringOr(body.get("branchId"), "main");
    String requestedSession = stringOr(body.get("academicSessionId"), "").trim();
    String session =
        !requestedSession.isBlank()
            ? requestedSession
            : engines.resolveCurrentAcademicSession(organizationId, branch);
    TenantScope scope =
        new TenantScope(
            organizationId,
            branch,
            session,
            "website-public",
            "PUBLIC");
    TenantContext.set(scope);
    try {
      if (!engines.isFeatureEnabled(scope, FEATURE_WEBSITE_ADMISSION)
          && !engines.isFeatureEnabled(scope, FEATURE_ADMISSION)) {
        throw new AdmissionException(
            "FEATURE_DISABLED",
            "Online admission is not enabled for this school (FEATURE_WEBSITE_ADMISSION).");
      }
      requireModuleEnabled(scope);
      refuseOpenDuplicate(scope, mobile);

      Map<String, Object> answers = new LinkedHashMap<>();
      answers.put("fullName", fullName);
      answers.put("mobile", mobile);
      answers.put("email", email);
      answers.put("classApplied", classApplied);
      answers.put("notes", message);
      answers.put("message", message);
      answers.put("source", "WEBSITE");
      answers.put("documentsComplete", false);
      if (!age.isBlank()) {
        answers.put("age", age);
      } else {
        answers.put("age", "0");
      }
      mergePublicAnswers(body.get("answers"), answers);

      Map<String, Object> module = engines.getModuleSettings(scope, MODULE_ADMISSION);
      String formKey = resolveFormKey(module);
      String workflowKey = resolveWorkflowKey(module);

      Map<String, Object> form = engines.getForm(scope, formKey);
      Map<String, Object> workflow = engines.getWorkflow(scope, workflowKey);
      if (workflow == null) {
        throw new AdmissionException(
            "WORKFLOW_MISSING", "Workflow definition not found: " + workflowKey);
      }

      // Public apply: enforce our MVP fields; fill remaining mandatory form keys with placeholders
      // so staff can complete the dossier in ERP.
      if (form != null) {
        fillMissingMandatoryPlaceholders(form, answers);
      }

      Map<String, Object> ruleContext = new LinkedHashMap<>();
      ruleContext.put("application", answers);
      ruleContext.put("admission", Map.of("formKey", formKey, "workflowKey", workflowKey, "source", "WEBSITE"));
      List<String> matched = engines.evaluateRules(scope, ruleContext);
      if (matched.contains(ACTION_BLOCK)) {
        throw new AdmissionException(
            ACTION_BLOCK, "Admission blocked by rule engine (BLOCK_ADMISSION).");
      }

      WorkflowStep first = firstStep(workflow);
      AdmissionApplicationEntity entity = new AdmissionApplicationEntity();
      entity.setId(UUID.randomUUID());
      entity.setOrganizationId(organizationId);
      entity.setBranchId(scope.branchId());
      entity.setAcademicSessionId(scope.academicSessionId());
      entity.setFormKey(formKey);
      entity.setFormVersion(FormAnswerValidator.resolveFormVersion(body, form));
      entity.setWorkflowKey(workflowKey);
      entity.setStatus("IN_PROGRESS");
      entity.setCurrentStepSequence(first.sequence());
      entity.setCurrentStepName(first.name());
      entity.setAssigneeRole(first.assignRole());
      entity.setAnswers(answers);
      entity.setMatchedActions(matched);
      entity.setCreatedBy("website-public");
      entity.setCreatedAt(Instant.now());
      entity.setUpdatedAt(Instant.now());

      List<Map<String, Object>> history = new ArrayList<>();
      history.add(
          event(
              "WEBSITE_SUBMITTED",
              "website-public",
              "PUBLIC",
              "Application submitted from school website",
              first.sequence(),
              first.name()));
      entity.setHistory(history);

      List<Map<String, Object>> intents = new ArrayList<>();
      intents.add(recordNotification(scope, entity, "ADMISSION_SUBMITTED"));
      entity.setNotificationIntents(intents);

      AdmissionApplicationEntity saved = repository.save(entity);
      // AM-6 hardening: mirror public website applications into the approval inbox (D4).
      startAdmissionRuntime(scope, saved);
      Map<String, Object> dto = toDto(saved);
      dto.put("source", "WEBSITE");
      return dto;
    } finally {
      TenantContext.clear();
    }
  }

  @Transactional
  public Map<String, Object> act(UUID id, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    SchoolPermissions.requireManageAdmissions(scope);

    String action = String.valueOf(body.getOrDefault("action", "")).trim().toUpperCase();
    String comment = body.get("comment") != null ? String.valueOf(body.get("comment")) : null;

    AdmissionApplicationEntity entity = requireApp(id, scope.organizationId());
    if ("REJECTED".equals(entity.getStatus()) || "APPROVED".equals(entity.getStatus())) {
      throw new AdmissionException("TERMINAL", "Application is already " + entity.getStatus());
    }

    requireAssigneeRole(scope, entity);

    Map<String, Object> workflow = engines.getWorkflow(scope, entity.getWorkflowKey());
    if (workflow == null) {
      throw new AdmissionException(
          "WORKFLOW_MISSING", "Workflow definition not found: " + entity.getWorkflowKey());
    }

    Map<String, Object> result =
        switch (action) {
          case "REJECT" -> reject(entity, scope, comment);
          case "REQUEST_INFO" -> requestInfo(entity, scope, comment);
          case "RESUME" -> resume(entity, scope, comment);
          case "APPROVE" -> approve(entity, scope, workflow, comment);
          default -> throw new AdmissionException(
              "UNKNOWN_ACTION", "Supported actions: APPROVE, REJECT, REQUEST_INFO, RESUME");
        };
    String runtimeAction =
        switch (action) {
          case "REJECT" -> "REJECT";
          case "REQUEST_INFO" -> "RETURN";
          case "APPROVE" -> "APPROVE";
          default -> null;
        };
    if (runtimeAction != null) {
      engines.syncWorkflowRuntime(
          scope,
          entity.getWorkflowKey(),
          "ADMISSION_APPLICATION",
          entity.getId().toString(),
          runtimeAction,
          comment);
    } else if ("RESUME".equals(action)) {
      // AM-6 hardening: REQUEST_INFO may have closed the runtime instance (esp. step 1 RETURN).
      // Re-open so the unified Approval Inbox picks the application up again (fail-open).
      startAdmissionRuntime(scope, entity);
    }
    return result;
  }

  private void startAdmissionRuntime(TenantScope scope, AdmissionApplicationEntity saved) {
    Map<String, Object> context = new LinkedHashMap<>();
    context.put("formKey", saved.getFormKey());
    if (saved.getAnswers() != null && saved.getAnswers().get("sourceLeadId") != null) {
      context.put("sourceLeadId", saved.getAnswers().get("sourceLeadId"));
    }
    engines.startWorkflowRuntime(
        scope,
        saved.getWorkflowKey(),
        "ADMISSION_APPLICATION",
        saved.getId().toString(),
        "Admission · " + saved.getId(),
        null,
        context);
  }

  private Map<String, Object> reject(
      AdmissionApplicationEntity entity, TenantScope scope, String comment) {
    entity.setStatus("REJECTED");
    entity.setUpdatedAt(Instant.now());
    entity.getHistory()
        .add(
            event(
                "REJECTED",
                scope.userId(),
                scope.roleCode(),
                comment != null ? comment : "Rejected",
                entity.getCurrentStepSequence(),
                entity.getCurrentStepName()));
    entity.getNotificationIntents().add(recordNotification(scope, entity, "ADMISSION_REJECTED"));
    return toDto(repository.save(entity));
  }

  private Map<String, Object> requestInfo(
      AdmissionApplicationEntity entity, TenantScope scope, String comment) {
    entity.setStatus("INFO_REQUESTED");
    entity.setUpdatedAt(Instant.now());
    entity.getHistory()
        .add(
            event(
                "REQUEST_INFO",
                scope.userId(),
                scope.roleCode(),
                comment != null ? comment : "More information requested",
                entity.getCurrentStepSequence(),
                entity.getCurrentStepName()));
    entity.getNotificationIntents().add(recordNotification(scope, entity, "ADMISSION_INFO_REQUESTED"));
    return toDto(repository.save(entity));
  }

  private Map<String, Object> resume(
      AdmissionApplicationEntity entity, TenantScope scope, String comment) {
    if (!"INFO_REQUESTED".equalsIgnoreCase(entity.getStatus())) {
      throw new AdmissionException(
          "INVALID_STATE", "RESUME is only allowed when more information was requested.");
    }
    entity.setStatus("IN_PROGRESS");
    entity.setUpdatedAt(Instant.now());
    entity
        .getHistory()
        .add(
            event(
                "INFO_RECEIVED",
                scope.userId(),
                scope.roleCode(),
                comment != null ? comment : "Information received — workflow resumed",
                entity.getCurrentStepSequence(),
                entity.getCurrentStepName()));
    return toDto(repository.save(entity));
  }

  private Map<String, Object> approve(
      AdmissionApplicationEntity entity,
      TenantScope scope,
      Map<String, Object> workflow,
      String comment) {
    // AM-7 — missing required checklist docs block approve.
    Map<String, Object> form = engines.getForm(scope, entity.getFormKey());
    requireChecklistComplete(form, entity);

    List<WorkflowStep> steps = steps(workflow);
    WorkflowStep current =
        steps.stream()
            .filter(s -> s.sequence() == entity.getCurrentStepSequence())
            .findFirst()
            .orElseThrow(
                () ->
                    new AdmissionException(
                        "STEP_MISSING",
                        "Current workflow step not found: " + entity.getCurrentStepSequence()));

    entity.getHistory()
        .add(
            event(
                "STEP_APPROVED",
                scope.userId(),
                scope.roleCode(),
                comment != null ? comment : "Approved step " + current.name(),
                current.sequence(),
                current.name()));

    WorkflowStep next =
        steps.stream()
            .filter(s -> s.sequence() > current.sequence())
            .min(Comparator.comparingInt(WorkflowStep::sequence))
            .orElse(null);

    if (next == null || "SYSTEM".equalsIgnoreCase(next.assignRole()) || "Completed".equalsIgnoreCase(next.name())) {
      entity.setStatus("APPROVED");
      if (next != null) {
        entity.setCurrentStepSequence(next.sequence());
        entity.setCurrentStepName(next.name());
        entity.setAssigneeRole(next.assignRole());
      }
      entity.getHistory()
          .add(
              event(
                  "APPROVED",
                  scope.userId(),
                  scope.roleCode(),
                  "Admission approved",
                  entity.getCurrentStepSequence(),
                  entity.getCurrentStepName()));
      onFinalApprove(entity, scope);
    } else {
      entity.setStatus("IN_PROGRESS");
      entity.setCurrentStepSequence(next.sequence());
      entity.setCurrentStepName(next.name());
      entity.setAssigneeRole(next.assignRole());
      entity.getNotificationIntents()
          .add(recordNotification(scope, entity, "ADMISSION_STEP_ADVANCED"));
    }

    entity.setUpdatedAt(Instant.now());
    return toDto(repository.save(entity));
  }

  @Transactional(readOnly = true)
  public byte[] getOfferLetterPdf(UUID id) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    AdmissionApplicationEntity entity = requireApp(id, scope.organizationId());
    Map<String, Object> doc = findOfferLetter(entity);
    if (doc == null || doc.get("contentBase64") == null) {
      throw new AdmissionException("OFFER_LETTER_MISSING", "Offer letter not generated for this application");
    }
    try {
      return Base64.getDecoder().decode(String.valueOf(doc.get("contentBase64")));
    } catch (IllegalArgumentException ex) {
      throw new AdmissionException("OFFER_LETTER_CORRUPT", "Stored offer letter is not valid base64");
    }
  }

  /**
   * AM-7 — download a checklist document stored as JSONB/base64 (same pattern as offer letters).
   */
  @Transactional(readOnly = true)
  public Map<String, Object> getChecklistDocument(UUID id, String fieldKey) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    AdmissionApplicationEntity entity = requireApp(id, scope.organizationId());
    Map<String, Object> doc = AdmissionDocuments.findChecklist(entity.getDocuments(), fieldKey);
    if (doc == null || doc.get("contentBase64") == null) {
      throw new AdmissionException(
          "DOCUMENT_MISSING", "Checklist document not found for field: " + fieldKey);
    }
    byte[] bytes;
    try {
      bytes = Base64.getDecoder().decode(String.valueOf(doc.get("contentBase64")));
    } catch (IllegalArgumentException ex) {
      throw new AdmissionException("DOCUMENT_CORRUPT", "Stored document is not valid base64");
    }
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("bytes", bytes);
    out.put("fileName", doc.getOrDefault("fileName", fieldKey));
    out.put(
        "mediaType",
        doc.getOrDefault("mediaType", "application/octet-stream"));
    return out;
  }

  /**
   * AM-8 — render the printable admission form via report-builder {@code admission_form} (OpenPDF).
   * Honors form {@code showOnPrint} and {@code printing.admissionFormShow*} via PrintingContextEnricher.
   */
  @Transactional(readOnly = true)
  public byte[] getAdmissionFormPdf(UUID id) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    AdmissionApplicationEntity entity = requireApp(id, scope.organizationId());

    Map<String, Object> module = engines.getModuleSettings(scope, MODULE_ADMISSION);
    Map<String, Object> settings = moduleSettingsMap(module);
    String formKey = stringOr(entity.getFormKey(), resolveFormKey(module));
    Map<String, Object> form = engines.getForm(scope, formKey);
    if (form == null) {
      throw new AdmissionException("FORM_MISSING", "Form definition not found: " + formKey);
    }

    String templateKey =
        stringOr(
            settings.get("admissionFormTemplateKey"),
            properties.getDefaults().getAdmissionFormTemplateKey());
    if (templateKey == null || templateKey.isBlank()) {
      templateKey = "admission_form";
    }

    Map<String, Object> answers =
        entity.getAnswers() == null ? Map.of() : new LinkedHashMap<>(entity.getAnswers());
    Map<String, Object> data = new LinkedHashMap<>();
    data.put("application", answers);
    data.put("printFields", AdmissionPrintFields.rows(form, answers));
    Map<String, Object> context = new LinkedHashMap<>();
    context.put("organizationId", scope.organizationId());
    context.put("branchId", scope.branchId());
    context.put("academicSessionId", scope.academicSessionId());
    context.put("applicationId", entity.getId().toString());
    context.put("status", entity.getStatus());
    context.put("formKey", formKey);
    context.put("printedAt", Instant.now().toString());
    data.put("context", context);

    Map<String, Object> rendered = engines.renderReport(scope, templateKey, data);
    if (rendered == null || rendered.get("contentBase64") == null) {
      throw new AdmissionException("RENDER_FAILED", "Admission form render returned no PDF");
    }
    try {
      return Base64.getDecoder().decode(String.valueOf(rendered.get("contentBase64")));
    } catch (IllegalArgumentException ex) {
      throw new AdmissionException("ADMISSION_FORM_CORRUPT", "Rendered admission form is not valid base64");
    }
  }

  private void onFinalApprove(AdmissionApplicationEntity entity, TenantScope scope) {
    Map<String, Object> module = engines.getModuleSettings(scope, MODULE_ADMISSION);
    Map<String, Object> settings = moduleSettingsMap(module);
    String offerUrl = offerLetterUrl(entity.getId());
    Map<String, Object> offerDoc = renderOfferLetter(scope, entity, settings, offerUrl);
    if (offerDoc != null) {
      entity.getDocuments().removeIf(d -> DOC_OFFER_LETTER.equals(String.valueOf(d.get("type"))));
      entity.getDocuments().add(offerDoc);
    }
    boolean enroll =
        settings.get("enrollOnApprove") == null
            || Boolean.TRUE.equals(settings.get("enrollOnApprove"));
    if (enroll) {
      Map<String, Object> enrollment = enrollStudent(scope, entity, settings);
      entity.getDocuments().removeIf(d -> DOC_ENROLLMENT.equals(String.valueOf(d.get("type"))));
      entity.getDocuments().add(enrollment);
      entity
          .getHistory()
          .add(
              event(
                  "ENROLLED",
                  scope.userId(),
                  scope.roleCode(),
                  enrollmentMessage(enrollment),
                  entity.getCurrentStepSequence(),
                  entity.getCurrentStepName()));
    }
    boolean notify =
        settings.get("notifyOnApprove") == null
            || Boolean.TRUE.equals(settings.get("notifyOnApprove"));
    Map<String, Object> intent =
        notify
            ? deliverApproveNotifications(scope, entity, settings, offerUrl)
            : recordNotification(scope, entity, "ADMISSION_APPROVED");
    entity.getNotificationIntents().add(intent);
  }

  private Map<String, Object> enrollStudent(
      TenantScope scope, AdmissionApplicationEntity entity, Map<String, Object> settings) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("applicationId", entity.getId().toString());
    payload.put("answers", entity.getAnswers());
    payload.put(
        "formKey", stringOr(settings.get("studentFormKey"), "student_master"));
    if (settings.get("admissionFieldMap") instanceof Map<?, ?> map) {
      payload.put("fieldMap", map);
    }
    Map<String, Object> result = studentEnrollment.enrollFromAdmission(scope, payload);
    Map<String, Object> doc = new LinkedHashMap<>();
    doc.put("type", DOC_ENROLLMENT);
    doc.put("at", Instant.now().toString());
    if (result == null) {
      doc.put("status", "FAILED");
      doc.put("error", "Empty enrollment response");
      return doc;
    }
    if ("FAILED".equals(String.valueOf(result.get("status"))) && result.get("id") == null) {
      doc.put("status", "FAILED");
      doc.put("error", result.getOrDefault("error", "Enrollment failed"));
      return doc;
    }
    doc.put("status", "ENROLLED");
    doc.put("studentId", result.get("id"));
    doc.put("admissionNo", result.get("admissionNo"));
    doc.put("formKey", result.get("formKey"));
    return doc;
  }

  private static String enrollmentMessage(Map<String, Object> enrollment) {
    if ("ENROLLED".equals(String.valueOf(enrollment.get("status")))) {
      return "Student enrolled: "
          + enrollment.get("studentId")
          + (enrollment.get("admissionNo") != null
              ? " (" + enrollment.get("admissionNo") + ")"
              : "");
    }
    return "Student enrollment failed: " + enrollment.getOrDefault("error", "unknown");
  }

  private static Map<String, Object> findEnrollment(AdmissionApplicationEntity entity) {
    for (Map<String, Object> doc : entity.getDocuments()) {
      if (DOC_ENROLLMENT.equals(String.valueOf(doc.get("type")))
          && "ENROLLED".equals(String.valueOf(doc.get("status")))) {
        return doc;
      }
    }
    return null;
  }

  private Map<String, Object> renderOfferLetter(
      TenantScope scope,
      AdmissionApplicationEntity entity,
      Map<String, Object> settings,
      String offerUrl) {
    String templateKey =
        stringOr(
            settings.get("offerLetterTemplateKey"),
            properties.getDefaults().getOfferLetterTemplateKey());
    if (templateKey == null || templateKey.isBlank()) {
      return null;
    }
    Map<String, Object> data = new LinkedHashMap<>();
    data.put("application", entity.getAnswers());
    Map<String, Object> context = new LinkedHashMap<>();
    context.put("organizationId", scope.organizationId());
    context.put("branchId", scope.branchId());
    context.put("academicSessionId", scope.academicSessionId());
    context.put("applicationId", entity.getId().toString());
    context.put("offerLetterUrl", offerUrl);
    context.put("issuedAt", Instant.now().toString());
    data.put("context", context);

    Map<String, Object> rendered = engines.renderReport(scope, templateKey, data);
    if (rendered == null || rendered.get("contentBase64") == null) {
      Map<String, Object> failed = new LinkedHashMap<>();
      failed.put("type", DOC_OFFER_LETTER);
      failed.put("templateKey", templateKey);
      failed.put("status", "FAILED");
      failed.put("error", "Report render returned no PDF");
      failed.put("renderedAt", Instant.now().toString());
      return failed;
    }
    Map<String, Object> doc = new LinkedHashMap<>();
    doc.put("type", DOC_OFFER_LETTER);
    doc.put("templateKey", templateKey);
    doc.put("status", "READY");
    doc.put("fileName", rendered.getOrDefault("fileName", templateKey + ".pdf"));
    doc.put("contentType", rendered.getOrDefault("contentType", "application/pdf"));
    doc.put("contentBase64", rendered.get("contentBase64"));
    doc.put("byteLength", rendered.get("byteLength"));
    doc.put("renderedAt", Instant.now().toString());
    doc.put("downloadPath", "/api/admission/applications/" + entity.getId() + "/offer-letter");
    return doc;
  }

  @SuppressWarnings("unchecked")
  private Map<String, Object> deliverApproveNotifications(
      TenantScope scope,
      AdmissionApplicationEntity entity,
      Map<String, Object> settings,
      String offerUrl) {
    String intent = "ADMISSION_APPROVED";
    Map<String, Object> variables = new LinkedHashMap<>();
    variables.put("application", entity.getAnswers());
    Map<String, Object> context = new LinkedHashMap<>();
    context.put("organizationId", scope.organizationId());
    context.put("branchId", scope.branchId());
    context.put("academicSessionId", scope.academicSessionId());
    context.put("applicationId", entity.getId().toString());
    context.put("offerLetterUrl", offerUrl);
    variables.put("context", context);

    String templateId =
        stringOr(settings.get("approveNotificationTemplateId"), "admission_approved");
    Map<String, Object> resolved =
        engines.resolveNotification(scope, "ADMISSION", templateId, variables);
    if (resolved.isEmpty() || !Boolean.TRUE.equals(resolved.get("resolved"))) {
      resolved = engines.resolveNotification(scope, "ADMISSION", intent, variables);
    }

    List<String> channels = resolveApproveChannels(settings, resolved);
    String subject = String.valueOf(resolved.getOrDefault("subject", "Admission approved"));
    String body = String.valueOf(resolved.getOrDefault("body", "Admission approved. " + offerUrl));

    List<Map<String, Object>> deliveries = new ArrayList<>();
    for (String channel : channels) {
      deliveries.add(deliverChannel(scope, entity, channel, subject, body));
    }

    Map<String, Object> stored = new LinkedHashMap<>();
    stored.put("intent", intent);
    stored.put("at", Instant.now().toString());
    stored.put("preview", Map.of("subject", subject, "body", body, "channels", channels));
    stored.put("delivery", deliveries);
    return stored;
  }

  private Map<String, Object> deliverChannel(
      TenantScope scope,
      AdmissionApplicationEntity entity,
      String channel,
      String subject,
      String body) {
    Map<String, Object> row = new LinkedHashMap<>();
    row.put("channel", channel);
    row.put("at", Instant.now().toString());
    String upper = channel.toUpperCase();
    if ("IN_APP".equals(upper)) {
      row.put("status", "SENT");
      row.put("notificationId", "in-app-" + UUID.randomUUID());
      row.put("recipient", scope.userId());
      return row;
    }
    String recipient = recipientFor(entity.getAnswers(), upper);
    if (recipient == null || recipient.isBlank()) {
      row.put("status", "SKIPPED");
      row.put("error", "No recipient for channel " + upper);
      return row;
    }
    row.put("recipient", recipient);
    Map<String, Object> response =
        notificationDelivery.queue(scope.organizationId(), upper, recipient, subject, body);
    row.put("status", String.valueOf(response.getOrDefault("status", "UNKNOWN")));
    if (response.get("id") != null) {
      row.put("notificationId", response.get("id"));
    }
    if (response.get("error") != null) {
      row.put("error", response.get("error"));
    }
    return row;
  }

  private static String recipientFor(Map<String, Object> answers, String channel) {
    if (answers == null) {
      return null;
    }
    if ("EMAIL".equals(channel)) {
      Object email = answers.get("email");
      return email != null ? String.valueOf(email).trim() : null;
    }
    if ("SMS".equals(channel) || "WHATSAPP".equals(channel)) {
      Object mobile = answers.get("mobile");
      return mobile != null ? String.valueOf(mobile).trim() : null;
    }
    if ("PUSH".equals(channel)) {
      Object user = answers.get("userId");
      return user != null ? String.valueOf(user).trim() : null;
    }
    return null;
  }

  @SuppressWarnings("unchecked")
  private List<String> resolveApproveChannels(
      Map<String, Object> settings, Map<String, Object> resolved) {
    Object configured = settings.get("approveNotificationChannels");
    if (configured instanceof List<?> list && !list.isEmpty()) {
      return list.stream().map(String::valueOf).toList();
    }
    Object fromTemplate = resolved.get("channels");
    if (fromTemplate instanceof List<?> list && !list.isEmpty()) {
      return list.stream().map(String::valueOf).toList();
    }
    return List.of("EMAIL", "IN_APP");
  }

  private String offerLetterUrl(UUID applicationId) {
    String base = properties.getIntegrations().getPublicApiBaseUrl();
    if (base.endsWith("/")) {
      base = base.substring(0, base.length() - 1);
    }
    return base + "/api/admission/applications/" + applicationId + "/offer-letter";
  }

  private static Map<String, Object> findOfferLetter(AdmissionApplicationEntity entity) {
    for (Map<String, Object> doc : entity.getDocuments()) {
      if (DOC_OFFER_LETTER.equals(String.valueOf(doc.get("type")))
          && "READY".equals(String.valueOf(doc.get("status")))) {
        return doc;
      }
    }
    return null;
  }

  private void requireFeature(TenantScope scope) {
    if (!engines.isFeatureEnabled(scope, FEATURE_ADMISSION)) {
      throw new AdmissionException(
          "FEATURE_DISABLED", "FEATURE_ADMISSION is off for this subscription plan.");
    }
  }

  private void requireModuleEnabled(TenantScope scope) {
    Map<String, Object> module = engines.getModuleSettings(scope, MODULE_ADMISSION);
    Map<String, Object> settings = moduleSettingsMap(module);
    Object enabled = settings.get("enabled");
    if (enabled != null && Boolean.FALSE.equals(enabled)) {
      throw new AdmissionException(
          "MODULE_DISABLED", "Admission module is disabled in module settings.");
    }
  }

  private String resolveFormKey(Map<String, Object> module) {
    Map<String, Object> settings = moduleSettingsMap(module);
    Object configured = settings.get("formKey");
    if (configured != null && !String.valueOf(configured).isBlank()) {
      return String.valueOf(configured);
    }
    return properties.getDefaults().getFormKey();
  }

  private String resolveWorkflowKey(Map<String, Object> module) {
    Map<String, Object> settings = moduleSettingsMap(module);
    Object configured = settings.get("workflowKey");
    if (configured != null && !String.valueOf(configured).isBlank()) {
      return String.valueOf(configured);
    }
    return properties.getDefaults().getWorkflowKey();
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> moduleSettingsMap(Map<String, Object> module) {
    if (module == null) {
      return Map.of();
    }
    Object nested = module.get("settings");
    if (nested instanceof Map<?, ?> m) {
      return (Map<String, Object>) m;
    }
    return module;
  }

  private AdmissionApplicationEntity requireApp(UUID id, String org) {
    return repository
        .findByIdAndOrganizationId(id, org)
        .orElseThrow(() -> new AdmissionException("NOT_FOUND", "Application not found"));
  }

  @SuppressWarnings("unchecked")
  private static void mergePublicAnswers(Object raw, Map<String, Object> answers) {
    if (!(raw instanceof Map<?, ?> map)) {
      return;
    }
    for (Map.Entry<?, ?> entry : map.entrySet()) {
      if (entry.getKey() == null || entry.getValue() == null) {
        continue;
      }
      String key = String.valueOf(entry.getKey()).trim();
      if (key.isBlank()
          || "organizationId".equals(key)
          || "captchaToken".equals(key)
          || "branchId".equals(key)) {
        continue;
      }
      String text = String.valueOf(entry.getValue()).trim();
      if (!text.isBlank()) {
        answers.put(key, entry.getValue());
      }
    }
  }

  @SuppressWarnings("unchecked")
  private static List<Map<String, Object>> sanitizeFormSections(Map<String, Object> form) {
    if (form == null) {
      return List.of();
    }
    Object sectionsObj = form.get("sections");
    if (!(sectionsObj instanceof List<?> sections)) {
      return List.of();
    }
    List<Map<String, Object>> safe = new ArrayList<>();
    for (Object sectionObj : sections) {
      if (!(sectionObj instanceof Map<?, ?> section)) {
        continue;
      }
      Object fieldsObj = section.get("fields");
      if (!(fieldsObj instanceof List<?> fields)) {
        continue;
      }
      List<Map<String, Object>> safeFields = new ArrayList<>();
      for (Object fieldObj : fields) {
        if (!(fieldObj instanceof Map<?, ?> field)) {
          continue;
        }
        Object key = field.get("key");
        if (key == null || String.valueOf(key).isBlank()) {
          continue;
        }
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("key", String.valueOf(key));
        row.put("label", field.get("label") == null ? String.valueOf(key) : field.get("label"));
        row.put("type", field.get("type") == null ? "TEXTBOX" : field.get("type"));
        row.put("mandatory", Boolean.TRUE.equals(field.get("mandatory")));
        if (field.get("placeholder") != null) {
          row.put("placeholder", field.get("placeholder"));
        }
        if (field.get("options") instanceof List<?> options) {
          row.put("options", options);
        }
        safeFields.add(row);
      }
      if (!safeFields.isEmpty()) {
        Map<String, Object> sectionRow = new LinkedHashMap<>();
        sectionRow.put("title", section.get("title"));
        sectionRow.put("fields", safeFields);
        safe.add(sectionRow);
      }
    }
    return safe;
  }

  @SuppressWarnings("unchecked")
  private void fillMissingMandatoryPlaceholders(
      Map<String, Object> form, Map<String, Object> answers) {
    Object sectionsObj = form.get("sections");
    if (!(sectionsObj instanceof List<?> sections)) {
      return;
    }
    for (Object sectionObj : sections) {
      if (!(sectionObj instanceof Map<?, ?> section)) {
        continue;
      }
      Object fieldsObj = section.get("fields");
      if (!(fieldsObj instanceof List<?> fields)) {
        continue;
      }
      for (Object fieldObj : fields) {
        if (!(fieldObj instanceof Map<?, ?> field)) {
          continue;
        }
        if (!Boolean.TRUE.equals(field.get("mandatory"))) {
          continue;
        }
        String key = String.valueOf(field.get("key"));
        if (answers.containsKey(key) && answers.get(key) != null
            && !String.valueOf(answers.get(key)).isBlank()) {
          continue;
        }
        String type =
            String.valueOf(field.get("type") == null ? "TEXTBOX" : field.get("type"))
                .toUpperCase(Locale.ROOT);
        if ("CHECKBOX".equals(type)) {
          answers.put(key, false);
        } else {
          answers.put(key, "PENDING");
        }
      }
    }
  }

  private static Object firstNonBlank(Object primary, Object fallback) {
    if (primary != null && !String.valueOf(primary).isBlank()) {
      return primary;
    }
    return fallback;
  }

  /** AM-4: mandatory + EMAIL/PHONE/NUMBER/DATE (+ enabled / show-when). */
  private void validateAnswers(Map<String, Object> form, Map<String, Object> answers) {
    FormAnswerValidator.Result result = FormAnswerValidator.validate(form, answers);
    if (!result.ok()) {
      throw new AdmissionException("VALIDATION", result.firstMessage());
    }
  }

  private void requireAssigneeRole(TenantScope scope, AdmissionApplicationEntity entity) {
    if (canActOnStep(scope, entity)) {
      return;
    }
    throw new AdmissionException(
        "FORBIDDEN_ROLE",
        "Action requires role "
            + entity.getAssigneeRole()
            + " (current: "
            + scope.roleCode()
            + ")");
  }

  private static boolean canActOnStep(TenantScope scope, AdmissionApplicationEntity entity) {
    if (scope == null) {
      return false;
    }
    if (PersonaRoles.isElevated(scope.roleCode())) {
      return true;
    }
    String required = PersonaRoles.normalize(entity.getAssigneeRole());
    if (required.isBlank() || "SYSTEM".equals(required) || "ANY".equals(required)) {
      return true;
    }
    String current = PersonaRoles.normalize(scope.roleCode());
    if (current.equals(required)) {
      return true;
    }
    // Common aliases used in seeded workflows vs platform roles.
    return switch (required) {
      case "RECEPTION", "RECEPTIONIST" -> Set.of("RECEPTION", "RECEPTIONIST", "ADMIN").contains(current);
      case "ACCOUNTS", "ACCOUNTANT" -> Set.of("ACCOUNTS", "ACCOUNTANT", "FINANCE").contains(current);
      case "MANAGEMENT", "MANAGER" -> Set.of("MANAGEMENT", "MANAGER", "ADMIN").contains(current);
      default -> false;
    };
  }

  private static String normalizeSortKey(String sortBy) {
    String key = blankToEmpty(sortBy).toLowerCase(Locale.ROOT);
    return switch (key) {
      case "fullname", "applicant", "applicantname" -> "fullName";
      case "status" -> "status";
      case "updated", "updatedat", "createdat" -> "updatedAt";
      default -> "updatedAt";
    };
  }

  private static String blankToEmpty(String value) {
    return value == null ? "" : value.trim();
  }

  private static String statusLabel(String status) {
    return switch (PersonaRoles.normalize(status)) {
      case "IN_PROGRESS" -> "Under review";
      case "INFO_REQUESTED" -> "More information needed";
      case "APPROVED" -> "Approved";
      case "REJECTED" -> "Rejected";
      default -> status == null || status.isBlank() ? "Unknown" : status;
    };
  }

  private static boolean isTerminal(String status) {
    String s = PersonaRoles.normalize(status);
    return "APPROVED".equals(s) || "REJECTED".equals(s);
  }

  private List<WorkflowStep> steps(Map<String, Object> workflow) {
    Object stepsObj = workflow.get("steps");
    if (!(stepsObj instanceof List<?> list) || list.isEmpty()) {
      throw new AdmissionException("WORKFLOW_EMPTY", "Workflow has no steps configured");
    }
    List<WorkflowStep> steps = new ArrayList<>();
    for (Object item : list) {
      if (!(item instanceof Map<?, ?> raw)) {
        continue;
      }
      @SuppressWarnings("unchecked")
      Map<String, Object> m = (Map<String, Object>) raw;
      int seq = Integer.parseInt(String.valueOf(m.getOrDefault("sequence", 0)));
      String name = String.valueOf(m.getOrDefault("name", "Step " + seq));
      String role = String.valueOf(m.getOrDefault("assignRole", "ADMIN"));
      steps.add(new WorkflowStep(seq, name, role));
    }
    steps.sort(Comparator.comparingInt(WorkflowStep::sequence));
    return steps;
  }

  private WorkflowStep firstStep(Map<String, Object> workflow) {
    return steps(workflow).get(0);
  }

  private Map<String, Object> recordNotification(
      TenantScope scope, AdmissionApplicationEntity entity, String intent) {
    Map<String, Object> preview =
        engines.previewNotification(
            scope,
            "ADMISSION",
            List.of("IN_APP", "EMAIL"),
            intent + " applicationId=" + entity.getId());
    Map<String, Object> stored = new LinkedHashMap<>();
    stored.put("intent", intent);
    stored.put("at", Instant.now().toString());
    stored.put("preview", preview);
    return stored;
  }

  private Map<String, Object> event(
      String type, String userId, String role, String message, int stepSeq, String stepName) {
    Map<String, Object> e = new LinkedHashMap<>();
    e.put("type", type);
    e.put("at", Instant.now().toString());
    e.put("userId", userId);
    e.put("role", role);
    e.put("message", message);
    e.put("stepSequence", stepSeq);
    e.put("stepName", stepName);
    return e;
  }

  private Map<String, Object> toDto(AdmissionApplicationEntity e) {
    TenantScope scope = TenantContext.get().orElse(null);
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", e.getId().toString());
    dto.put("organizationId", e.getOrganizationId());
    dto.put("branchId", e.getBranchId());
    dto.put("academicSessionId", e.getAcademicSessionId());
    dto.put("formKey", e.getFormKey());
    dto.put("formVersion", e.getFormVersion());
    dto.put("workflowKey", e.getWorkflowKey());
    dto.put("status", e.getStatus());
    dto.put("statusLabel", statusLabel(e.getStatus()));
    dto.put("terminal", isTerminal(e.getStatus()));
    // Writes need MANAGE_ADMISSIONS (or admin); workflow actions also need assignee role.
    boolean canManage = SchoolPermissions.canManageAdmissions(scope);
    dto.put("editable", canManage);
    dto.put("currentStepSequence", e.getCurrentStepSequence());
    dto.put("currentStepName", e.getCurrentStepName());
    dto.put("assigneeRole", e.getAssigneeRole());
    boolean canAct = canManage && !isTerminal(e.getStatus()) && canActOnStep(scope, e);
    dto.put("canAct", canAct);
    List<String> allowed = new ArrayList<>();
    if (canAct) {
      if ("INFO_REQUESTED".equalsIgnoreCase(e.getStatus())) {
        allowed.add("RESUME");
        allowed.add("APPROVE");
        allowed.add("REJECT");
      } else {
        allowed.add("APPROVE");
        allowed.add("REQUEST_INFO");
        allowed.add("REJECT");
      }
    }
    dto.put("allowedActions", allowed);
    dto.put("answers", e.getAnswers());
    dto.put("history", e.getHistory());
    dto.put("matchedActions", e.getMatchedActions());
    dto.put("notificationIntents", e.getNotificationIntents());
    dto.put("documents", documentsForDto(e));
    dto.put("documentChecklist", AdmissionDocuments.checklistSummary(e.getDocuments()));
    dto.put("hasOfferLetter", findOfferLetter(e) != null);
    Map<String, Object> enrollment = findEnrollment(e);
    dto.put("hasEnrollment", enrollment != null);
    dto.put("enrolledStudentId", enrollment != null ? enrollment.get("studentId") : null);
    dto.put("enrolledAdmissionNo", enrollment != null ? enrollment.get("admissionNo") : null);
    dto.put("createdBy", e.getCreatedBy());
    dto.put("createdAt", e.getCreatedAt().toString());
    dto.put("updatedAt", e.getUpdatedAt().toString());
    return dto;
  }

  private static List<Map<String, Object>> documentsForDto(AdmissionApplicationEntity e) {
    List<Map<String, Object>> out = new ArrayList<>();
    for (Map<String, Object> doc : e.getDocuments()) {
      Map<String, Object> slim = new LinkedHashMap<>(doc);
      slim.remove("contentBase64");
      if (AdmissionDocuments.TYPE_CHECKLIST.equals(String.valueOf(doc.get("type")))) {
        String fieldKey = stringOr(doc.get("fieldKey"), "");
        if (!fieldKey.isBlank()) {
          slim.put(
              "downloadPath",
              "/api/admission/applications/" + e.getId() + "/documents/" + fieldKey);
        }
        slim.put(
            "hasContent",
            doc.get("contentBase64") != null
                && !String.valueOf(doc.get("contentBase64")).isBlank());
      }
      out.add(slim);
    }
    return out;
  }

  /** AM-7 — merge uploads, harvest IMAGE/ATTACHMENT answers, sync documentsComplete. */
  @SuppressWarnings("unchecked")
  private void applyDocumentsAndSync(
      AdmissionApplicationEntity entity,
      Map<String, Object> form,
      Map<String, Object> answers,
      Map<String, Object> body) {
    List<Map<String, Object>> incoming = List.of();
    if (body != null && body.get("documents") instanceof List<?> docs) {
      incoming = (List<Map<String, Object>>) docs;
    }
    List<Map<String, Object>> merged =
        AdmissionDocuments.merge(
            entity.getDocuments() == null ? List.of() : entity.getDocuments(), incoming);
    AdmissionDocuments.harvestFromAnswers(form, answers, merged);
    AdmissionDocuments.syncDocumentsComplete(form, answers, merged);
    // Stamp download paths once we know the application id.
    if (entity.getId() != null) {
      for (Map<String, Object> doc : merged) {
        if (doc == null) {
          continue;
        }
        if (!AdmissionDocuments.TYPE_CHECKLIST.equals(String.valueOf(doc.get("type")))) {
          continue;
        }
        String fieldKey = stringOr(doc.get("fieldKey"), "");
        if (!fieldKey.isBlank()) {
          doc.put(
              "downloadPath",
              "/api/admission/applications/" + entity.getId() + "/documents/" + fieldKey);
        }
      }
    }
    entity.setDocuments(merged);
  }

  private void requireChecklistComplete(
      Map<String, Object> form, AdmissionApplicationEntity entity) {
    if (form == null) {
      return;
    }
    List<String> missing =
        AdmissionDocuments.missingRequired(
            form, entity.getDocuments() == null ? List.of() : entity.getDocuments());
    if (missing.isEmpty()) {
      // Keep answer flag in sync when checklist is complete.
      if (entity.getAnswers() != null) {
        AdmissionDocuments.syncDocumentsComplete(form, entity.getAnswers(), entity.getDocuments());
      }
      return;
    }
    throw new AdmissionException(
        "DOCUMENTS_INCOMPLETE",
        "Required documents missing before approve: " + String.join(", ", missing));
  }

  private void refuseOpenDuplicate(TenantScope scope, String mobile) {
    if (mobile == null || mobile.isBlank() || scope == null) {
      return;
    }
    String branch = scope.branchId();
    String session = scope.academicSessionId();
    boolean branchBlank = branch == null || branch.isBlank();
    boolean sessionBlank = session == null || session.isBlank();
    List<AdmissionApplicationEntity> open =
        repository.findOpenByMobile(
            scope.organizationId(),
            branchBlank ? "" : branch,
            branchBlank,
            sessionBlank ? "" : session,
            sessionBlank,
            mobile.trim());
    if (open.isEmpty()) {
      return;
    }
    AdmissionApplicationEntity existing = open.get(0);
    String name = "applicant";
    if (existing.getAnswers() != null && existing.getAnswers().get("fullName") != null) {
      name = String.valueOf(existing.getAnswers().get("fullName"));
    }
    throw new AdmissionException(
        "DUPLICATE_MOBILE",
        "An open application already exists for "
            + mobile.trim()
            + ": "
            + name
            + " ("
            + existing.getId()
            + ", "
            + existing.getStatus()
            + ")");
  }

  private static String stringOr(Object value, String fallback) {
    if (value == null) {
      return fallback;
    }
    String s = String.valueOf(value).trim();
    return s.isEmpty() ? fallback : s;
  }

  private record WorkflowStep(int sequence, String name, String assignRole) {}
}
