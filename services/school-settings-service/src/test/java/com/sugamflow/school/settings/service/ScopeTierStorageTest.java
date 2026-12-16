package com.sugamflow.school.settings.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sugamflow.school.settings.integration.SubscriptionClient;
import com.sugamflow.school.settings.model.DisableMode;
import com.sugamflow.school.settings.model.ModulePeek;
import com.sugamflow.school.settings.model.ModuleSettings;
import com.sugamflow.school.settings.model.ScopeTier;
import com.sugamflow.school.settings.persistence.entity.ModuleSettingsEntity;
import com.sugamflow.school.settings.persistence.repo.AiSettingsRepository;
import com.sugamflow.school.settings.persistence.repo.DesignThemeRepository;
import com.sugamflow.school.settings.persistence.repo.LocalizationSettingsRepository;
import com.sugamflow.school.settings.persistence.repo.MenuConfigRepository;
import com.sugamflow.school.settings.persistence.repo.ModuleSettingsRepository;
import com.sugamflow.school.settings.persistence.repo.RoleDashboardRepository;
import com.sugamflow.school.settings.persistence.repo.UiScreenConfigRepository;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/** Settings Centre S7: tier-aware reads and writes on top of the existing three-tier model. */
class ScopeTierStorageTest {

  private ModuleSettingsRepository repo;
  private SettingsConfigService service;

  @BeforeEach
  void setUp() {
    repo = mock(ModuleSettingsRepository.class);
    when(repo.save(any(ModuleSettingsEntity.class))).thenAnswer(inv -> inv.getArgument(0));
    service =
        new SettingsConfigService(
            mock(DesignThemeRepository.class),
            repo,
            mock(MenuConfigRepository.class),
            mock(LocalizationSettingsRepository.class),
            mock(UiScreenConfigRepository.class),
            mock(AiSettingsRepository.class),
            mock(RoleDashboardRepository.class),
            mock(SubscriptionClient.class),
            new ObjectMapper());
  }

  @Test
  void parseDefaultsToSessionAndAcceptsBranchAlias() {
    assertEquals(ScopeTier.SESSION, ScopeTier.parse(null));
    assertEquals(ScopeTier.SESSION, ScopeTier.parse("  "));
    assertEquals(ScopeTier.CAMPUS, ScopeTier.parse("campus"));
    assertEquals(ScopeTier.CAMPUS, ScopeTier.parse("BRANCH"));
    assertEquals(ScopeTier.ORG, ScopeTier.parse("org"));
    assertEquals("BRANCH", ScopeTier.CAMPUS.resolvedFromName());
  }

  @Test
  void peekReportsWhichTiersHoldARowAndNeverWrites() {
    ModuleSettingsEntity org = entity("fee", null, null, Map.of("defaultCurrency", "USD"));
    ModuleSettingsEntity campus = entity("fee", "main", null, Map.of("defaultCurrency", "INR"));
    when(repo.findInheritanceCandidates(eq("demo"), eq("main"), eq("2025-26"), eq("fee")))
        .thenReturn(List.of(org, campus));
    when(repo.findInheritanceCandidatesWithoutSession(eq("demo"), eq("main"), eq("fee")))
        .thenReturn(List.of(org, campus));
    when(repo.findInheritanceCandidatesWithoutSession(eq("demo"), eq(null), eq("fee")))
        .thenReturn(List.of(org));

    ModulePeek peek = service.peekModule("fee", "demo", "main", "2025-26");

    assertEquals("BRANCH", peek.effective().getResolvedFrom());
    assertEquals("INR", peek.effective().getSettings().get("defaultCurrency"));
    assertEquals(3, peek.tiers().size());
    assertFalse(row(peek, "SESSION").exists());
    assertTrue(row(peek, "CAMPUS").exists());
    assertTrue(row(peek, "ORG").exists());
    verify(repo, never()).save(any());
  }

  @Test
  void peekOnAnEmptyModuleReturnsDefaultsWithoutSeeding() {
    when(repo.findInheritanceCandidates(any(), any(), any(), any())).thenReturn(List.of());

    ModulePeek peek = service.peekModule("exam", "demo", "main", "2025-26");

    assertEquals("DEFAULT", peek.effective().getResolvedFrom());
    assertTrue(peek.tiers().stream().noneMatch(ModulePeek.TierRow::exists));
    verify(repo, never()).save(any());
  }

  @Test
  void getModuleStillSeedsDefaultsExactlyAsBefore() {
    when(repo.findInheritanceCandidates(any(), any(), any(), any())).thenReturn(List.of());
    ArgumentCaptor<ModuleSettingsEntity> saved = ArgumentCaptor.forClass(ModuleSettingsEntity.class);
    when(repo.save(saved.capture())).thenAnswer(inv -> inv.getArgument(0));

    ModuleSettings ms = service.getModule("exam", "demo", "main", "2025-26");

    assertEquals("main", saved.getValue().getBranchId());
    assertEquals("2025-26", saved.getValue().getAcademicSessionId());
    assertEquals(DisableMode.HIDE_NAV_READ_HISTORY.name(), saved.getValue().getDisableMode());
    assertEquals(true, ms.getSettings().get("enabled"));
  }

  @Test
  void peekWithoutCampusOrSessionMarksNarrowerTiersUnavailable() {
    when(repo.findInheritanceCandidatesWithoutSession(any(), any(), any())).thenReturn(List.of());

    ModulePeek peek = service.peekModule("fee", "demo", null, null);

    assertFalse(row(peek, "SESSION").available());
    assertFalse(row(peek, "CAMPUS").available());
    assertTrue(row(peek, "ORG").available());
  }

  @Test
  void saveExactAtCampusTierDoesNotTouchAnExistingSessionRow() {
    ModuleSettingsEntity sessionRow =
        entity("fee", "main", "2025-26", Map.of("defaultCurrency", "EUR"));
    when(repo.findInheritanceCandidatesWithoutSession(eq("demo"), eq("main"), eq("fee")))
        .thenReturn(List.of());
    ArgumentCaptor<ModuleSettingsEntity> saved = ArgumentCaptor.forClass(ModuleSettingsEntity.class);
    when(repo.save(saved.capture())).thenAnswer(inv -> inv.getArgument(0));

    ModuleSettings body = new ModuleSettings("fee", "demo", "main");
    body.setSettings(Map.of("defaultCurrency", "INR"));
    ModuleSettings out = service.saveModuleExact(body);

    assertNull(saved.getValue().getAcademicSessionId());
    assertEquals("main", saved.getValue().getBranchId());
    assertEquals("BRANCH", out.getResolvedFrom());
    assertEquals("EUR", sessionRow.getPayload().get("defaultCurrency"));
    verify(repo, never()).findByOrganizationIdAndBranchIdAndModuleKey(any(), any(), any());
  }

  @Test
  void saveExactAtOrgTierWritesTheOrgRowOnly() {
    when(repo.findInheritanceCandidatesWithoutSession(eq("demo"), eq(null), eq("fee")))
        .thenReturn(List.of());
    ArgumentCaptor<ModuleSettingsEntity> saved = ArgumentCaptor.forClass(ModuleSettingsEntity.class);
    when(repo.save(saved.capture())).thenAnswer(inv -> inv.getArgument(0));

    ModuleSettings body = new ModuleSettings("fee", "demo", null);
    body.setSettings(Map.of("defaultCurrency", "INR"));
    ModuleSettings out = service.saveModuleExact(body);

    assertNull(saved.getValue().getBranchId());
    assertNull(saved.getValue().getAcademicSessionId());
    assertEquals("ORG", out.getResolvedFrom());
  }

  @Test
  void deleteTierRowRemovesOnlyTheExactRow() {
    ModuleSettingsEntity org = entity("fee", null, null, Map.of());
    ModuleSettingsEntity campus = entity("fee", "main", null, Map.of());
    when(repo.findInheritanceCandidatesWithoutSession(eq("demo"), eq("main"), eq("fee")))
        .thenReturn(List.of(org, campus));

    assertTrue(service.deleteTierRow("fee", "demo", "main", null));
    verify(repo).delete(campus);
    verify(repo, never()).delete(org);
  }

  @Test
  void deleteTierRowReportsFalseWhenNothingStored() {
    when(repo.findInheritanceCandidatesWithoutSession(any(), any(), any())).thenReturn(List.of());
    assertFalse(service.deleteTierRow("fee", "demo", "main", null));
    verify(repo, never()).delete(any());
  }

  private static ModulePeek.TierRow row(ModulePeek peek, String tier) {
    return peek.tiers().stream().filter(r -> r.tier().equals(tier)).findFirst().orElseThrow();
  }

  private static ModuleSettingsEntity entity(
      String key, String branch, String session, Map<String, Object> payload) {
    ModuleSettingsEntity e = new ModuleSettingsEntity();
    e.setOrganizationId("demo");
    e.setBranchId(branch);
    e.setAcademicSessionId(session);
    e.setModuleKey(key);
    e.setPayload(payload);
    e.setDisableMode(DisableMode.HIDE_NAV_READ_HISTORY.name());
    return e;
  }
}
