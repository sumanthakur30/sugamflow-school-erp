package com.sugamflow.school.settings.web;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sugamflow.school.common.security.ConfigWriteGuard;
import com.sugamflow.school.common.tenant.TenantFilter;
import com.sugamflow.school.settings.config.ConfigWriteGuardConfig;
import com.sugamflow.school.settings.integration.AttendanceBiometricSyncClient;
import com.sugamflow.school.settings.integration.AuditClient;
import com.sugamflow.school.settings.model.ModuleSettings;
import com.sugamflow.school.settings.service.SettingsConfigService;
import java.util.LinkedHashMap;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class SettingsWriteGuardTest {

  private SettingsConfigService store;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    store = mock(SettingsConfigService.class);
    AuditClient audit = mock(AuditClient.class);
    ModuleSettings empty = new ModuleSettings();
    empty.setSettings(new LinkedHashMap<>());
    empty.setDisableMode("HIDE_NAV_READ_HISTORY");
    when(store.getModule(any(), any(), any(), any())).thenReturn(empty);
    when(store.saveModule(any())).thenAnswer(inv -> inv.getArgument(0));
    mvc =
        MockMvcBuilders.standaloneSetup(
                new ModuleSettingsController(store, audit, mock(AttendanceBiometricSyncClient.class)),
                new MenuController(store, audit))
            .addFilters(new TenantFilter())
            .addInterceptors(ConfigWriteGuardConfig.guard(true))
            .build();
  }

  private static MockHttpServletRequestBuilder as(
      MockHttpServletRequestBuilder req, String role, String permissions, String json) {
    req.header("X-Tenant-Id", "demo-school").header("X-Branch-Id", "main").header("X-Auth-Role", role);
    if (permissions != null) {
      req.header("X-Auth-Permissions", permissions);
    }
    return req.contentType(MediaType.APPLICATION_JSON).content(json);
  }

  @Test
  void teacherAndAccountantCannotChangeModuleSettingsOrMenus() throws Exception {
    for (String role : new String[] {"TEACHER", "ACCOUNTANT", "RECEPTION", "PARENT", "STUDENT"}) {
      mvc.perform(as(put("/api/config/modules/admission"), role, null, "{\"settings\":{}}"))
          .andExpect(status().isForbidden());
      mvc.perform(as(put("/api/config/menus"), role, null, "[]")).andExpect(status().isForbidden());
    }
    verify(store, never()).saveModule(any());
  }

  @Test
  void liveAdminRolesKeepWorking() throws Exception {
    for (String role : new String[] {"SHOP_OWNER", "OWNER", "ADMIN", "PRINCIPAL", "SUPER_ADMIN"}) {
      mvc.perform(as(put("/api/config/modules/admission"), role, null, "{\"settings\":{}}"))
          .andExpect(status().isOk());
    }
  }

  @Test
  void explicitPermissionGrantAllowsNonAdminWrite() throws Exception {
    mvc.perform(
            as(
                put("/api/config/modules/fee"),
                "ACCOUNTANT",
                "COLLECT_FEE,MANAGE_INSTITUTION_SETTINGS",
                "{\"settings\":{}}"))
        .andExpect(status().isOk());
  }

  @Test
  void readsStayOpenForEveryRole() throws Exception {
    mvc.perform(as(get("/api/config/modules/admission"), "TEACHER", null, "")).andExpect(status().isOk());
  }

  @Test
  void offlineSyncPortalsAndProvisioningAreNotGuarded() {
    ConfigWriteGuard guard = ConfigWriteGuardConfig.guard(true);
    assertFalse(guard.guards("POST", "/api/config/offline/sync"));
    assertFalse(guard.guards("POST", "/api/config/provision"));
    assertFalse(guard.guards("POST", "/api/config/branches"));
    assertTrue(guard.guards("PUT", "/api/config/design-studio/theme/publish"));
    assertTrue(guard.guards("POST", "/api/config/design-studio/assets"));
    assertTrue(guard.guards("PUT", "/api/config/localization"));
    assertTrue(guard.guards("PUT", "/api/config/ui/ai"));
  }
}
