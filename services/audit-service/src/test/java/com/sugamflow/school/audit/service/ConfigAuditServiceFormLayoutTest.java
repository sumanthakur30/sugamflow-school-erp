package com.sugamflow.school.audit.service;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.audit.integration.ConfigEngineClient;
import com.sugamflow.school.audit.persistence.entity.ConfigChangeAuditEntity;
import com.sugamflow.school.audit.persistence.repo.ConfigChangeAuditRepository;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/** Form Layout Phase 8 — FORM_LAYOUT_CONFIG rollback applies via ConfigEngineClient. */
class ConfigAuditServiceFormLayoutTest {

  private ConfigChangeAuditRepository repo;
  private ConfigEngineClient engines;
  private ConfigAuditService service;

  @BeforeEach
  void setUp() {
    repo = mock(ConfigChangeAuditRepository.class);
    engines = mock(ConfigEngineClient.class);
    service = new ConfigAuditService(repo, engines);
    TenantContext.set(
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of()));
    when(engines.isFeatureEnabled(any(), eq(ConfigAuditService.FEATURE_AUDIT_LOGS)))
        .thenReturn(true);
    when(repo.save(any())).thenAnswer(inv -> inv.getArgument(0));
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void entityTypesIncludeFormLayoutConfig() {
    assertTrue(ConfigAuditService.ENTITY_TYPES.contains("FORM_LAYOUT_CONFIG"));
  }

  @Test
  void rollbackAppliesFormLayoutRestore() {
    ConfigChangeAuditEntity original = new ConfigChangeAuditEntity();
    original.setId("chg-1");
    original.setOrganizationId("demo-school");
    original.setBranchId("main");
    original.setEntityType("FORM_LAYOUT_CONFIG");
    original.setEntityKey("students.admit|SCHOOL|-|-");
    original.setStatus("APPROVED");
    Map<String, Object> oldValue = new LinkedHashMap<>();
    oldValue.put("layoutMode", "TABS");
    oldValue.put("tabs", java.util.List.of(Map.of("key", "student", "label", "Learner")));
    oldValue.put("locked", false);
    original.setOldValue(oldValue);
    original.setNewValue(Map.of("layoutMode", "SINGLE"));
    original.setCreatedAt(Instant.now());
    when(repo.findById("chg-1")).thenReturn(Optional.of(original));

    service.rollback("chg-1", "admin", "undo layout");

    ArgumentCaptor<Map<String, Object>> snap = ArgumentCaptor.forClass(Map.class);
    verify(engines)
        .restoreFormLayoutConfig(
            any(TenantScope.class), eq("students.admit|SCHOOL|-|-"), snap.capture());
    assertTrue(snap.getValue().containsKey("layoutMode"));
  }

  @Test
  void rollbackClearedSnapshotDeletesOverride() {
    ConfigChangeAuditEntity original = new ConfigChangeAuditEntity();
    original.setId("chg-2");
    original.setOrganizationId("demo-school");
    original.setEntityType("FORM_LAYOUT_CONFIG");
    original.setEntityKey("admission_form|CAMPUS|main|-");
    original.setStatus("PENDING_APPROVAL");
    Map<String, Object> oldValue = new LinkedHashMap<>();
    oldValue.put("cleared", true);
    oldValue.put("formKey", "admission_form");
    original.setOldValue(oldValue);
    original.setNewValue(Map.of("layoutMode", "TABS"));
    original.setCreatedAt(Instant.now());
    when(repo.findById("chg-2")).thenReturn(Optional.of(original));

    service.rollback("chg-2", "admin", null);

    verify(engines)
        .restoreFormLayoutConfig(
            any(TenantScope.class), eq("admission_form|CAMPUS|main|-"), eq(oldValue));
  }
}
