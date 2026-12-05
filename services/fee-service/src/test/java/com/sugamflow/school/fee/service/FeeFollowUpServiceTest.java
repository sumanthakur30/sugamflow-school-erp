package com.sugamflow.school.fee.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.fee.integration.NotificationDeliveryClient;
import com.sugamflow.school.fee.persistence.entity.FeeFollowUpTaskEntity;
import com.sugamflow.school.fee.persistence.repo.FeeFollowUpTaskRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class FeeFollowUpServiceTest {

  @Mock private FeeFollowUpTaskRepository repository;
  @Mock private NotificationDeliveryClient delivery;

  private FeeFollowUpService service;

  @BeforeEach
  void setUp() {
    TenantContext.set(new TenantScope("org", "main", "2025-26", "clerk", "ACCOUNTANT"));
    service = new FeeFollowUpService(repository, delivery);
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void listsOpenFollowUpTasks() {
    FeeFollowUpTaskEntity open = openTask("ADM-1", "Asha");
    when(repository.findTop200ByOrganizationIdAndStatusOrderByDueAtAscCreatedAtAsc("org", "OPEN"))
        .thenReturn(List.of(open));

    List<Map<String, Object>> rows = service.list("OPEN");

    assertEquals(1, rows.size());
    assertEquals(open.getId().toString(), rows.get(0).get("id"));
    assertEquals("OPEN", rows.get(0).get("status"));
    assertEquals("Asha", rows.get(0).get("studentName"));
    assertEquals("ADM-1", rows.get(0).get("admissionNo"));
    verifyNoInteractions(delivery);
  }

  @Test
  void contactWithoutRecipientMarksProgressAndDoesNotSend() {
    FeeFollowUpTaskEntity open = openTask("ADM-2", "Ravi");
    when(repository.findByIdAndOrganizationId(open.getId(), "org")).thenReturn(Optional.of(open));
    when(repository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

    Map<String, Object> result = service.act(open.getId(), Map.of("action", "CONTACT"));

    assertEquals("IN_PROGRESS", result.get("status"));
    assertNotNull(result.get("lastContactedAt"));
    verifyNoInteractions(delivery);
  }

  @Test
  void snoozeAndCloseHappyPath() {
    FeeFollowUpTaskEntity open = openTask("ADM-3", "Neha");
    when(repository.findByIdAndOrganizationId(open.getId(), "org")).thenReturn(Optional.of(open));
    when(repository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

    Map<String, Object> snoozed = service.act(open.getId(), Map.of("action", "SNOOZE", "days", 3));
    assertEquals("SNOOZED", snoozed.get("status"));
    assertNotNull(snoozed.get("snoozeUntil"));

    Map<String, Object> closed = service.act(open.getId(), Map.of("action", "CLOSE"));
    assertEquals("CLOSED", closed.get("status"));

    ArgumentCaptor<FeeFollowUpTaskEntity> captor =
        ArgumentCaptor.forClass(FeeFollowUpTaskEntity.class);
    verify(repository, org.mockito.Mockito.atLeast(2)).save(captor.capture());
    verifyNoInteractions(delivery);
  }

  private static FeeFollowUpTaskEntity openTask(String admissionNo, String name) {
    FeeFollowUpTaskEntity task = new FeeFollowUpTaskEntity();
    task.setId(UUID.randomUUID());
    task.setOrganizationId("org");
    task.setBranchId("main");
    task.setAcademicSessionId("2025-26");
    task.setStudentRef(admissionNo);
    task.setAdmissionNo(admissionNo);
    task.setStudentName(name);
    task.setClassSection("8-A");
    task.setAmount(new BigDecimal("5000"));
    task.setChannel("WHATSAPP");
    task.setStatus("OPEN");
    task.setDueAt(Instant.parse("2026-12-10T00:00:00Z"));
    task.setCreatedAt(Instant.parse("2026-12-01T00:00:00Z"));
    task.setUpdatedAt(Instant.parse("2026-12-01T00:00:00Z"));
    return task;
  }
}
