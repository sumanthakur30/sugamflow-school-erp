package com.sugamflow.school.settings.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.integration.SubscriptionClient;
import com.sugamflow.school.settings.model.AcademicSessionOption;
import com.sugamflow.school.settings.model.UserNavPrefs;
import com.sugamflow.school.settings.persistence.entity.LocalizationSettingsEntity;
import com.sugamflow.school.settings.persistence.entity.UiScreenConfigEntity;
import com.sugamflow.school.settings.persistence.repo.AiSettingsRepository;
import com.sugamflow.school.settings.persistence.repo.DesignThemeRepository;
import com.sugamflow.school.settings.persistence.repo.LocalizationSettingsRepository;
import com.sugamflow.school.settings.persistence.repo.MenuConfigRepository;
import com.sugamflow.school.settings.persistence.repo.ModuleSettingsRepository;
import com.sugamflow.school.settings.persistence.repo.RoleDashboardRepository;
import com.sugamflow.school.settings.persistence.repo.UiScreenConfigRepository;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class UserNavPrefsServiceTest {

  private UiScreenConfigRepository uiScreens;
  private LocalizationSettingsRepository localization;
  private SettingsConfigService service;

  @BeforeEach
  void setUp() {
    uiScreens = mock(UiScreenConfigRepository.class);
    localization = mock(LocalizationSettingsRepository.class);
    service =
        new SettingsConfigService(
            mock(DesignThemeRepository.class),
            mock(ModuleSettingsRepository.class),
            mock(MenuConfigRepository.class),
            localization,
            uiScreens,
            mock(AiSettingsRepository.class),
            mock(RoleDashboardRepository.class),
            mock(SubscriptionClient.class),
            new ObjectMapper());
  }

  @Test
  void saveUserNavPrefsTrimsAndPersistsUnderUserKey() {
    when(uiScreens.findByOrganizationIdAndScreenKey("demo", "user-nav:clerk"))
        .thenReturn(Optional.empty());
    when(uiScreens.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

    UserNavPrefs body = new UserNavPrefs();
    body.setFavorites(
        List.of(
            "/a", "/b", "/c", "/d", "/e", "/f", "/g", "/h", "/i", "/j", "", "  "));
    body.setRecent(List.of("/r1", "/r1", "/r2"));

    UserNavPrefs saved = service.saveUserNavPrefs("demo", "clerk", body);
    assertEquals(8, saved.getFavorites().size());
    assertEquals("/c", saved.getFavorites().get(0));
    assertEquals(List.of("/r1", "/r2"), saved.getRecent());

    ArgumentCaptor<UiScreenConfigEntity> captor = ArgumentCaptor.forClass(UiScreenConfigEntity.class);
    verify(uiScreens).save(captor.capture());
    assertEquals("user-nav:clerk", captor.getValue().getScreenKey());
  }

  @Test
  void listAcademicSessionsFallsBackToRequestHeader() {
    when(localization.findByOrganizationIdAndBranchId(eq("demo"), any()))
        .thenReturn(Optional.empty());
    List<AcademicSessionOption> rows =
        service.listAcademicSessions(new TenantScope("demo", "main", "2025-26", "u1", "PRINCIPAL"));
    assertEquals(1, rows.size());
    assertEquals("2025-26", rows.get(0).getKey());
    assertTrue(rows.get(0).isCurrent());
  }

  @Test
  void listAcademicSessionsReadsCuratedLocalizationRows() {
    LocalizationSettingsEntity entity = new LocalizationSettingsEntity();
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put(
        "academicSessions",
        List.of(
            Map.of("key", "2024-25", "label", "2024-25"),
            Map.of("key", "2025-26", "label", "Session 2025-26", "current", true)));
    entity.setPayload(payload);
    when(localization.findByOrganizationIdAndBranchId("demo", "main"))
        .thenReturn(Optional.of(entity));

    List<AcademicSessionOption> rows =
        service.listAcademicSessions(new TenantScope("demo", "main", "2025-26", "u1", "PRINCIPAL"));
    assertEquals(2, rows.size());
    assertEquals("Session 2025-26", rows.get(1).getLabel());
  }
}
