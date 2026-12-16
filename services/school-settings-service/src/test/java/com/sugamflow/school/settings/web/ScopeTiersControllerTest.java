package com.sugamflow.school.settings.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sugamflow.school.common.tenant.TenantFilter;
import com.sugamflow.school.settings.config.ConfigWriteGuardConfig;
import com.sugamflow.school.settings.config.SettingsProperties;
import com.sugamflow.school.settings.integration.AttendanceBiometricSyncClient;
import com.sugamflow.school.settings.integration.AuditClient;
import com.sugamflow.school.settings.model.ModulePeek;
import com.sugamflow.school.settings.model.ModuleSettings;
import com.sugamflow.school.settings.service.SettingsConfigService;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

/** Settings Centre S7: tier-aware endpoints, their switch, the write guard and the audit markers. */
class ScopeTiersControllerTest {

  private SettingsConfigService store;
  private AuditClient audit;

  private MockMvc mvc(boolean switchOn) {
    store = mock(SettingsConfigService.class);
    audit = mock(AuditClient.class);
    ModuleSettings empty = new ModuleSettings("fee", "demo-school", "main");
    empty.setSettings(new LinkedHashMap<>());
    empty.setDisableMode("HIDE_NAV_READ_HISTORY");
    when(store.getModule(any(), any(), any(), any())).thenReturn(empty);
    when(store.saveModule(any())).thenAnswer(inv -> inv.getArgument(0));
    when(store.saveModuleExact(any())).thenAnswer(inv -> inv.getArgument(0));
    when(store.peekModule(any(), any(), any(), any()))
        .thenReturn(new ModulePeek(empty, List.of()));
    when(store.findTierRow(any(), any(), any(), any())).thenReturn(Optional.empty());
    SettingsProperties props = new SettingsProperties();
    props.getScopeTiers().setEnabled(switchOn);
    return MockMvcBuilders.standaloneSetup(
            new ModuleSettingsController(
                store, audit, mock(AttendanceBiometricSyncClient.class), props))
        .addFilters(new TenantFilter())
        .addInterceptors(ConfigWriteGuardConfig.guard(true))
        .build();
  }

  private static MockHttpServletRequestBuilder as(
      MockHttpServletRequestBuilder req, String role, String json) {
    req.header("X-Tenant-Id", "demo-school")
        .header("X-Branch-Id", "main")
        .header("X-Academic-Session-Id", "2025-26")
        .header("X-Auth-Role", role);
    return json == null ? req : req.contentType(MediaType.APPLICATION_JSON).content(json);
  }

  @Test
  void switchOffRejectsEveryTierAwareCallAndTouchesNothing() throws Exception {
    MockMvc mvc = mvc(false);
    mvc.perform(as(put("/api/config/modules/fee?tier=ORG"), "OWNER", "{\"settings\":{}}"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.data.code").value("SCOPE_TIERS_DISABLED"));
    mvc.perform(as(put("/api/config/modules/fee?tier=CAMPUS"), "OWNER", "{\"settings\":{}}"))
        .andExpect(status().isConflict());
    mvc.perform(as(delete("/api/config/modules/fee?tier=CAMPUS"), "OWNER", null))
        .andExpect(status().isConflict());
    mvc.perform(as(get("/api/config/modules/fee?peek=true"), "OWNER", null))
        .andExpect(status().isConflict());
    verify(store, never()).saveModuleExact(any());
    verify(store, never()).deleteTierRow(any(), any(), any(), any());
    mvc.perform(as(get("/api/config/modules/catalog/scope-tiers"), "OWNER", null))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.enabled").value(false));
  }

  @Test
  void switchOffKeepsTheDefaultPutAndGetExactlyAsBefore() throws Exception {
    MockMvc mvc = mvc(false);
    mvc.perform(as(put("/api/config/modules/fee"), "OWNER", "{\"settings\":{}}"))
        .andExpect(status().isOk());
    mvc.perform(as(put("/api/config/modules/fee?tier=SESSION"), "OWNER", "{\"settings\":{}}"))
        .andExpect(status().isOk());
    mvc.perform(as(get("/api/config/modules/fee"), "OWNER", null)).andExpect(status().isOk());

    ArgumentCaptor<ModuleSettings> saved = ArgumentCaptor.forClass(ModuleSettings.class);
    verify(store, org.mockito.Mockito.times(2)).saveModule(saved.capture());
    saved.getAllValues().forEach(s -> {
      org.junit.jupiter.api.Assertions.assertEquals("main", s.getBranchId());
      org.junit.jupiter.api.Assertions.assertEquals("2025-26", s.getAcademicSessionId());
    });
    verify(store, never()).saveModuleExact(any());
    verify(audit, org.mockito.Mockito.times(2))
        .recordChange(eq("MODULE_SETTINGS"), eq("fee"), any(Object.class), any(Object.class), anyString());
    ArgumentCaptor<Object> after = ArgumentCaptor.forClass(Object.class);
    verify(audit, org.mockito.Mockito.times(2))
        .recordChange(any(), any(), any(Object.class), after.capture(), anyString());
    after.getAllValues().forEach(v -> org.junit.jupiter.api.Assertions.assertTrue(v instanceof ModuleSettings));
  }

  @Test
  void orgTierPutWritesOnlyTheOrgRowAndMarksTheAuditRow() throws Exception {
    MockMvc mvc = mvc(true);
    mvc.perform(as(put("/api/config/modules/fee?tier=ORG"), "OWNER", "{\"settings\":{\"a\":1}}"))
        .andExpect(status().isOk());

    ArgumentCaptor<ModuleSettings> saved = ArgumentCaptor.forClass(ModuleSettings.class);
    verify(store).saveModuleExact(saved.capture());
    org.junit.jupiter.api.Assertions.assertNull(saved.getValue().getBranchId());
    org.junit.jupiter.api.Assertions.assertNull(saved.getValue().getAcademicSessionId());
    verify(store, never()).saveModule(any());

    ArgumentCaptor<Object> before = ArgumentCaptor.forClass(Object.class);
    ArgumentCaptor<Object> after = ArgumentCaptor.forClass(Object.class);
    verify(audit).recordChange(eq("MODULE_SETTINGS"), eq("fee"), before.capture(), after.capture(), anyString());
    @SuppressWarnings("unchecked")
    Map<String, Object> b = (Map<String, Object>) before.getValue();
    @SuppressWarnings("unchecked")
    Map<String, Object> a = (Map<String, Object>) after.getValue();
    org.junit.jupiter.api.Assertions.assertEquals("ORG", a.get("scopeTier"));
    org.junit.jupiter.api.Assertions.assertEquals(false, b.get("scopeRowExisted"));
    org.junit.jupiter.api.Assertions.assertEquals(true, a.get("scopeRowExisted"));
    org.junit.jupiter.api.Assertions.assertNull(a.get("scopeBranchId"));
  }

  @Test
  void campusTierPutKeepsTheCallersCampusAndDropsTheSession() throws Exception {
    MockMvc mvc = mvc(true);
    mvc.perform(as(put("/api/config/modules/fee?tier=CAMPUS"), "OWNER", "{\"settings\":{}}"))
        .andExpect(status().isOk());
    ArgumentCaptor<ModuleSettings> saved = ArgumentCaptor.forClass(ModuleSettings.class);
    verify(store).saveModuleExact(saved.capture());
    org.junit.jupiter.api.Assertions.assertEquals("main", saved.getValue().getBranchId());
    org.junit.jupiter.api.Assertions.assertNull(saved.getValue().getAcademicSessionId());
  }

  @Test
  void unknownTierIsABadRequest() throws Exception {
    mvc(true)
        .perform(as(put("/api/config/modules/fee?tier=GLOBAL"), "OWNER", "{\"settings\":{}}"))
        .andExpect(status().isBadRequest());
  }

  @Test
  void deleteRequiresATierAndAnExistingOverride() throws Exception {
    MockMvc mvc = mvc(true);
    mvc.perform(as(delete("/api/config/modules/fee"), "OWNER", null)).andExpect(status().isBadRequest());
    mvc.perform(as(delete("/api/config/modules/fee?tier=CAMPUS"), "OWNER", null))
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.data.code").value("NO_OVERRIDE"));
    verify(store, never()).deleteTierRow(any(), any(), any(), any());
  }

  @Test
  void deleteRemovesTheOverrideAndAuditsTheRowThatExisted() throws Exception {
    MockMvc mvc = mvc(true);
    ModuleSettings row = new ModuleSettings("fee", "demo-school", "main");
    row.setSettings(new LinkedHashMap<>(Map.of("a", 1)));
    when(store.findTierRow(eq("fee"), eq("demo-school"), eq("main"), eq(null)))
        .thenReturn(Optional.of(row));
    when(store.deleteTierRow(any(), any(), any(), any())).thenReturn(true);

    mvc.perform(as(delete("/api/config/modules/fee?tier=CAMPUS"), "OWNER", null))
        .andExpect(status().isOk());

    verify(store).deleteTierRow("fee", "demo-school", "main", null);
    ArgumentCaptor<Object> before = ArgumentCaptor.forClass(Object.class);
    ArgumentCaptor<Object> after = ArgumentCaptor.forClass(Object.class);
    verify(audit).recordChange(eq("MODULE_SETTINGS"), eq("fee"), before.capture(), after.capture(), anyString());
    @SuppressWarnings("unchecked")
    Map<String, Object> b = (Map<String, Object>) before.getValue();
    @SuppressWarnings("unchecked")
    Map<String, Object> a = (Map<String, Object>) after.getValue();
    org.junit.jupiter.api.Assertions.assertEquals(true, b.get("scopeRowExisted"));
    org.junit.jupiter.api.Assertions.assertEquals(false, a.get("scopeRowExisted"));
    org.junit.jupiter.api.Assertions.assertEquals("CAMPUS", a.get("scopeTier"));
    org.junit.jupiter.api.Assertions.assertEquals("main", a.get("scopeBranchId"));
  }

  @Test
  void nonAdminsCannotWriteOrDeleteAtAnyTier() throws Exception {
    MockMvc mvc = mvc(true);
    for (String role : new String[] {"TEACHER", "ACCOUNTANT", "RECEPTION", "PARENT", "STUDENT"}) {
      for (String tier : new String[] {"SESSION", "CAMPUS", "ORG"}) {
        mvc.perform(as(put("/api/config/modules/fee?tier=" + tier), role, "{\"settings\":{}}"))
            .andExpect(status().isForbidden());
        mvc.perform(as(delete("/api/config/modules/fee?tier=" + tier), role, null))
            .andExpect(status().isForbidden());
      }
    }
    verify(store, never()).saveModule(any());
    verify(store, never()).saveModuleExact(any());
    verify(store, never()).deleteTierRow(any(), any(), any(), any());
  }

  @Test
  void peekIsAReadAndNeverSeeds() throws Exception {
    MockMvc mvc = mvc(true);
    mvc.perform(as(get("/api/config/modules/fee?peek=true"), "TEACHER", null))
        .andExpect(status().isOk());
    verify(store, never()).getModule(any(), any(), any(), any());
    verify(store, never()).saveModule(any());
  }
}
