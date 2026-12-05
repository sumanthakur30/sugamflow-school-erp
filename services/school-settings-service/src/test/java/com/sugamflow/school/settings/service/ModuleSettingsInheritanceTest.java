package com.sugamflow.school.settings.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sugamflow.school.settings.integration.SubscriptionClient;
import com.sugamflow.school.settings.model.DisableMode;
import com.sugamflow.school.settings.model.ModuleSettings;
import com.sugamflow.school.settings.persistence.entity.ModuleSettingsEntity;
import com.sugamflow.school.settings.persistence.repo.AiSettingsRepository;
import com.sugamflow.school.settings.persistence.repo.DesignThemeRepository;
import com.sugamflow.school.settings.persistence.repo.LocalizationSettingsRepository;
import com.sugamflow.school.settings.persistence.repo.MenuConfigRepository;
import com.sugamflow.school.settings.persistence.repo.ModuleSettingsRepository;
import com.sugamflow.school.settings.persistence.repo.RoleDashboardRepository;
import com.sugamflow.school.settings.persistence.repo.UiScreenConfigRepository;
import com.sugamflow.school.settings.web.ModuleDisabledException;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class ModuleSettingsInheritanceTest {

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
  void resolvesSessionOverBranchOverOrg() {
    ModuleSettingsEntity org = entity("fee", null, null, Map.of("defaultCurrency", "USD"));
    ModuleSettingsEntity branch = entity("fee", "main", null, Map.of("defaultCurrency", "INR"));
    ModuleSettingsEntity session =
        entity("fee", "main", "2025-26", Map.of("defaultCurrency", "EUR", "gstEnabled", true));
    when(repo.findInheritanceCandidates(eq("demo"), eq("main"), eq("2025-26"), eq("fee")))
        .thenReturn(List.of(org, branch, session));

    ModuleSettings ms = service.getModule("fee", "demo", "main", "2025-26");
    assertEquals("SESSION", ms.getResolvedFrom());
    assertEquals("EUR", ms.getSettings().get("defaultCurrency"));
  }

  @Test
  void fallsBackToBranchWhenSessionMissing() {
    ModuleSettingsEntity branch = entity("fee", "main", null, Map.of("lateFeeEnabled", false));
    when(repo.findInheritanceCandidates(eq("demo"), eq("main"), eq("2025-26"), eq("fee")))
        .thenReturn(List.of(branch));

    ModuleSettings ms = service.getModule("fee", "demo", "main", "2025-26");
    assertEquals("BRANCH", ms.getResolvedFrom());
    assertEquals(false, ms.getSettings().get("lateFeeEnabled"));
  }

  @Test
  void assertModuleWritableBlocksHideNavMode() {
    ModuleSettingsEntity disabled =
        entity("library", "main", "2025-26", Map.of("enabled", false));
    disabled.setDisableMode(DisableMode.HIDE_NAV_READ_HISTORY.name());
    when(repo.findInheritanceCandidates(eq("demo"), eq("main"), eq("2025-26"), eq("library")))
        .thenReturn(List.of(disabled));

    ModuleDisabledException ex =
        assertThrows(
            ModuleDisabledException.class,
            () -> service.assertModuleWritable("library", "demo", "main", "2025-26"));
    assertEquals("library", ex.getModuleKey());
    assertEquals(DisableMode.HIDE_NAV_READ_HISTORY.name(), ex.getDisableMode());
  }

  @Test
  void savePersistsDisableModeAndSession() {
    when(repo.findByOrganizationIdAndBranchIdAndAcademicSessionIdAndModuleKey(
            eq("demo"), eq("main"), eq("2025-26"), eq("exam")))
        .thenReturn(Optional.empty());
    ArgumentCaptor<ModuleSettingsEntity> captor = ArgumentCaptor.forClass(ModuleSettingsEntity.class);
    when(repo.save(captor.capture())).thenAnswer(inv -> inv.getArgument(0));

    ModuleSettings body = new ModuleSettings("exam", "demo", "main");
    body.setAcademicSessionId("2025-26");
    body.setDisableMode(DisableMode.READ_ONLY.name());
    body.setSettings(Map.of("enabled", false, "defaultMaxMarks", 100));
    ModuleSettings saved = service.saveModule(body);

    assertEquals("2025-26", captor.getValue().getAcademicSessionId());
    assertEquals(DisableMode.READ_ONLY.name(), captor.getValue().getDisableMode());
    assertEquals("SESSION", saved.getResolvedFrom());
    assertTrue(saved.getDependencyWarnings().contains("lms"));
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
