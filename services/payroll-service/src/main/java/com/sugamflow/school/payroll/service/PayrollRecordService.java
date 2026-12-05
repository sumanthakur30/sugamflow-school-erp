package com.sugamflow.school.payroll.service;

import com.sugamflow.school.common.security.PersonaRoles;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.common.api.PageQuery;
import com.sugamflow.school.common.api.PageResult;
import com.sugamflow.school.payroll.config.PayrollProperties;
import com.sugamflow.school.payroll.integration.ConfigEngineClient;
import com.sugamflow.school.payroll.integration.NotificationDeliveryClient;
import com.sugamflow.school.payroll.integration.ApprovedLeaveClient;
import com.sugamflow.school.payroll.integration.StaffAttendanceClient;
import com.sugamflow.school.payroll.persistence.entity.PayrollRecordEntity;
import com.sugamflow.school.payroll.persistence.repo.PayrollRecordRepository;
import com.sugamflow.school.payroll.web.PayrollException;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Locale;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PayrollRecordService {

  public static final String FEATURE_PAYROLL = "FEATURE_PAYROLL";
  public static final String MODULE_PAYROLL = "payroll";
  public static final String ACTION_BLOCK = "BLOCK_PAYROLL";
  public static final String ACTION_NOTIFY = "NOTIFY_PAYROLL";

  public static final String RUN_REGULAR = "REGULAR";
  public static final String RUN_CORRECTION = "CORRECTION";
  public static final String RUN_ADJUSTMENT = "ADJUSTMENT";

  public static final String PAYOUT_UNPAID = "UNPAID";
  public static final String PAYOUT_PAID = "PAID";

  private final PayrollRecordRepository repository;
  private final ConfigEngineClient engines;
  private final NotificationDeliveryClient notificationDelivery;
  private final PayrollProperties properties;
  private final PayrollOpsService opsService;
  private final StaffAttendanceClient staffAttendance;
  private final ApprovedLeaveClient approvedLeave;

  public PayrollRecordService(
      PayrollRecordRepository repository,
      ConfigEngineClient engines,
      NotificationDeliveryClient notificationDelivery,
      PayrollProperties properties,
      PayrollOpsService opsService,
      StaffAttendanceClient staffAttendance,
      ApprovedLeaveClient approvedLeave) {
    this.repository = repository;
    this.engines = engines;
    this.notificationDelivery = notificationDelivery;
    this.properties = properties;
    this.opsService = opsService;
    this.staffAttendance = staffAttendance;
    this.approvedLeave = approvedLeave;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> bootstrap() {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    Map<String, Object> module = engines.getModuleSettings(scope, MODULE_PAYROLL);
    String formKey = resolveFormKey(module);
    String workflowKey = resolveWorkflowKey(module);
    Map<String, Object> form = engines.getForm(scope, formKey);
    Map<String, Object> workflow = engines.getWorkflow(scope, workflowKey);
    if (form == null) {
      throw new PayrollException("FORM_MISSING", "Form definition not found: " + formKey);
    }
    if (workflow == null) {
      throw new PayrollException("WORKFLOW_MISSING", "Workflow definition not found: " + workflowKey);
    }
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("featureEnabled", true);
    out.put("module", module);
    out.put("formKey", formKey);
    out.put("workflowKey", workflowKey);
    out.put("form", form);
    out.put("workflow", workflow);
    if (engines.isFeatureEnabled(scope, com.sugamflow.school.payroll.ops.PayrollOpsCatalog.FEATURE_OPS_DEPTH)) {
      try {
        out.put("ops", opsService.bootstrap());
      } catch (PayrollException ex) {
        out.put("ops", Map.of("featureEnabled", false, "error", ex.getMessage()));
      }
    }
    return out;
  }

  @Transactional(readOnly = true)
  public PageResult<Map<String, Object>> list(Integer page, Integer size) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    requirePayrollRead(scope);
    PageQuery q = PageQuery.of(page, size); Pageable pageable = PageRequest.of(q.page(), q.size());
    Page<PayrollRecordEntity> result;
    if (scope.branchId() != null && !scope.branchId().isBlank() && scope.academicSessionId() != null && !scope.academicSessionId().isBlank()) {
      result = repository.findByOrganizationIdAndBranchIdAndAcademicSessionIdOrderByUpdatedAtDesc(scope.organizationId(), scope.branchId(), scope.academicSessionId(), pageable);
    } else { result = repository.findByOrganizationIdOrderByUpdatedAtDesc(scope.organizationId(), pageable); }
    return PageResult.of(result.map(this::toDto).getContent(), q.page(), q.size(), result.getTotalElements());
  }

  @Transactional(readOnly = true)
  public Map<String, Object> get(UUID id) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    requirePayrollRead(scope);
    return toDto(requireRecord(id, scope.organizationId()));
  }

  /** Stamp the first issue time and return the amounts for the payslip PDF. */
  @Transactional
  public Map<String, Object> issuePayslip(UUID id) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    requirePayrollRead(scope);
    PayrollRecordEntity entity = requireRecord(id, scope.organizationId());
    String status = entity.getStatus() == null ? "" : entity.getStatus().trim().toUpperCase();
    if (!"APPROVED".equals(status)) {
      throw new PayrollException(
          "NOT_APPROVED", "Issue a payslip only after the payroll run is approved");
    }
    Map<String, Object> answers = new LinkedHashMap<>();
    if (entity.getAnswers() != null) {
      answers.putAll(entity.getAnswers());
    }
    if (stringOr(answers.get("payslipIssuedAt"), "").isBlank()) {
      answers.put("payslipIssuedAt", Instant.now().toString());
      answers.put("payslipIssuedBy", scope.userId());
      entity.setAnswers(answers);
      entity.setUpdatedAt(Instant.now());
      entity
          .getHistory()
          .add(
              event(
                  "PAYSLIP_ISSUED",
                  scope.userId(),
                  scope.roleCode(),
                  "Payslip issued",
                  entity.getCurrentStepSequence(),
                  entity.getCurrentStepName()));
      repository.save(entity);
    }
    return answers;
  }

  @Transactional
  public Map<String, Object> submit(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    requireModuleEnabled(scope);

    Map<String, Object> module = engines.getModuleSettings(scope, MODULE_PAYROLL);
    String formKey = stringOr(body.get("formKey"), resolveFormKey(module));
    String workflowKey = stringOr(body.get("workflowKey"), resolveWorkflowKey(module));
    String runType = normalizeRunType(body.get("runType"));
    UUID parentId = parseUuid(body.get("parentRecordId"));

    @SuppressWarnings("unchecked")
    Map<String, Object> answers =
        body.get("answers") instanceof Map<?, ?> m
            ? new LinkedHashMap<>((Map<String, Object>) m)
            : new LinkedHashMap<>();

    Map<String, Object> form = engines.getForm(scope, formKey);
    if (form == null) {
      throw new PayrollException("FORM_MISSING", "Form definition not found: " + formKey);
    }
    validateMandatory(form, answers);
    normalizePayAmounts(answers);
    stampUnpaidLeave(scope, answers);
    PayrollRecordEntity parent = resolveParentForSubmit(scope, runType, parentId, answers);
    rejectDuplicatePeriod(scope, answers, runType, parentId);

    Map<String, Object> workflow = engines.getWorkflow(scope, workflowKey);
    if (workflow == null) {
      throw new PayrollException("WORKFLOW_MISSING", "Workflow definition not found: " + workflowKey);
    }

    Map<String, Object> ruleContext = new LinkedHashMap<>();
    ruleContext.put("payroll", answers);
    List<String> matched = engines.evaluateRules(scope, ruleContext);
    if (matched.contains(ACTION_BLOCK)) {
      throw new PayrollException(
          ACTION_BLOCK, "Payroll run blocked by rule engine (BLOCK_PAYROLL).");
    }

    WorkflowStep first = firstStep(workflow);
    PayrollRecordEntity entity = new PayrollRecordEntity();
    entity.setId(UUID.randomUUID());
    entity.setOrganizationId(scope.organizationId());
    entity.setBranchId(scope.branchId());
    entity.setAcademicSessionId(scope.academicSessionId());
    entity.setFormKey(formKey);
    entity.setWorkflowKey(workflowKey);
    entity.setStatus("IN_PROGRESS");
    entity.setRunType(runType);
    entity.setParentRecordId(parent != null ? parent.getId() : null);
    entity.setPayoutStatus(PAYOUT_UNPAID);
    entity.setCurrentStepSequence(first.sequence());
    entity.setCurrentStepName(first.name());
    entity.setAssigneeRole(first.assignRole());
    entity.setAnswers(answers);
    entity.setMatchedActions(matched);
    entity.setCreatedBy(scope.userId());
    entity.setCreatedAt(Instant.now());
    entity.setUpdatedAt(Instant.now());

    List<Map<String, Object>> history = new ArrayList<>();
    String submitMsg =
        parent != null
            ? runType + " payroll submitted (parent " + parent.getId() + ")"
            : "Payroll record submitted";
    history.add(
        event(
            "SUBMITTED",
            scope.userId(),
            scope.roleCode(),
            submitMsg,
            first.sequence(),
            first.name()));
    entity.setHistory(history);

    List<Map<String, Object>> intents = new ArrayList<>();
    intents.add(recordNotification(scope, entity, "PAYROLL_SUBMITTED"));
    if (matched.contains(ACTION_NOTIFY)) {
      intents.add(recordNotification(scope, entity, "PAYROLL_RULE_NOTIFY"));
    }
    entity.setNotificationIntents(intents);
    PayrollRecordEntity saved = repository.save(entity);
    engines.startWorkflowRuntime(
        scope,
        "expense_payroll",
        "PAYROLL_RUN",
        saved.getId().toString(),
        "Payroll · " + saved.getId(),
        null,
        Map.of("workflowKey", workflowKey, "runType", runType == null ? "" : runType));
    return toDto(saved);
  }

  @Transactional
  public Map<String, Object> update(UUID id, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    requireModuleEnabled(scope);
    PayrollRecordEntity entity = requireRecord(id, scope.organizationId());
    if (!isEditableDraft(entity)) {
      throw new PayrollException(
          "NOT_EDITABLE",
          "Only IN_PROGRESS or INFO_REQUESTED draft runs can be edited. Approved/paid history is immutable.");
    }

    @SuppressWarnings("unchecked")
    Map<String, Object> answers =
        body.get("answers") instanceof Map<?, ?> m
            ? new LinkedHashMap<>((Map<String, Object>) m)
            : new LinkedHashMap<>(entity.getAnswers());

    Map<String, Object> form = engines.getForm(scope, entity.getFormKey());
    if (form == null) {
      throw new PayrollException(
          "FORM_MISSING", "Form definition not found: " + entity.getFormKey());
    }
    validateMandatory(form, answers);
    normalizePayAmounts(answers);
    rejectDuplicatePeriod(scope, answers, entity.getRunType(), entity.getParentRecordId(), id);

    entity.setAnswers(answers);
    entity.setStatus("IN_PROGRESS");
    entity.setUpdatedAt(Instant.now());
    entity
        .getHistory()
        .add(
            event(
                "UPDATED",
                scope.userId(),
                scope.roleCode(),
                "Draft payroll run updated",
                entity.getCurrentStepSequence(),
                entity.getCurrentStepName()));
    return toDto(repository.save(entity));
  }

  private void normalizePayAmounts(Map<String, Object> answers) {
    double basicPay = nonNegativeAmount(answers.get("basicPay"), "Basic pay");
    double allowances = nonNegativeAmount(answers.get("allowances"), "Allowances");
    double deductions = nonNegativeAmount(answers.get("deductions"), "Deductions");
    double grossPay = basicPay + allowances;
    if (deductions > grossPay) {
      throw new PayrollException(
          "INVALID_PAY", "Deductions cannot be greater than gross pay.");
    }
    answers.put("basicPay", basicPay);
    answers.put("allowances", allowances);
    answers.put("deductions", deductions);
    answers.put("grossPay", grossPay);
    answers.put("netPay", grossPay - deductions);
  }

  private void rejectDuplicatePeriod(
      TenantScope scope, Map<String, Object> answers, String runType, UUID parentId) {
    rejectDuplicatePeriod(scope, answers, runType, parentId, null);
  }

  private void rejectDuplicatePeriod(
      TenantScope scope,
      Map<String, Object> answers,
      String runType,
      UUID parentId,
      UUID excludeId) {
    String employeeId = stringOr(answers.get("employeeId"), "");
    String month = stringOr(answers.get("month"), "");
    String year = stringOr(answers.get("year"), "");
    if (employeeId.isBlank() || month.isBlank() || year.isBlank()) {
      throw new PayrollException(
          "PAYROLL_PERIOD_REQUIRED", "Employee, payroll month, and year are required.");
    }
    // Corrections/adjustments replace or adjust an existing period — allowed when parent is linked.
    if (RUN_CORRECTION.equals(runType) || RUN_ADJUSTMENT.equals(runType)) {
      if (parentId == null) {
        throw new PayrollException(
            "PARENT_REQUIRED", runType + " runs must link to the original payroll record.");
      }
      return;
    }
    boolean duplicate =
        repository.findByOrganizationIdOrderByUpdatedAtDesc(scope.organizationId()).stream()
            .filter(
                record ->
                    excludeId == null || !excludeId.equals(record.getId()))
            .filter(
                record ->
                    Objects.equals(record.getBranchId(), scope.branchId())
                        && Objects.equals(
                            record.getAcademicSessionId(), scope.academicSessionId())
                        && isActivePeriodHold(record.getStatus()))
            .anyMatch(
                record ->
                    employeeId.equalsIgnoreCase(
                            stringOr(record.getAnswers().get("employeeId"), ""))
                        && month.equalsIgnoreCase(
                            stringOr(record.getAnswers().get("month"), ""))
                        && year.equalsIgnoreCase(
                            stringOr(record.getAnswers().get("year"), "")));
    if (duplicate) {
      throw new PayrollException(
          "DUPLICATE_PAYROLL",
          "A payroll run already exists for this employee for "
              + month
              + " "
              + year
              + ". Reverse/void the prior run, or create a correction/adjustment linked to it.");
    }
  }

  private static boolean isActivePeriodHold(String status) {
    if (status == null) {
      return false;
    }
    String s = status.trim().toUpperCase();
    return "IN_PROGRESS".equals(s)
        || "INFO_REQUESTED".equals(s)
        || "APPROVED".equals(s);
  }

  private static boolean isEditableDraft(PayrollRecordEntity entity) {
    String s = entity.getStatus() == null ? "" : entity.getStatus().trim().toUpperCase();
    return "IN_PROGRESS".equals(s) || "INFO_REQUESTED".equals(s);
  }

  private static String normalizeRunType(Object raw) {
    String value = stringOr(raw, RUN_REGULAR).toUpperCase();
    if (RUN_REGULAR.equals(value)
        || RUN_CORRECTION.equals(value)
        || RUN_ADJUSTMENT.equals(value)) {
      return value;
    }
    throw new PayrollException(
        "INVALID_RUN_TYPE", "runType must be REGULAR, CORRECTION, or ADJUSTMENT.");
  }

  private static UUID parseUuid(Object raw) {
    if (raw == null || String.valueOf(raw).isBlank()) {
      return null;
    }
    try {
      return UUID.fromString(String.valueOf(raw).trim());
    } catch (IllegalArgumentException ex) {
      throw new PayrollException("INVALID_PARENT", "parentRecordId must be a valid UUID.");
    }
  }

  private PayrollRecordEntity resolveParentForSubmit(
      TenantScope scope, String runType, UUID parentId, Map<String, Object> answers) {
    if (RUN_REGULAR.equals(runType)) {
      if (parentId != null) {
        throw new PayrollException(
            "PARENT_NOT_ALLOWED", "REGULAR runs cannot link a parent record.");
      }
      return null;
    }
    if (parentId == null) {
      throw new PayrollException(
          "PARENT_REQUIRED", runType + " runs must link to the original payroll record.");
    }
    PayrollRecordEntity parent = requireRecord(parentId, scope.organizationId());
    String parentStatus =
        parent.getStatus() == null ? "" : parent.getStatus().trim().toUpperCase();
    String payout =
        parent.getPayoutStatus() == null
            ? PAYOUT_UNPAID
            : parent.getPayoutStatus().trim().toUpperCase();

    if (RUN_CORRECTION.equals(runType)) {
      if (!"REVERSED".equals(parentStatus)) {
        throw new PayrollException(
            "CORRECTION_PARENT",
            "Correction requires the original APPROVED unpaid run to be reversed first.");
      }
    } else if (RUN_ADJUSTMENT.equals(runType)) {
      if (!"APPROVED".equals(parentStatus) || !PAYOUT_PAID.equals(payout)) {
        throw new PayrollException(
            "ADJUSTMENT_PARENT",
            "Adjustment applies to an APPROVED run that is already marked PAID.");
      }
    }

    // Keep employee/period aligned with parent when present on parent.
    String parentEmp = stringOr(parent.getAnswers().get("employeeId"), "");
    String emp = stringOr(answers.get("employeeId"), "");
    if (!parentEmp.isBlank() && !emp.isBlank() && !parentEmp.equalsIgnoreCase(emp)) {
      throw new PayrollException(
          "PARENT_MISMATCH", "Correction/adjustment employee must match the original run.");
    }
    return parent;
  }

  private double nonNegativeAmount(Object raw, String label) {
    if (raw == null || String.valueOf(raw).isBlank()) {
      return 0d;
    }
    try {
      double value = raw instanceof Number number ? number.doubleValue() : Double.parseDouble(String.valueOf(raw));
      if (!Double.isFinite(value) || value < 0) {
        throw new NumberFormatException();
      }
      return value;
    } catch (NumberFormatException ex) {
      throw new PayrollException("INVALID_PAY", label + " must be a non-negative number.");
    }
  }

  @Transactional
  public Map<String, Object> act(UUID id, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    String action = String.valueOf(body.getOrDefault("action", "")).trim().toUpperCase();
    String comment = body.get("comment") != null ? String.valueOf(body.get("comment")) : null;
    PayrollRecordEntity entity = requireRecord(id, scope.organizationId());

    Map<String, Object> result =
        switch (action) {
          case "CANCEL", "VOID_DRAFT" -> cancelDraft(entity, scope, comment);
          case "REVERSE", "VOID" -> reverseApproved(entity, scope, comment);
          case "MARK_PAID" -> markPaid(entity, scope, comment);
          case "REJECT" -> {
            assertWorkflowActionable(entity);
            yield reject(entity, scope, comment);
          }
          case "REQUEST_INFO" -> {
            assertWorkflowActionable(entity);
            yield requestInfo(entity, scope, comment);
          }
          case "APPROVE" -> {
            assertWorkflowActionable(entity);
            Map<String, Object> workflow = engines.getWorkflow(scope, entity.getWorkflowKey());
            if (workflow == null) {
              throw new PayrollException(
                  "WORKFLOW_MISSING",
                  "Workflow definition not found: " + entity.getWorkflowKey());
            }
            yield approve(entity, scope, workflow, comment);
          }
          default -> throw new PayrollException(
              "UNKNOWN_ACTION",
              "Supported actions: APPROVE, REJECT, REQUEST_INFO, CANCEL, REVERSE, MARK_PAID");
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
          "expense_payroll",
          "PAYROLL_RUN",
          entity.getId().toString(),
          runtimeAction,
          comment);
    }
    return result;
  }

  private void assertWorkflowActionable(PayrollRecordEntity entity) {
    String status = entity.getStatus() == null ? "" : entity.getStatus().trim().toUpperCase();
    if ("REJECTED".equals(status)
        || "APPROVED".equals(status)
        || "VOIDED".equals(status)
        || "REVERSED".equals(status)) {
      throw new PayrollException("TERMINAL", "Record is already " + entity.getStatus());
    }
  }

  private Map<String, Object> cancelDraft(
      PayrollRecordEntity entity, TenantScope scope, String comment) {
    if (!isEditableDraft(entity)) {
      throw new PayrollException(
          "NOT_CANCELLABLE",
          "Only draft runs (IN_PROGRESS / INFO_REQUESTED) can be cancelled/voided.");
    }
    entity.setStatus("VOIDED");
    entity.setCurrentStepName("Cancelled");
    entity.setUpdatedAt(Instant.now());
    entity
        .getHistory()
        .add(
            event(
                "VOIDED",
                scope.userId(),
                scope.roleCode(),
                comment != null && !comment.isBlank() ? comment : "Draft payroll run cancelled",
                entity.getCurrentStepSequence(),
                entity.getCurrentStepName()));
    entity.getNotificationIntents().add(recordNotification(scope, entity, "PAYROLL_VOIDED"));
    return toDto(repository.save(entity));
  }

  private Map<String, Object> reverseApproved(
      PayrollRecordEntity entity, TenantScope scope, String comment) {
    String status = entity.getStatus() == null ? "" : entity.getStatus().trim().toUpperCase();
    String payout =
        entity.getPayoutStatus() == null
            ? PAYOUT_UNPAID
            : entity.getPayoutStatus().trim().toUpperCase();
    if (!"APPROVED".equals(status)) {
      throw new PayrollException(
          "NOT_REVERSIBLE", "Only APPROVED unpaid runs can be reversed/voided.");
    }
    if (PAYOUT_PAID.equals(payout)) {
      throw new PayrollException(
          "ALREADY_PAID",
          "This run is marked PAID. Create an ADJUSTMENT linked to it instead of reversing.");
    }
    entity.setStatus("REVERSED");
    entity.setCurrentStepName("Reversed");
    entity.setUpdatedAt(Instant.now());
    entity
        .getHistory()
        .add(
            event(
                "REVERSED",
                scope.userId(),
                scope.roleCode(),
                comment != null && !comment.isBlank()
                    ? comment
                    : "Approved payroll run reversed/voided (pre-payout)",
                entity.getCurrentStepSequence(),
                entity.getCurrentStepName()));
    entity.getNotificationIntents().add(recordNotification(scope, entity, "PAYROLL_REVERSED"));
    return toDto(repository.save(entity));
  }

  private Map<String, Object> markPaid(
      PayrollRecordEntity entity, TenantScope scope, String comment) {
    requireSubmittedStaffAttendance(scope, entity);
    String status = entity.getStatus() == null ? "" : entity.getStatus().trim().toUpperCase();
    if (!"APPROVED".equals(status)) {
      throw new PayrollException("NOT_PAYABLE", "Only APPROVED runs can be marked PAID.");
    }
    String payout =
        entity.getPayoutStatus() == null
            ? PAYOUT_UNPAID
            : entity.getPayoutStatus().trim().toUpperCase();
    if (PAYOUT_PAID.equals(payout)) {
      throw new PayrollException("ALREADY_PAID", "Record is already marked PAID.");
    }
    entity.setPayoutStatus(PAYOUT_PAID);
    entity.setUpdatedAt(Instant.now());
    entity
        .getHistory()
        .add(
            event(
                "MARKED_PAID",
                scope.userId(),
                scope.roleCode(),
                comment != null && !comment.isBlank() ? comment : "Payroll marked as paid out",
                entity.getCurrentStepSequence(),
                entity.getCurrentStepName()));
    entity.getNotificationIntents().add(recordNotification(scope, entity, "PAYROLL_MARKED_PAID"));
    return toDto(repository.save(entity));
  }

  private Map<String, Object> reject(
      PayrollRecordEntity entity, TenantScope scope, String comment) {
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
    entity.getNotificationIntents().add(recordNotification(scope, entity, "PAYROLL_REJECTED"));
    return toDto(repository.save(entity));
  }

  private Map<String, Object> requestInfo(
      PayrollRecordEntity entity, TenantScope scope, String comment) {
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
    entity.getNotificationIntents()
        .add(recordNotification(scope, entity, "PAYROLL_INFO_REQUESTED"));
    return toDto(repository.save(entity));
  }

  private Map<String, Object> approve(
      PayrollRecordEntity entity,
      TenantScope scope,
      Map<String, Object> workflow,
      String comment) {
    requireSubmittedStaffAttendance(scope, entity);
    List<WorkflowStep> steps = steps(workflow);
    WorkflowStep current =
        steps.stream()
            .filter(s -> s.sequence() == entity.getCurrentStepSequence())
            .findFirst()
            .orElseThrow(
                () ->
                    new PayrollException(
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
    if (next == null
        || "SYSTEM".equalsIgnoreCase(next.assignRole())
        || "Completed".equalsIgnoreCase(next.name())) {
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
                  "Payroll record approved",
                  entity.getCurrentStepSequence(),
                  entity.getCurrentStepName()));
      onFinalApprove(entity, scope);
    } else {
      entity.setStatus("IN_PROGRESS");
      entity.setCurrentStepSequence(next.sequence());
      entity.setCurrentStepName(next.name());
      entity.setAssigneeRole(next.assignRole());
      entity.getNotificationIntents()
          .add(recordNotification(scope, entity, "PAYROLL_STEP_ADVANCED"));
    }
    entity.setUpdatedAt(Instant.now());
    return toDto(repository.save(entity));
  }

  private void onFinalApprove(PayrollRecordEntity entity, TenantScope scope) {
    Map<String, Object> module = engines.getModuleSettings(scope, MODULE_PAYROLL);
    Map<String, Object> settings = moduleSettingsMap(module);
    boolean notify =
        settings.get("notifyOnApprove") == null
            || Boolean.TRUE.equals(settings.get("notifyOnApprove"));
    Map<String, Object> intent =
        notify
            ? deliverApproveNotifications(scope, entity, settings)
            : recordNotification(scope, entity, "PAYROLL_APPROVED");
    entity.getNotificationIntents().add(intent);
  }

  private Map<String, Object> deliverApproveNotifications(
      TenantScope scope, PayrollRecordEntity entity, Map<String, Object> settings) {
    String intent = "PAYROLL_APPROVED";
    Map<String, Object> variables = new LinkedHashMap<>();
    variables.put("payroll", entity.getAnswers());
    Map<String, Object> context = new LinkedHashMap<>();
    context.put("organizationId", scope.organizationId());
    context.put("branchId", scope.branchId());
    context.put("academicSessionId", scope.academicSessionId());
    context.put("recordId", entity.getId().toString());
    variables.put("context", context);

    String templateId = stringOr(settings.get("approveNotificationTemplateId"), "payroll_approved");
    Map<String, Object> resolved =
        engines.resolveNotification(scope, "PAYROLL", templateId, variables);
    if (resolved.isEmpty() || !Boolean.TRUE.equals(resolved.get("resolved"))) {
      resolved = engines.resolveNotification(scope, "PAYROLL", intent, variables);
    }

    List<String> channels = resolveApproveChannels(settings, resolved);
    String subject = String.valueOf(resolved.getOrDefault("subject", "Payroll run approved"));
    String body =
        String.valueOf(
            resolved.getOrDefault(
                "body",
                "Payroll run approved for "
                    + entity.getAnswers().getOrDefault("employeeName", "employee")));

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
      PayrollRecordEntity entity,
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
    return null;
  }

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

  private static void requirePayrollRead(TenantScope scope) {
    String role = PersonaRoles.normalize(scope.roleCode());
    if (PersonaRoles.isPortalReadOnly(role) || PersonaRoles.isTeacher(role)) {
      throw new PayrollException("FORBIDDEN", "Payroll is not available for role: " + role);
    }
  }

  private void requireFeature(TenantScope scope) {
    if (!engines.isFeatureEnabled(scope, FEATURE_PAYROLL)) {
      throw new PayrollException(
          "FEATURE_DISABLED", "FEATURE_PAYROLL is off for this subscription plan.");
    }
  }

  private void requireModuleEnabled(TenantScope scope) {
    Map<String, Object> settings =
        moduleSettingsMap(engines.getModuleSettings(scope, MODULE_PAYROLL));
    if (Boolean.FALSE.equals(settings.get("enabled"))) {
      throw new PayrollException(
          "MODULE_DISABLED", "Payroll module is disabled in module settings.");
    }
  }

  private String resolveFormKey(Map<String, Object> module) {
    Object configured = moduleSettingsMap(module).get("formKey");
    if (configured != null && !String.valueOf(configured).isBlank()) {
      return String.valueOf(configured);
    }
    return properties.getDefaults().getFormKey();
  }

  private String resolveWorkflowKey(Map<String, Object> module) {
    Object configured = moduleSettingsMap(module).get("workflowKey");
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

  private PayrollRecordEntity requireRecord(UUID id, String org) {
    return repository
        .findByIdAndOrganizationId(id, org)
        .orElseThrow(() -> new PayrollException("NOT_FOUND", "Record not found"));
  }

  private void validateMandatory(Map<String, Object> form, Map<String, Object> answers) {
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
        Object value = answers.get(key);
        if (value == null || String.valueOf(value).isBlank()) {
          Object label = field.get("label");
          throw new PayrollException(
              "VALIDATION", "Mandatory field missing: " + (label != null ? label : key));
        }
      }
    }
  }

  private List<WorkflowStep> steps(Map<String, Object> workflow) {
    Object stepsObj = workflow.get("steps");
    if (!(stepsObj instanceof List<?> list) || list.isEmpty()) {
      throw new PayrollException("WORKFLOW_EMPTY", "Workflow has no steps configured");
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

  private void requireSubmittedStaffAttendance(TenantScope scope, PayrollRecordEntity entity) {
    String yearMonth = payrollMonth(entity);
    if (!staffAttendance.isMonthSubmitted(scope, yearMonth)) {
      throw new PayrollException(
          "ATTENDANCE_REQUIRED",
          "Submit staff attendance for " + yearMonth + " before this payslip can be finalized");
    }
    Map<String, Object> answers =
        entity.getAnswers() == null ? new LinkedHashMap<>() : new LinkedHashMap<>(entity.getAnswers());
    String employeeId = String.valueOf(answers.getOrDefault("employeeId", "")).trim();
    String employeeName = String.valueOf(answers.getOrDefault("employeeName", "")).trim();
    answers.put(
        "approvedLeaveDays",
        approvedLeave.approvedDays(scope, yearMonth, employeeId, employeeName));
    entity.setAnswers(answers);
  }

  /**
   * Copies unpaid absence days onto the slip. The run stays a draft until a person confirms it.
   */
  private void stampUnpaidLeave(TenantScope scope, Map<String, Object> answers) {
    String employeeId = stringOr(answers.get("employeeId"), "");
    String monthName = stringOr(answers.get("month"), "");
    String year = stringOr(answers.get("year"), "");
    int month = monthNumber(monthName);
    int yearNumber = yearNumber(year);
    if (employeeId.isBlank() || month < 1 || yearNumber < 1) {
      return;
    }
    String yearMonth = YearMonth.of(yearNumber, month).toString();
    try {
      answers.put(
          "unpaidLeaveDays",
          StaffLeaveDays.unpaidDays(staffAttendance.sheet(scope, yearMonth), employeeId));
    } catch (RuntimeException ex) {
      // The person can still open the run. Finalizing still waits for a submitted month.
    }
  }

  private static String payrollMonth(PayrollRecordEntity entity) {
    Map<String, Object> answers = entity.getAnswers() == null ? Map.of() : entity.getAnswers();
    String name = String.valueOf(answers.getOrDefault("month", "")).trim();
    String year = String.valueOf(answers.getOrDefault("year", "")).trim();
    int month = monthNumber(name);
    int yearNumber = yearNumber(year);
    if (month > 0 && yearNumber > 0) {
      return YearMonth.of(yearNumber, month).toString();
    }
    Instant created = entity.getCreatedAt() == null ? Instant.now() : entity.getCreatedAt();
    return YearMonth.from(created.atZone(ZoneId.of("Asia/Kolkata"))).toString();
  }

  private static int monthNumber(String name) {
    return switch (name.toLowerCase(Locale.ROOT)) {
      case "january", "jan" -> 1;
      case "february", "feb" -> 2;
      case "march", "mar" -> 3;
      case "april", "apr" -> 4;
      case "may" -> 5;
      case "june", "jun" -> 6;
      case "july", "jul" -> 7;
      case "august", "aug" -> 8;
      case "september", "sep", "sept" -> 9;
      case "october", "oct" -> 10;
      case "november", "nov" -> 11;
      case "december", "dec" -> 12;
      default -> 0;
    };
  }

  private static int yearNumber(String year) {
    try {
      return Integer.parseInt(year);
    } catch (NumberFormatException ex) {
      return 0;
    }
  }

  private Map<String, Object> recordNotification(
      TenantScope scope, PayrollRecordEntity entity, String intent) {
    Map<String, Object> preview =
        engines.previewNotification(
            scope,
            "PAYROLL",
            List.of("IN_APP", "EMAIL"),
            intent + " recordId=" + entity.getId());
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

  private Map<String, Object> toDto(PayrollRecordEntity e) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", e.getId().toString());
    dto.put("organizationId", e.getOrganizationId());
    dto.put("branchId", e.getBranchId());
    dto.put("academicSessionId", e.getAcademicSessionId());
    dto.put("formKey", e.getFormKey());
    dto.put("workflowKey", e.getWorkflowKey());
    dto.put("status", e.getStatus());
    dto.put("runType", e.getRunType() != null ? e.getRunType() : RUN_REGULAR);
    dto.put(
        "parentRecordId",
        e.getParentRecordId() != null ? e.getParentRecordId().toString() : null);
    dto.put("payoutStatus", e.getPayoutStatus() != null ? e.getPayoutStatus() : PAYOUT_UNPAID);
    dto.put("currentStepSequence", e.getCurrentStepSequence());
    dto.put("currentStepName", e.getCurrentStepName());
    dto.put("assigneeRole", e.getAssigneeRole());
    dto.put("answers", e.getAnswers());
    dto.put("history", e.getHistory());
    dto.put("matchedActions", e.getMatchedActions());
    dto.put("notificationIntents", e.getNotificationIntents());
    dto.put("createdBy", e.getCreatedBy());
    dto.put("createdAt", e.getCreatedAt().toString());
    dto.put("updatedAt", e.getUpdatedAt().toString());
    dto.put("canEdit", isEditableDraft(e));
    dto.put("canCancel", isEditableDraft(e));
    String status = e.getStatus() == null ? "" : e.getStatus().trim().toUpperCase();
    String payout =
        e.getPayoutStatus() == null ? PAYOUT_UNPAID : e.getPayoutStatus().trim().toUpperCase();
    dto.put("canReverse", "APPROVED".equals(status) && PAYOUT_UNPAID.equals(payout));
    dto.put("canMarkPaid", "APPROVED".equals(status) && PAYOUT_UNPAID.equals(payout));
    dto.put("canCorrect", "REVERSED".equals(status));
    dto.put("canAdjust", "APPROVED".equals(status) && PAYOUT_PAID.equals(payout));
    dto.put(
        "canWorkflowAct",
        "IN_PROGRESS".equals(status) || "INFO_REQUESTED".equals(status));
    return dto;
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
