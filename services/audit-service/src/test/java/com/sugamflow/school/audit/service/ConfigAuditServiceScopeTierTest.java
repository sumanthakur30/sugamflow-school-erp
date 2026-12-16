package com.sugamflow.school.audit.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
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

/** Settings Centre S7: MODULE_SETTINGS rollback restores the row the change actually touched. */
class ConfigAuditServiceScopeTierTest {

  private ConfigChangeAuditRepository repo;
  private ConfigEngineClient engines;
  private ConfigAuditService service;

  @BeforeEach
  void setUp() {
    repo = mock(ConfigChangeAuditRepository.class);
    engines = mock(ConfigEngineClient.class);
    service = new ConfigAuditService(repo, engines);
    TenantContext.set(new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of()));
    when(engines.isFeatureEnabled(any(), eq(ConfigAuditService.FEATURE_AUDIT_LOGS))).thenReturn(true);
    when(repo.save(any())).thenAnswer(inv -> inv.getArgument(0));
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void orgTierChangeIsRestoredAtTheOrgRowNotTheViewedCampus() {
    stub(
        record(
            Map.of("a", 1),
            Map.of("a", 2),
            marks("ORG", null, null, true),
            marks("ORG", null, null, true)));

    service.rollback("chg-1", "admin", "undo");

    ArgumentCaptor<TenantScope> at = ArgumentCaptor.forClass(TenantScope.class);
    ArgumentCaptor<Map<String, Object>> body = ArgumentCaptor.forClass(Map.class);
    verify(engines)
        .restoreModuleSettingsAtTier(at.capture(), eq("fee"), body.capture(), eq("ORG"));
    assertNull(at.getValue().branchId());
    assertNull(at.getValue().academicSessionId());
    assertEquals("demo-school", at.getValue().organizationId());
    assertEquals(Map.of("a", 1), body.getValue().get("settings"));
    assertFalse(body.getValue().keySet().stream().anyMatch(k -> k.startsWith("scope")));
    verify(engines, never()).restoreModuleSettings(any(), anyString(), any());
  }

  @Test
  void campusTierChangeIsRestoredAtTheRecordedCampus() {
    stub(
        record(
            Map.of("a", 1),
            Map.of("a", 2),
            marks("CAMPUS", "north", null, true),
            marks("CAMPUS", "north", null, true)));

    service.rollback("chg-1", "admin", "undo");

    ArgumentCaptor<TenantScope> at = ArgumentCaptor.forClass(TenantScope.class);
    verify(engines).restoreModuleSettingsAtTier(at.capture(), eq("fee"), any(), eq("CAMPUS"));
    assertEquals("north", at.getValue().branchId());
    assertNull(at.getValue().academicSessionId());
  }

  @Test
  void aChangeThatCreatedTheRowIsRolledBackByDeletingIt() {
    stub(
        record(
            Map.of("a", 1),
            Map.of("a", 2),
            marks("CAMPUS", "main", null, false),
            marks("CAMPUS", "main", null, true)));

    service.rollback("chg-1", "admin", "undo");

    verify(engines).deleteModuleOverride(any(TenantScope.class), eq("fee"), eq("CAMPUS"));
    verify(engines, never()).restoreModuleSettingsAtTier(any(), anyString(), any(), anyString());
    verify(engines, never()).restoreModuleSettings(any(), anyString(), any());
  }

  @Test
  void recordsWithoutMarkersKeepTheOriginalRestoreAtTheCallersScope() {
    stub(record(Map.of("a", 1), Map.of("a", 2), null, null));

    service.rollback("chg-1", "admin", "undo");

    verify(engines).restoreModuleSettings(any(TenantScope.class), eq("fee"), any());
    verify(engines, never()).restoreModuleSettingsAtTier(any(), anyString(), any(), anyString());
    verify(engines, never()).deleteModuleOverride(any(), anyString(), anyString());
  }

  private void stub(ConfigChangeAuditEntity original) {
    when(repo.findById("chg-1")).thenReturn(Optional.of(original));
  }

  private static Map<String, Object> marks(String tier, String branch, String session, boolean existed) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("scopeTier", tier);
    m.put("scopeBranchId", branch);
    m.put("scopeSessionId", session);
    m.put("scopeRowExisted", existed);
    return m;
  }

  private static ConfigChangeAuditEntity record(
      Map<String, Object> oldSettings,
      Map<String, Object> newSettings,
      Map<String, Object> oldMarks,
      Map<String, Object> newMarks) {
    ConfigChangeAuditEntity e = new ConfigChangeAuditEntity();
    e.setId("chg-1");
    e.setOrganizationId("demo-school");
    e.setBranchId("main");
    e.setEntityType("MODULE_SETTINGS");
    e.setEntityKey("fee");
    e.setStatus("APPROVED");
    Map<String, Object> oldV = new LinkedHashMap<>();
    oldV.put("settings", oldSettings);
    if (oldMarks != null) {
      oldV.putAll(oldMarks);
    }
    Map<String, Object> newV = new LinkedHashMap<>();
    newV.put("settings", newSettings);
    if (newMarks != null) {
      newV.putAll(newMarks);
    }
    e.setOldValue(oldV);
    e.setNewValue(newV);
    e.setCreatedAt(Instant.now());
    return e;
  }
}
