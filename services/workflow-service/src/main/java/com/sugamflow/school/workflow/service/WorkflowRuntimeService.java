package com.sugamflow.school.workflow.service;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.workflow.integration.DomainCallbackClient;
import com.sugamflow.school.workflow.integration.RuleEngineClient;
import com.sugamflow.school.workflow.persistence.entity.WorkflowInstanceEntity;
import com.sugamflow.school.workflow.persistence.entity.WorkflowTaskEntity;
import com.sugamflow.school.workflow.persistence.entity.WorkflowTransitionLogEntity;
import com.sugamflow.school.workflow.persistence.repo.WorkflowInstanceRepository;
import com.sugamflow.school.workflow.persistence.repo.WorkflowTaskRepository;
import com.sugamflow.school.workflow.persistence.repo.WorkflowTransitionLogRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WorkflowRuntimeService {

  private static final Set<String> ELEVATED =
      Set.of("OWNER", "SHOP_OWNER", "PRINCIPAL", "ADMIN", "SUPER_ADMIN", "MANAGEMENT");

  private final WorkflowDefinitionService definitions;
  private final WorkflowInstanceRepository instances;
  private final WorkflowTaskRepository tasks;
  private final WorkflowTransitionLogRepository logs;
  private final RuleEngineClient rules;
  private final DomainCallbackClient callbacks;

  public WorkflowRuntimeService(
      WorkflowDefinitionService definitions,
      WorkflowInstanceRepository instances,
      WorkflowTaskRepository tasks,
      WorkflowTransitionLogRepository logs,
      RuleEngineClient rules,
      DomainCallbackClient callbacks) {
    this.definitions = definitions;
    this.instances = instances;
    this.tasks = tasks;
    this.logs = logs;
    this.rules = rules;
    this.callbacks = callbacks;
  }

  @Transactional
  public Map<String, Object> start(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    String workflowKey = required(body.get("workflowKey"), "workflowKey");
    String entityType = required(body.get("entityType"), "entityType");
    String entityId = required(body.get("entityId"), "entityId");
    String title = text(body.get("title"), workflowKey + " · " + entityId);

    Optional<WorkflowInstanceEntity> open =
        instances
            .findFirstByOrganizationIdAndEntityTypeAndEntityIdAndWorkflowKeyAndStatusOrderByStartedAtDesc(
                scope.organizationId(), entityType, entityId, workflowKey, "RUNNING");
    if (open.isPresent()) {
      return toInstanceDto(open.get(), true);
    }

    Map<String, Object> workflow = definitions.get(scope.organizationId(), workflowKey);
    if (workflow == null) {
      throw new WorkflowException("WORKFLOW_MISSING", "Workflow definition not found: " + workflowKey);
    }
    List<Step> steps = parseSteps(workflow);
    Step first =
        steps.stream()
            .filter(s -> !isTerminalStep(s))
            .min(Comparator.comparingInt(Step::sequence))
            .orElseThrow(
                () -> new WorkflowException("STEP_MISSING", "Workflow has no actionable steps"));

    Step routed = applyConditionalRouting(scope, workflowKey, first, steps, body);
    Instant now = Instant.now();

    WorkflowInstanceEntity instance = new WorkflowInstanceEntity();
    instance.setId(UUID.randomUUID());
    instance.setOrganizationId(scope.organizationId());
    instance.setBranchId(scope.branchId());
    instance.setAcademicSessionId(scope.academicSessionId());
    instance.setWorkflowKey(workflowKey);
    instance.setEntityType(entityType.toUpperCase(Locale.ROOT));
    instance.setEntityId(entityId);
    instance.setTitle(title);
    instance.setStatus("RUNNING");
    instance.setCurrentStepSequence(routed.sequence());
    instance.setCurrentStepName(routed.name());
    instance.setAssigneeRole(routed.assignRole());
    Map<String, Object> ctx = new LinkedHashMap<>();
    Object context = body.get("context");
    if (context instanceof Map<?, ?> map) {
      map.forEach((k, v) -> ctx.put(String.valueOf(k), v));
    }
    if (body.get("concessionPercent") != null) {
      ctx.put("concessionPercent", body.get("concessionPercent"));
    }
    instance.setContextJson(ctx);
    instance.setCallbackUrl(text(body.get("callbackUrl"), null));
    instance.setStartedBy(scope.userId());
    instance.setStartedAt(now);
    instance.setUpdatedAt(now);
    instances.save(instance);

    boolean autoComplete = Boolean.TRUE.equals(body.get("autoComplete"));
    if (autoComplete) {
      finish(instance, "COMPLETED", now);
      appendLog(
          instance,
          null,
          null,
          routed.sequence(),
          "STARTED",
          scope,
          text(body.get("remarks"), "Workflow started"),
          routed.ruleMatched(),
          Map.of("workflowKey", workflowKey, "autoComplete", true));
      appendLog(
          instance,
          null,
          routed.sequence(),
          routed.sequence(),
          "APPROVED",
          scope,
          text(body.get("remarks"), "Auto-completed"),
          null,
          Map.of("autoComplete", true));
      return toInstanceDto(instance, true);
    }

    WorkflowTaskEntity task = openTask(instance, routed, now);
    tasks.save(task);
    appendLog(
        instance,
        task.getId(),
        null,
        routed.sequence(),
        "STARTED",
        scope,
        text(body.get("remarks"), "Workflow started"),
        routed.ruleMatched(),
        Map.of("workflowKey", workflowKey));

    return toInstanceDto(instance, true);
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> inbox(String roleFilter, String statusFilter) {
    TenantScope scope = TenantContext.require();
    String status =
        statusFilter == null || statusFilter.isBlank()
            ? "PENDING"
            : statusFilter.trim().toUpperCase(Locale.ROOT);
    String role =
        roleFilter == null || roleFilter.isBlank()
            ? scope.roleCode()
            : roleFilter.trim().toUpperCase(Locale.ROOT);

    List<WorkflowTaskEntity> rows;
    if (ELEVATED.contains(upper(scope.roleCode())) && "ALL".equalsIgnoreCase(roleFilter)) {
      rows = tasks.findByOrganizationIdAndStatusOrderBySlaDueAtAscCreatedAtAsc(
          scope.organizationId(), status);
    } else {
      rows =
          tasks.findByOrganizationIdAndAssigneeRoleAndStatusOrderBySlaDueAtAscCreatedAtAsc(
              scope.organizationId(), role, status);
      if (ELEVATED.contains(upper(scope.roleCode()))) {
        // Principals/owners also see escalated-to-them tasks under their role.
        List<WorkflowTaskEntity> mine =
            tasks.findByOrganizationIdAndAssigneeRoleAndStatusOrderBySlaDueAtAscCreatedAtAsc(
                scope.organizationId(), upper(scope.roleCode()), status);
        for (WorkflowTaskEntity t : mine) {
          if (rows.stream().noneMatch(r -> r.getId().equals(t.getId()))) {
            rows.add(t);
          }
        }
      }
    }

    List<Map<String, Object>> out = new ArrayList<>();
    for (WorkflowTaskEntity task : rows) {
      instances
          .findByIdAndOrganizationId(task.getInstanceId(), scope.organizationId())
          .ifPresent(inst -> out.add(toInboxDto(task, inst)));
    }
    return out;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> inboxCount() {
    TenantScope scope = TenantContext.require();
    String role = upper(scope.roleCode());
    long count =
        tasks.countByOrganizationIdAndAssigneeRoleAndStatus(scope.organizationId(), role, "PENDING");
    if (ELEVATED.contains(role)) {
      // Keep principal badge focused on their role queue; ALL count available via inbox?role=ALL.
    }
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("pending", count);
    out.put("role", role);
    return out;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> getInstance(UUID id) {
    TenantScope scope = TenantContext.require();
    WorkflowInstanceEntity instance =
        instances
            .findByIdAndOrganizationId(id, scope.organizationId())
            .orElseThrow(() -> new WorkflowException("NOT_FOUND", "Workflow instance not found"));
    return toInstanceDto(instance, true);
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> history(UUID instanceId) {
    TenantScope scope = TenantContext.require();
    instances
        .findByIdAndOrganizationId(instanceId, scope.organizationId())
        .orElseThrow(() -> new WorkflowException("NOT_FOUND", "Workflow instance not found"));
    return logs.findByInstanceIdOrderByCreatedAtAsc(instanceId).stream().map(this::toLogDto).toList();
  }

  @Transactional
  public Map<String, Object> decideTask(UUID taskId, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    String action = required(body.get("action"), "action").toUpperCase(Locale.ROOT);
    String remarks = text(body.get("remarks"), null);
    boolean skipCallback = Boolean.TRUE.equals(body.get("skipCallback"));
    boolean fromDomain = Boolean.TRUE.equals(body.get("fromDomain"));

    WorkflowTaskEntity task =
        tasks
            .findByIdAndOrganizationId(taskId, scope.organizationId())
            .orElseThrow(() -> new WorkflowException("NOT_FOUND", "Workflow task not found"));
    if (!"PENDING".equals(task.getStatus()) && !"ESCALATED".equals(task.getStatus())) {
      throw new WorkflowException("TERMINAL", "Task is already " + task.getStatus());
    }
    requireCanDecide(scope, task);

    WorkflowInstanceEntity instance =
        instances
            .findByIdAndOrganizationId(task.getInstanceId(), scope.organizationId())
            .orElseThrow(() -> new WorkflowException("NOT_FOUND", "Workflow instance not found"));
    if (!"RUNNING".equals(instance.getStatus())) {
      throw new WorkflowException("TERMINAL", "Instance is already " + instance.getStatus());
    }

    return switch (action) {
      case "APPROVE" -> approve(scope, instance, task, remarks, skipCallback || fromDomain);
      case "REJECT" -> reject(scope, instance, task, remarks, skipCallback || fromDomain);
      case "RETURN" -> returnForCorrection(scope, instance, task, remarks, skipCallback || fromDomain);
      default -> throw new WorkflowException(
          "UNKNOWN_ACTION", "Supported actions: APPROVE, REJECT, RETURN");
    };
  }

  /**
   * Domain services call this after their own act/decide so the runtime inbox stays in sync without
   * re-entering the domain callback.
   */
  @Transactional
  public Map<String, Object> syncFromDomain(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    String entityType = required(body.get("entityType"), "entityType").toUpperCase(Locale.ROOT);
    String entityId = required(body.get("entityId"), "entityId");
    String action = required(body.get("action"), "action").toUpperCase(Locale.ROOT);
    String workflowKey = text(body.get("workflowKey"), null);

    WorkflowInstanceEntity instance =
        (workflowKey == null
                ? instances.findFirstByOrganizationIdAndEntityTypeAndEntityIdAndStatusOrderByStartedAtDesc(
                    scope.organizationId(), entityType, entityId, "RUNNING")
                : instances
                    .findFirstByOrganizationIdAndEntityTypeAndEntityIdAndWorkflowKeyAndStatusOrderByStartedAtDesc(
                        scope.organizationId(), entityType, entityId, workflowKey, "RUNNING"))
            .orElse(null);
    if (instance == null) {
      Map<String, Object> out = new LinkedHashMap<>();
      out.put("synced", false);
      out.put("reason", "NO_OPEN_INSTANCE");
      return out;
    }
    WorkflowTaskEntity task =
        tasks
            .findFirstByInstanceIdAndStatusOrderByCreatedAtDesc(instance.getId(), "PENDING")
            .or(() -> tasks.findFirstByInstanceIdAndStatusOrderByCreatedAtDesc(instance.getId(), "ESCALATED"))
            .orElse(null);
    if (task == null) {
      Map<String, Object> out = new LinkedHashMap<>();
      out.put("synced", false);
      out.put("reason", "NO_OPEN_TASK");
      return out;
    }
    Map<String, Object> decideBody = new LinkedHashMap<>();
    decideBody.put("action", action);
    decideBody.put("remarks", body.get("remarks"));
    decideBody.put("fromDomain", true);
    decideBody.put("skipCallback", true);
    Map<String, Object> result = decideTask(task.getId(), decideBody);
    result.put("synced", true);
    return result;
  }

  @Transactional
  public Map<String, Object> escalateDue() {
    Instant now = Instant.now();
    List<WorkflowTaskEntity> due = tasks.findDueForEscalation(now);
    int escalated = 0;
    for (WorkflowTaskEntity task : due) {
      WorkflowInstanceEntity instance = instances.findById(task.getInstanceId()).orElse(null);
      if (instance == null || !"RUNNING".equals(instance.getStatus())) {
        continue;
      }
      String escalateTo = escalateRole(task.getAssigneeRole());
      task.setStatus("ESCALATED");
      task.setEscalatedAt(now);
      task.setEscalatedToRole(escalateTo);
      task.setAssigneeRole(escalateTo);
      tasks.save(task);

      instance.setAssigneeRole(escalateTo);
      instance.setUpdatedAt(now);
      instances.save(instance);

      TenantScope scope =
          new TenantScope(
              instance.getOrganizationId(),
              instance.getBranchId(),
              instance.getAcademicSessionId(),
              null,
              "SYSTEM",
              null);
      appendLog(
          instance,
          task.getId(),
          task.getStepSequence(),
          task.getStepSequence(),
          "ESCALATED",
          scope,
          "SLA breached — escalated to " + escalateTo,
          null,
          Map.of("escalatedToRole", escalateTo, "slaDueAt", String.valueOf(task.getSlaDueAt())));
      escalated++;
    }
    return Map.of("escalated", escalated, "checkedAt", now.toString());
  }

  private Map<String, Object> approve(
      TenantScope scope,
      WorkflowInstanceEntity instance,
      WorkflowTaskEntity task,
      String remarks,
      boolean skipCallback) {
    Instant now = Instant.now();
    completeTask(task, "APPROVE", remarks, scope, now);

    Map<String, Object> workflow =
        definitions.get(scope.organizationId(), instance.getWorkflowKey());
    List<Step> steps = parseSteps(workflow == null ? Map.of() : workflow);

    Step current =
        steps.stream()
            .filter(s -> s.sequence() == task.getStepSequence())
            .findFirst()
            .orElse(new Step(task.getStepSequence(), task.getStepName(), task.getAssigneeRole(), 0, null));

    Step next =
        steps.stream()
            .filter(s -> s.sequence() > current.sequence())
            .min(Comparator.comparingInt(Step::sequence))
            .orElse(null);

    Map<String, Object> ruleContext = new LinkedHashMap<>(instance.getContextJson());
    ruleContext.put("workflowKey", instance.getWorkflowKey());
    ruleContext.put("entityType", instance.getEntityType());
    List<String> matched = rules.evaluate(scope, ruleContext);
    String ruleMatched = matched.isEmpty() ? null : String.join(",", matched);

    if (matched.contains("ROUTE_COMPLETE")
        || matched.contains("ROUTE_ACCOUNTANT_COMPLETE")
        || next == null
        || isTerminalStep(next)) {
      finish(instance, "COMPLETED", now);
      appendLog(
          instance,
          task.getId(),
          current.sequence(),
          next == null ? current.sequence() : next.sequence(),
          "APPROVED",
          scope,
          remarks == null ? "Approved — workflow completed" : remarks,
          ruleMatched,
          Map.of("matchedActions", matched));
      if (!skipCallback) {
        invokeCallback(scope, instance, "APPROVE", remarks, true);
      }
      return toInstanceDto(instance, true);
    }

    if (matched.contains("ROUTE_PRINCIPAL")) {
      Step principal =
          steps.stream()
              .filter(s -> "PRINCIPAL".equalsIgnoreCase(s.assignRole()))
              .filter(s -> s.sequence() >= current.sequence())
              .min(Comparator.comparingInt(Step::sequence))
              .orElse(next);
      next = principal;
      ruleMatched = ruleMatched == null ? "ROUTE_PRINCIPAL" : ruleMatched;
    }

    WorkflowTaskEntity nextTask = openTask(instance, next, now);
    tasks.save(nextTask);
    instance.setCurrentStepSequence(next.sequence());
    instance.setCurrentStepName(next.name());
    instance.setAssigneeRole(next.assignRole());
    instance.setUpdatedAt(now);
    instances.save(instance);

    appendLog(
        instance,
        task.getId(),
        current.sequence(),
        next.sequence(),
        "STEP_APPROVED",
        scope,
        remarks == null ? "Approved step " + current.name() : remarks,
        ruleMatched,
        Map.of("nextRole", next.assignRole(), "matchedActions", matched));

    if (!skipCallback) {
      invokeCallback(scope, instance, "APPROVE", remarks, false);
    }
    return toInstanceDto(instance, true);
  }

  private Map<String, Object> reject(
      TenantScope scope,
      WorkflowInstanceEntity instance,
      WorkflowTaskEntity task,
      String remarks,
      boolean skipCallback) {
    Instant now = Instant.now();
    completeTask(task, "REJECT", remarks, scope, now);
    finish(instance, "REJECTED", now);
    appendLog(
        instance,
        task.getId(),
        task.getStepSequence(),
        task.getStepSequence(),
        "REJECTED",
        scope,
        remarks == null ? "Rejected" : remarks,
        null,
        Map.of());
    if (!skipCallback) {
      invokeCallback(scope, instance, "REJECT", remarks, true);
    }
    return toInstanceDto(instance, true);
  }

  private Map<String, Object> returnForCorrection(
      TenantScope scope,
      WorkflowInstanceEntity instance,
      WorkflowTaskEntity task,
      String remarks,
      boolean skipCallback) {
    Instant now = Instant.now();
    completeTask(task, "RETURN", remarks, scope, now);

    Map<String, Object> workflow =
        definitions.get(scope.organizationId(), instance.getWorkflowKey());
    List<Step> steps = parseSteps(workflow == null ? Map.of() : workflow);
    Step previous =
        steps.stream()
            .filter(s -> s.sequence() < task.getStepSequence())
            .filter(s -> !isTerminalStep(s))
            .max(Comparator.comparingInt(Step::sequence))
            .orElse(null);

    if (previous == null) {
      finish(instance, "RETURNED", now);
      appendLog(
          instance,
          task.getId(),
          task.getStepSequence(),
          task.getStepSequence(),
          "RETURNED",
          scope,
          remarks == null ? "Returned for correction" : remarks,
          null,
          Map.of());
    } else {
      WorkflowTaskEntity retry = openTask(instance, previous, now);
      tasks.save(retry);
      instance.setStatus("RUNNING");
      instance.setCurrentStepSequence(previous.sequence());
      instance.setCurrentStepName(previous.name());
      instance.setAssigneeRole(previous.assignRole());
      instance.setUpdatedAt(now);
      instances.save(instance);
      appendLog(
          instance,
          task.getId(),
          task.getStepSequence(),
          previous.sequence(),
          "RETURNED",
          scope,
          remarks == null ? "Returned for correction" : remarks,
          null,
          Map.of("returnedTo", previous.assignRole()));
    }
    if (!skipCallback) {
      invokeCallback(scope, instance, "RETURN", remarks, previous == null);
    }
    return toInstanceDto(instance, true);
  }

  private void invokeCallback(
      TenantScope scope,
      WorkflowInstanceEntity instance,
      String action,
      String remarks,
      boolean terminal) {
    if (instance.getCallbackUrl() == null || instance.getCallbackUrl().isBlank()) {
      return;
    }
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("action", action);
    payload.put("remarks", remarks);
    payload.put("terminal", terminal);
    payload.put("entityType", instance.getEntityType());
    payload.put("entityId", instance.getEntityId());
    payload.put("workflowKey", instance.getWorkflowKey());
    payload.put("instanceId", instance.getId().toString());
    payload.put("instanceStatus", instance.getStatus());
    // Domain-friendly aliases used by fee adjustments / desk status APIs.
    if ("REJECT".equals(action)) {
      payload.put("status", "REJECTED");
    } else if ("APPROVE".equals(action) && terminal) {
      payload.put("status", "APPROVED");
    } else if ("RETURN".equals(action)) {
      payload.put("status", "INFO_REQUESTED");
    } else {
      payload.put("status", "IN_PROGRESS");
    }
    callbacks.post(scope, instance.getCallbackUrl(), payload);
  }

  private Step applyConditionalRouting(
      TenantScope scope,
      String workflowKey,
      Step first,
      List<Step> steps,
      Map<String, Object> body) {
    Map<String, Object> ruleContext = new LinkedHashMap<>();
    Object context = body.get("context");
    if (context instanceof Map<?, ?> map) {
      map.forEach((k, v) -> ruleContext.put(String.valueOf(k), v));
    }
    if (body.get("concessionPercent") != null) {
      Map<String, Object> fees = new LinkedHashMap<>();
      fees.put("concessionPercent", body.get("concessionPercent"));
      ruleContext.put("fees", fees);
      ruleContext.put("concessionPercent", body.get("concessionPercent"));
    }
    ruleContext.put("workflowKey", workflowKey);
    List<String> matched = rules.evaluate(scope, ruleContext);
    if (matched.contains("ROUTE_PRINCIPAL")) {
      return steps.stream()
          .filter(s -> "PRINCIPAL".equalsIgnoreCase(s.assignRole()))
          .filter(s -> !isTerminalStep(s))
          .min(Comparator.comparingInt(Step::sequence))
          .map(s -> s.withRule("ROUTE_PRINCIPAL"))
          .orElse(first.withRule(String.join(",", matched)));
    }
    if (matched.contains("ROUTE_ACCOUNTANT") || matched.contains("ROUTE_ACCOUNTANT_COMPLETE")) {
      return steps.stream()
          .filter(s -> "ACCOUNTANT".equalsIgnoreCase(s.assignRole()) || "CASHIER".equalsIgnoreCase(s.assignRole()))
          .filter(s -> !isTerminalStep(s))
          .min(Comparator.comparingInt(Step::sequence))
          .map(s -> s.withRule(String.join(",", matched)))
          .orElse(first.withRule(String.join(",", matched)));
    }
    return matched.isEmpty() ? first : first.withRule(String.join(",", matched));
  }

  private WorkflowTaskEntity openTask(WorkflowInstanceEntity instance, Step step, Instant now) {
    WorkflowTaskEntity task = new WorkflowTaskEntity();
    task.setId(UUID.randomUUID());
    task.setInstanceId(instance.getId());
    task.setOrganizationId(instance.getOrganizationId());
    task.setStepSequence(step.sequence());
    task.setStepName(step.name());
    task.setAssigneeRole(step.assignRole());
    task.setStatus("PENDING");
    task.setCreatedAt(now);
    if (step.slaHours() > 0) {
      task.setSlaDueAt(now.plus(step.slaHours(), ChronoUnit.HOURS));
    }
    return task;
  }

  private void completeTask(
      WorkflowTaskEntity task, String decision, String remarks, TenantScope scope, Instant now) {
    task.setStatus("COMPLETED");
    task.setDecision(decision);
    task.setRemarks(remarks);
    task.setDecidedAt(now);
    task.setDecidedBy(scope.userId());
    tasks.save(task);
  }

  private void finish(WorkflowInstanceEntity instance, String status, Instant now) {
    instance.setStatus(status);
    instance.setCompletedAt(now);
    instance.setUpdatedAt(now);
    if ("COMPLETED".equals(status) || "REJECTED".equals(status) || "RETURNED".equals(status)) {
      instance.setAssigneeRole("SYSTEM");
    }
    instances.save(instance);
  }

  private void appendLog(
      WorkflowInstanceEntity instance,
      UUID taskId,
      Integer from,
      Integer to,
      String action,
      TenantScope scope,
      String remarks,
      String ruleMatched,
      Map<String, Object> payload) {
    WorkflowTransitionLogEntity log = new WorkflowTransitionLogEntity();
    log.setInstanceId(instance.getId());
    log.setOrganizationId(instance.getOrganizationId());
    log.setTaskId(taskId);
    log.setFromStepSequence(from);
    log.setToStepSequence(to);
    log.setAction(action);
    log.setActorUserId(scope.userId());
    log.setActorRole(scope.roleCode());
    log.setRemarks(remarks);
    log.setRuleMatched(ruleMatched);
    log.setPayload(payload == null ? Map.of() : payload);
    log.setCreatedAt(Instant.now());
    logs.save(log);
  }

  private void requireCanDecide(TenantScope scope, WorkflowTaskEntity task) {
    String role = upper(scope.roleCode());
    if (ELEVATED.contains(role)) {
      return;
    }
    if (role.equalsIgnoreCase(task.getAssigneeRole())) {
      return;
    }
    throw new WorkflowException(
        "FORBIDDEN", "Task is assigned to " + task.getAssigneeRole() + ", not " + role);
  }

  private static String escalateRole(String current) {
    String role = upper(current);
    return switch (role) {
      case "TEACHER", "CASHIER", "RECEPTION", "COORDINATOR", "PAYROLL_STAFF", "LIBRARY_STAFF",
              "HOSTEL_STAFF", "TRANSPORT_STAFF", "EXAM_COORDINATOR" ->
          "PRINCIPAL";
      case "ACCOUNTANT", "LIBRARIAN", "WARDEN", "TRANSPORT_MANAGER", "HR" -> "PRINCIPAL";
      case "PRINCIPAL" -> "MANAGEMENT";
      default -> "PRINCIPAL";
    };
  }

  @SuppressWarnings("unchecked")
  private List<Step> parseSteps(Map<String, Object> workflow) {
    Object raw = workflow.get("steps");
    if (!(raw instanceof List<?> list)) {
      return List.of();
    }
    List<Step> steps = new ArrayList<>();
    for (Object item : list) {
      if (!(item instanceof Map<?, ?> map)) {
        continue;
      }
      Map<String, Object> m = (Map<String, Object>) map;
      int seq = intVal(m.get("sequence"), steps.size() + 1);
      String name = text(m.get("name"), "Step " + seq);
      String role = text(m.get("assignRole"), "PRINCIPAL");
      int sla = intVal(m.get("slaHours"), 24);
      steps.add(new Step(seq, name, role, sla, null));
    }
    steps.sort(Comparator.comparingInt(Step::sequence));
    return steps;
  }

  private boolean isTerminalStep(Step step) {
    return "SYSTEM".equalsIgnoreCase(step.assignRole())
        || "Completed".equalsIgnoreCase(step.name())
        || "COMPLETE".equalsIgnoreCase(step.name());
  }

  private Map<String, Object> toInstanceDto(WorkflowInstanceEntity e, boolean includeTasks) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", e.getId().toString());
    dto.put("organizationId", e.getOrganizationId());
    dto.put("branchId", e.getBranchId());
    dto.put("academicSessionId", e.getAcademicSessionId());
    dto.put("workflowKey", e.getWorkflowKey());
    dto.put("entityType", e.getEntityType());
    dto.put("entityId", e.getEntityId());
    dto.put("title", e.getTitle());
    dto.put("status", e.getStatus());
    dto.put("currentStepSequence", e.getCurrentStepSequence());
    dto.put("currentStepName", e.getCurrentStepName());
    dto.put("assigneeRole", e.getAssigneeRole());
    dto.put("context", e.getContextJson());
    dto.put("callbackUrl", e.getCallbackUrl());
    dto.put("startedBy", e.getStartedBy());
    dto.put("startedAt", e.getStartedAt() == null ? null : e.getStartedAt().toString());
    dto.put("completedAt", e.getCompletedAt() == null ? null : e.getCompletedAt().toString());
    dto.put("updatedAt", e.getUpdatedAt() == null ? null : e.getUpdatedAt().toString());
    if (includeTasks) {
      dto.put(
          "tasks",
          tasks.findByInstanceIdOrderByStepSequenceAscCreatedAtAsc(e.getId()).stream()
              .map(this::toTaskDto)
              .toList());
      dto.put("history", historyUnsafe(e.getId()));
    }
    return dto;
  }

  private List<Map<String, Object>> historyUnsafe(UUID instanceId) {
    return logs.findByInstanceIdOrderByCreatedAtAsc(instanceId).stream().map(this::toLogDto).toList();
  }

  private Map<String, Object> toInboxDto(WorkflowTaskEntity task, WorkflowInstanceEntity instance) {
    Map<String, Object> dto = toTaskDto(task);
    dto.put("instanceId", instance.getId().toString());
    dto.put("workflowKey", instance.getWorkflowKey());
    dto.put("entityType", instance.getEntityType());
    dto.put("entityId", instance.getEntityId());
    dto.put("title", instance.getTitle());
    dto.put("instanceStatus", instance.getStatus());
    dto.put("context", instance.getContextJson());
    dto.put("callbackUrl", instance.getCallbackUrl());
    boolean overdue =
        task.getSlaDueAt() != null
            && task.getSlaDueAt().isBefore(Instant.now())
            && ("PENDING".equals(task.getStatus()) || "ESCALATED".equals(task.getStatus()));
    dto.put("overdue", overdue);
    return dto;
  }

  private Map<String, Object> toTaskDto(WorkflowTaskEntity t) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", t.getId().toString());
    dto.put("instanceId", t.getInstanceId().toString());
    dto.put("stepSequence", t.getStepSequence());
    dto.put("stepName", t.getStepName());
    dto.put("assigneeRole", t.getAssigneeRole());
    dto.put("status", t.getStatus());
    dto.put("decision", t.getDecision());
    dto.put("remarks", t.getRemarks());
    dto.put("slaDueAt", t.getSlaDueAt() == null ? null : t.getSlaDueAt().toString());
    dto.put("escalatedAt", t.getEscalatedAt() == null ? null : t.getEscalatedAt().toString());
    dto.put("escalatedToRole", t.getEscalatedToRole());
    dto.put("createdAt", t.getCreatedAt() == null ? null : t.getCreatedAt().toString());
    dto.put("decidedAt", t.getDecidedAt() == null ? null : t.getDecidedAt().toString());
    dto.put("decidedBy", t.getDecidedBy());
    return dto;
  }

  private Map<String, Object> toLogDto(WorkflowTransitionLogEntity e) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", e.getId());
    dto.put("instanceId", e.getInstanceId().toString());
    dto.put("taskId", e.getTaskId() == null ? null : e.getTaskId().toString());
    dto.put("fromStepSequence", e.getFromStepSequence());
    dto.put("toStepSequence", e.getToStepSequence());
    dto.put("action", e.getAction());
    dto.put("actorUserId", e.getActorUserId());
    dto.put("actorRole", e.getActorRole());
    dto.put("remarks", e.getRemarks());
    dto.put("ruleMatched", e.getRuleMatched());
    dto.put("payload", e.getPayload());
    dto.put("createdAt", e.getCreatedAt() == null ? null : e.getCreatedAt().toString());
    return dto;
  }

  private static String required(Object v, String field) {
    String s = text(v, null);
    if (s == null) {
      throw new WorkflowException("VALIDATION", field + " is required");
    }
    return s;
  }

  private static String text(Object v, String fallback) {
    if (v == null) {
      return fallback;
    }
    String s = String.valueOf(v).trim();
    return s.isEmpty() || "null".equalsIgnoreCase(s) ? fallback : s;
  }

  private static int intVal(Object v, int fallback) {
    if (v == null) {
      return fallback;
    }
    try {
      return Integer.parseInt(String.valueOf(v));
    } catch (NumberFormatException ex) {
      return fallback;
    }
  }

  private static String upper(String s) {
    return s == null ? "" : s.trim().toUpperCase(Locale.ROOT);
  }

  private record Step(int sequence, String name, String assignRole, int slaHours, String ruleMatched) {
    Step withRule(String rule) {
      return new Step(sequence, name, assignRole, slaHours, rule);
    }
  }
}
