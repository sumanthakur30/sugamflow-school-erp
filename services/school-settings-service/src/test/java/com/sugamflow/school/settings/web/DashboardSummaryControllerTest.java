package com.sugamflow.school.settings.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sugamflow.school.common.tenant.TenantFilter;
import com.sugamflow.school.settings.config.ConfigWriteGuardConfig;
import com.sugamflow.school.settings.dashboard.DashboardSummaryService;
import com.sugamflow.school.settings.service.SettingsConfigService;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class DashboardSummaryControllerTest {

  private DashboardSummaryService dashboardSummary;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    SettingsConfigService store = mock(SettingsConfigService.class);
    dashboardSummary = mock(DashboardSummaryService.class);
    mvc =
        MockMvcBuilders.standaloneSetup(new UiConfigController(store, dashboardSummary))
            .addFilters(new TenantFilter())
            .addInterceptors(ConfigWriteGuardConfig.guard(true))
            .build();
  }

  @Test
  void summaryEndpointReturnsAggregatedPayload() throws Exception {
    when(dashboardSummary.summary(any(), eq("PRINCIPAL"), eq(false)))
        .thenReturn(Map.of("role", "PRINCIPAL", "cached", false, "kpis", Map.of("activeStudents", 10)));

    mvc.perform(
            get("/api/config/ui/dashboard/summary")
                .param("role", "PRINCIPAL")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Branch-Id", "main")
                .header("X-Academic-Session-Id", "2025-26")
                .header("X-Auth-User", "principal1")
                .header("X-Auth-Role", "PRINCIPAL"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.role").value("PRINCIPAL"))
        .andExpect(jsonPath("$.data.kpis.activeStudents").value(10));
  }

  @Test
  void nonElevatedCannotRequestAnotherRole() throws Exception {
    mvc.perform(
            get("/api/config/ui/dashboard/summary")
                .param("role", "PRINCIPAL")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Branch-Id", "main")
                .header("X-Auth-Role", "TEACHER"))
        .andExpect(status().isForbidden());
  }
}
