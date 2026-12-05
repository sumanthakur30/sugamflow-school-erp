package com.sugamflow.school.settings.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sugamflow.school.common.security.ConfigWriteGuard;
import com.sugamflow.school.common.tenant.TenantFilter;
import com.sugamflow.school.settings.config.ConfigWriteGuardConfig;
import com.sugamflow.school.settings.dashboard.DashboardSummaryService;
import com.sugamflow.school.settings.model.AcademicSessionOption;
import com.sugamflow.school.settings.model.UserNavPrefs;
import com.sugamflow.school.settings.service.SettingsConfigService;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class UserNavPrefsControllerTest {

  private SettingsConfigService store;
  private DashboardSummaryService dashboardSummary;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    store = mock(SettingsConfigService.class);
    dashboardSummary = mock(DashboardSummaryService.class);
    mvc =
        MockMvcBuilders.standaloneSetup(new UiConfigController(store, dashboardSummary))
            .addFilters(new TenantFilter())
            .addInterceptors(ConfigWriteGuardConfig.guard(true))
            .build();
  }

  @Test
  void teacherCanReadAndWriteOwnNavPrefs() throws Exception {
    UserNavPrefs prefs = new UserNavPrefs();
    prefs.setFavorites(List.of("/admin/fee"));
    prefs.setRecent(List.of("/admin/students"));
    when(store.getUserNavPrefs("demo-school", "teacher1")).thenReturn(prefs);
    when(store.saveUserNavPrefs(eq("demo-school"), eq("teacher1"), any(UserNavPrefs.class)))
        .thenAnswer(invocation -> invocation.getArgument(2));

    mvc.perform(
            get("/api/config/ui/nav-prefs")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Branch-Id", "main")
                .header("X-Auth-User", "teacher1")
                .header("X-Auth-Role", "TEACHER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.favorites[0]").value("/admin/fee"));

    mvc.perform(
            put("/api/config/ui/nav-prefs")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Branch-Id", "main")
                .header("X-Auth-User", "teacher1")
                .header("X-Auth-Role", "TEACHER")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"favorites\":[\"/admin/attendance\"],\"recent\":[]}"))
        .andExpect(status().isOk());

    verify(store).saveUserNavPrefs(eq("demo-school"), eq("teacher1"), any(UserNavPrefs.class));
  }

  @Test
  void academicSessionsEndpointReturnsConfiguredRows() throws Exception {
    when(store.listAcademicSessions(any()))
        .thenReturn(List.of(new AcademicSessionOption("2025-26", "2025-26", true)));

    mvc.perform(
            get("/api/config/ui/academic-sessions")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Branch-Id", "main")
                .header("X-Academic-Session-Id", "2025-26")
                .header("X-Auth-Role", "PRINCIPAL"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data[0].key").value("2025-26"));
  }

  @Test
  void navPrefsPathIsOpenInWriteGuard() {
    ConfigWriteGuard guard = ConfigWriteGuardConfig.guard(true);
    org.junit.jupiter.api.Assertions.assertFalse(
        guard.guards("PUT", "/api/config/ui/nav-prefs"));
    org.junit.jupiter.api.Assertions.assertTrue(
        guard.guards("PUT", "/api/config/ui/screens/students"));
  }
}
