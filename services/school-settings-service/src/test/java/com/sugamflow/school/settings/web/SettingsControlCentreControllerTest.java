package com.sugamflow.school.settings.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sugamflow.school.common.tenant.TenantFilter;
import com.sugamflow.school.settings.config.ConfigWriteGuardConfig;
import com.sugamflow.school.settings.integration.AttendanceBiometricSyncClient;
import com.sugamflow.school.settings.integration.AuditClient;
import com.sugamflow.school.settings.model.ModuleSettings;
import com.sugamflow.school.settings.service.SettingsConfigService;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class SettingsControlCentreControllerTest {

  private SettingsConfigService store;
  private AuditClient audit;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    store = mock(SettingsConfigService.class);
    audit = mock(AuditClient.class);
    when(store.peekModulePayload(any(), any(), any(), any())).thenReturn(Optional.empty());
    when(store.peekModulePayload(any(), any(), any())).thenReturn(Optional.empty());
    ModuleSettings empty = new ModuleSettings();
    empty.setSettings(new LinkedHashMap<>());
    empty.setDisableMode("HIDE_NAV_READ_HISTORY");
    when(store.getModule(any(), any(), any(), any())).thenReturn(empty);
    when(store.saveModule(any())).thenAnswer(inv -> inv.getArgument(0));
    mvc =
        MockMvcBuilders.standaloneSetup(
                new SettingsControlCentreController(store),
                new ModuleSettingsController(store, audit, mock(AttendanceBiometricSyncClient.class)))
            .addFilters(new TenantFilter())
            .addInterceptors(ConfigWriteGuardConfig.guard(true))
            .build();
  }

  private static MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder req, String role) {
    return req.header("X-Tenant-Id", "demo-school").header("X-Branch-Id", "main").header("X-Auth-Role", role);
  }

  @Test
  void ownerGetsAllCategoriesAndCanEdit() throws Exception {
    mvc.perform(as(get("/api/config/settings/categories"), "SHOP_OWNER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.canEdit").value(true))
        .andExpect(jsonPath("$.data.categories.length()").value(24))
        .andExpect(jsonPath("$.data.categories[?(@.key=='fee')].status").value("DEFAULT"))
        .andExpect(jsonPath("$.data.categories[?(@.key=='subscription')].status").value("LINKED"));
  }

  @Test
  void teacherSeesOnlyTheirCategoriesAndCannotEdit() throws Exception {
    mvc.perform(as(get("/api/config/settings/categories"), "TEACHER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.canEdit").value(false))
        .andExpect(jsonPath("$.data.categories.length()").value(4));
  }

  @Test
  void statusReflectsStoredValuesWithoutWriting() throws Exception {
    when(store.peekModulePayload(eq("fee"), any(), any(), any()))
        .thenReturn(Optional.of(Map.<String, Object>of("lateFeeEnabled", false)));
    when(store.peekModulePayload(eq("admission"), any(), any(), any()))
        .thenReturn(Optional.of(Map.<String, Object>of("admissionNoWidth", 99)));
    mvc.perform(as(get("/api/config/settings/categories"), "ADMIN"))
        .andExpect(jsonPath("$.data.categories[?(@.key=='fee')].status").value("CONFIGURED"))
        .andExpect(jsonPath("$.data.categories[?(@.key=='admission')].status").value("ATTENTION"))
        .andExpect(jsonPath("$.data.categories[?(@.key=='admission')].issues[0]").exists());
    verify(store, never()).saveModule(any());
    verify(store, never()).getModule(any(), any(), any());
  }

  @Test
  void invalidTypedValueIsRejectedWithReadableMessageAndNothingIsSaved() throws Exception {
    mvc.perform(
            as(put("/api/config/modules/fee"), "ADMIN")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"settings\":{\"defaultGstRate\":99}}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.success").value(false))
        .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("Default GST rate")));
    verify(store, never()).saveModule(any());
  }

  @Test
  void validSaveStillWorksAndKeepsUntypedKeys() throws Exception {
    when(store.saveModule(any(ModuleSettings.class))).thenAnswer(i -> i.getArgument(0));
    mvc.perform(
            as(put("/api/config/modules/fee"), "ADMIN")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"settings\":{\"defaultGstRate\":18,\"formKey\":\"fee_collection\",\"x\":{\"a\":1}}}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.settings.formKey").value("fee_collection"))
        .andExpect(jsonPath("$.data.settings.x.a").value(1));
  }
}
