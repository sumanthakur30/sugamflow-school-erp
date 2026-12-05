package com.sugamflow.school.workflow.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mockito;

class WorkflowRuntimeServiceTest {

  private WorkflowDefinitionService definitions;
  private WorkflowInstanceRepository instances;
  private WorkflowTaskRepository tasks;
  private WorkflowTransitionLogRepository logs;
  private RuleEngineClient rules;
  private DomainCallbackClient callbacks;
  private WorkflowRuntimeService runtime;

  private final Map<UUID, WorkflowInstanceEntity> instanceStore = new ConcurrentHashMap<>();
  private final Map<UUID, WorkflowTaskEntity> taskStore = new ConcurrentHashMap<>();
  private final List<WorkflowTransitionLogEntity> logStore = new ArrayList<>();

  @BeforeEach
  void setUp() {
    definitions = Mockito.mock(WorkflowDefinitionService.class);
    instances = Mockito.mock(WorkflowInstanceRepository.class);
    tasks = Mockito.mock(WorkflowTaskRepository.class);
    logs = Mockito.mock(WorkflowTransitionLogRepository.class);
    rules = Mockito.mock(RuleEngineClient.class);
    callbacks = Mockito.mock(DomainCallbackClient.class);
    runtime =
        new WorkflowRuntimeService(definitions, instances, tasks, logs, rules, callbacks);

    when(definitions.get(anyString(), eq("fee_concession"))).thenReturn(feeConcessionDef());
    when(rules.evaluate(any(), anyMap())).thenReturn(List.of());
    when(instances.save(any()))
        .thenAnswer(
            inv -> {
              WorkflowInstanceEntity e = inv.getArgument(0);
              instanceStore.put(e.getId(), e);
              return e;
            });
    when(tasks.save(any()))
        .thenAnswer(
            inv -> {
              WorkflowTaskEntity e = inv.getArgument(0);
              taskStore.put(e.getId(), e);
              return e;
            });
    when(logs.save(any()))
        .thenAnswer(
            inv -> {
              WorkflowTransitionLogEntity e = inv.getArgument(0);
              if (e.getId() == null) {
                e.setId((long) (logStore.size() + 1));
              }
              logStore.add(e);
              return e;
            });
    when(instances.findByIdAndOrganizationId(any(), anyString()))
        .thenAnswer(
            inv -> Optional.ofNullable(instanceStore.get(inv.getArgument(0))));
    when(tasks.findByIdAndOrganizationId(any(), anyString()))
        .thenAnswer(inv -> Optional.ofNullable(taskStore.get(inv.getArgument(0))));
    when(tasks.findByInstanceIdOrderByStepSequenceAscCreatedAtAsc(any()))
        .thenAnswer(
            inv ->
                taskStore.values().stream()
                    .filter(t -> t.getInstanceId().equals(inv.getArgument(0)))
                    .toList());
    when(logs.findByInstanceIdOrderByCreatedAtAsc(any()))
        .thenAnswer(
            inv ->
                logStore.stream()
                    .filter(l -> l.getInstanceId().equals(inv.getArgument(0)))
                    .toList());
    when(instances
            .findFirstByOrganizationIdAndEntityTypeAndEntityIdAndWorkflowKeyAndStatusOrderByStartedAtDesc(
                anyString(), anyString(), anyString(), anyString(), anyString()))
        .thenReturn(Optional.empty());
    when(tasks.findFirstByInstanceIdAndStatusOrderByCreatedAtDesc(any(), anyString()))
        .thenAnswer(
            inv ->
                taskStore.values().stream()
                    .filter(
                        t ->
                            t.getInstanceId().equals(inv.getArgument(0))
                                && inv.getArgument(1).equals(t.getStatus()))
                    .findFirst());

    TenantContext.set(new TenantScope("demo-school", "main", "2025-26", "u1", "ACCOUNTANT"));
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void startCreatesPendingTaskWithSla() {
    Map<String, Object> started =
        runtime.start(
            Map.of(
                "workflowKey",
                "fee_concession",
                "entityType",
                "FEE_ADJUSTMENT",
                "entityId",
                "adj-1",
                "title",
                "Concession 10%",
                "context",
                Map.of("fees", Map.of("concessionPercent", 10))));

    assertEquals("RUNNING", started.get("status"));
    assertEquals("ACCOUNTANT", started.get("assigneeRole"));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> taskRows = (List<Map<String, Object>>) started.get("tasks");
    assertEquals(1, taskRows.size());
    assertEquals("PENDING", taskRows.get(0).get("status"));
    assertNotNull(taskRows.get(0).get("slaDueAt"));
  }

  @Test
  void approveRejectReturnAndConditionalPrincipalRoute() {
    when(rules.evaluate(any(), anyMap())).thenReturn(List.of("ROUTE_PRINCIPAL"));
    Map<String, Object> started =
        runtime.start(
            Map.of(
                "workflowKey",
                "fee_concession",
                "entityType",
                "FEE_ADJUSTMENT",
                "entityId",
                "adj-2",
                "title",
                "Concession 30%",
                "concessionPercent",
                30,
                "context",
                Map.of("fees", Map.of("concessionPercent", 30))));
    // start-time routing already sent first task to PRINCIPAL
    assertEquals("PRINCIPAL", started.get("assigneeRole"));

    TenantContext.set(new TenantScope("demo-school", "main", "2025-26", "principal-1", "PRINCIPAL"));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> startTasks = (List<Map<String, Object>>) started.get("tasks");
    UUID taskId = UUID.fromString(String.valueOf(startTasks.get(0).get("id")));

    // Return for correction then re-open accountant step.
    when(rules.evaluate(any(), anyMap())).thenReturn(List.of());
    Map<String, Object> returned =
        runtime.decideTask(taskId, Map.of("action", "RETURN", "remarks", "Need documents"));
    assertEquals("RUNNING", returned.get("status"));
    assertEquals("ACCOUNTANT", returned.get("assigneeRole"));

    UUID accountantTask =
        taskStore.values().stream()
            .filter(t -> "PENDING".equals(t.getStatus()))
            .findFirst()
            .orElseThrow()
            .getId();
    TenantContext.set(new TenantScope("demo-school", "main", "2025-26", "acc-1", "ACCOUNTANT"));
    when(rules.evaluate(any(), anyMap())).thenReturn(List.of("ROUTE_PRINCIPAL"));
    Map<String, Object> advanced =
        runtime.decideTask(
            accountantTask, Map.of("action", "APPROVE", "remarks", "Send to principal"));
    assertEquals("RUNNING", advanced.get("status"));
    assertEquals("PRINCIPAL", advanced.get("assigneeRole"));

    UUID principalTask =
        taskStore.values().stream()
            .filter(t -> "PENDING".equals(t.getStatus()) && "PRINCIPAL".equals(t.getAssigneeRole()))
            .findFirst()
            .orElseThrow()
            .getId();
    TenantContext.set(new TenantScope("demo-school", "main", "2025-26", "principal-1", "PRINCIPAL"));
    when(rules.evaluate(any(), anyMap())).thenReturn(List.of("ROUTE_COMPLETE"));
    Map<String, Object> done =
        runtime.decideTask(principalTask, Map.of("action", "APPROVE", "remarks", "OK"));
    assertEquals("COMPLETED", done.get("status"));

    // Reject path on a fresh instance
    when(rules.evaluate(any(), anyMap())).thenReturn(List.of());
    TenantContext.set(new TenantScope("demo-school", "main", "2025-26", "acc-2", "ACCOUNTANT"));
    Map<String, Object> other =
        runtime.start(
            Map.of(
                "workflowKey",
                "fee_concession",
                "entityType",
                "FEE_ADJUSTMENT",
                "entityId",
                "adj-3",
                "title",
                "Reject me"));
    UUID rejectTask =
        UUID.fromString(
            String.valueOf(((Map<?, ?>) ((List<?>) other.get("tasks")).get(0)).get("id")));
    Map<String, Object> rejected =
        runtime.decideTask(rejectTask, Map.of("action", "REJECT", "remarks", "No"));
    assertEquals("REJECTED", rejected.get("status"));
    assertTrue(logStore.stream().anyMatch(l -> "REJECTED".equals(l.getAction())));
  }

  @Test
  void escalateDueMarksOverdueTasks() {
    Map<String, Object> started =
        runtime.start(
            Map.of(
                "workflowKey",
                "fee_concession",
                "entityType",
                "FEE_ADJUSTMENT",
                "entityId",
                "adj-sla",
                "title",
                "SLA"));
    WorkflowTaskEntity task =
        taskStore.values().stream().filter(t -> "PENDING".equals(t.getStatus())).findFirst().orElseThrow();
    task.setSlaDueAt(Instant.now().minus(2, ChronoUnit.HOURS));
    when(tasks.findDueForEscalation(any())).thenReturn(List.of(task));
    when(instances.findById(task.getInstanceId()))
        .thenReturn(Optional.of(instanceStore.get(task.getInstanceId())));

    Map<String, Object> result = runtime.escalateDue();
    assertEquals(1, result.get("escalated"));
    assertEquals("ESCALATED", task.getStatus());
    assertEquals("PRINCIPAL", task.getAssigneeRole());
  }

  @Test
  void syncFromDomainSkipsCallback() {
    Map<String, Object> started =
        runtime.start(
            Map.of(
                "workflowKey",
                "fee_concession",
                "entityType",
                "FEE_ADJUSTMENT",
                "entityId",
                "adj-sync",
                "title",
                "Sync",
                "callbackUrl",
                "http://localhost:8190/api/fee/finance/adjustments/adj-sync/decision"));
    WorkflowInstanceEntity open = instanceStore.get(UUID.fromString(String.valueOf(started.get("id"))));
    when(instances
            .findFirstByOrganizationIdAndEntityTypeAndEntityIdAndWorkflowKeyAndStatusOrderByStartedAtDesc(
                anyString(), anyString(), anyString(), anyString(), eq("RUNNING")))
        .thenReturn(Optional.of(open));
    when(rules.evaluate(any(), anyMap())).thenReturn(List.of("ROUTE_ACCOUNTANT_COMPLETE"));
    Map<String, Object> synced =
        runtime.syncFromDomain(
            Map.of(
                "workflowKey",
                "fee_concession",
                "entityType",
                "FEE_ADJUSTMENT",
                "entityId",
                "adj-sync",
                "action",
                "APPROVE",
                "remarks",
                "from domain"));
    assertEquals(true, synced.get("synced"));
    verify(callbacks, never()).post(any(), anyString(), anyMap());
  }

  private static Map<String, Object> feeConcessionDef() {
    Map<String, Object> wf = new LinkedHashMap<>();
    wf.put("workflowKey", "fee_concession");
    wf.put(
        "steps",
        List.of(
            step(1, "Accountant review", "ACCOUNTANT", 24),
            step(2, "Principal", "PRINCIPAL", 48),
            step(3, "Completed", "SYSTEM", 0)));
    return wf;
  }

  private static Map<String, Object> step(int seq, String name, String role, int sla) {
    Map<String, Object> s = new LinkedHashMap<>();
    s.put("sequence", seq);
    s.put("name", name);
    s.put("assignRole", role);
    s.put("slaHours", sla);
    return s;
  }
}
