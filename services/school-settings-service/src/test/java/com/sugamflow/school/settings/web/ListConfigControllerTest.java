package com.sugamflow.school.settings.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sugamflow.school.common.tenant.TenantFilter;
import com.sugamflow.school.settings.config.ConfigWriteGuardConfig;
import com.sugamflow.school.settings.model.listconfig.EffectiveListConfig;
import com.sugamflow.school.settings.model.listconfig.ListColumnDef;
import com.sugamflow.school.settings.model.listconfig.ListPageDef;
import com.sugamflow.school.settings.model.listconfig.SchoolListConfigSaveRequest;
import com.sugamflow.school.settings.service.ListConfigService;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class ListConfigControllerTest {

  private ListConfigService lists;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    lists = mock(ListConfigService.class);
    mvc =
        MockMvcBuilders.standaloneSetup(new ListConfigController(lists))
            .addFilters(new TenantFilter())
            .addInterceptors(ConfigWriteGuardConfig.guard(true))
            .build();
  }

  @Test
  void effectiveAcceptsDottedPageKey() throws Exception {
    EffectiveListConfig cfg = new EffectiveListConfig();
    cfg.setPageKey("admission.applications");
    cfg.setSortBy("updatedAt");
    cfg.setSortDir("DESC");
    cfg.setPageSize(50);
    ListColumnDef col = new ListColumnDef();
    col.setKey("fullName");
    col.setLabel("Student Name");
    col.setVisible(true);
    cfg.setColumns(List.of(col));
    when(lists.effective(eq("admission.applications"), any())).thenReturn(cfg);

    mvc.perform(
            get("/api/config/lists/effective/admission.applications")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Branch-Id", "main")
                .header("X-Auth-Role", "OWNER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.pageKey").value("admission.applications"))
        .andExpect(jsonPath("$.data.columns[0].key").value("fullName"));
  }

  @Test
  void pagesCatalogReturnsSeededSummaries() throws Exception {
    ListPageDef page = new ListPageDef();
    page.setPageKey("admission.applications");
    page.setTitle("Applications");
    when(lists.listPages(null)).thenReturn(List.of(page));

    mvc.perform(
            get("/api/config/lists/pages")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "ADMIN"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data[0].pageKey").value("admission.applications"));
  }

  @Test
  void schoolConfigGetAndPutAcceptDottedPageKey() throws Exception {
    EffectiveListConfig cfg = new EffectiveListConfig();
    cfg.setPageKey("admission.applications");
    cfg.setDensity("COMPACT");
    cfg.setCustomized(true);
    cfg.setPageSize(25);
    when(lists.getSchoolConfig(eq("admission.applications"), any())).thenReturn(cfg);
    when(lists.saveSchoolConfig(eq("admission.applications"), any(), any())).thenReturn(cfg);

    mvc.perform(
            get("/api/config/lists/config/admission.applications")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "ADMIN"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.density").value("COMPACT"))
        .andExpect(jsonPath("$.data.customized").value(true));

    mvc.perform(
            put("/api/config/lists/config/admission.applications")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "ADMIN")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    "{\"pageSize\":25,\"density\":\"COMPACT\",\"columns\":[{\"key\":\"fullName\",\"visible\":true,\"sequence\":1}]}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.pageKey").value("admission.applications"));
    verify(lists).saveSchoolConfig(eq("admission.applications"), any(), any(SchoolListConfigSaveRequest.class));
  }

  @Test
  void schoolConfigPutBlockedForTeacher() throws Exception {
    mvc.perform(
            put("/api/config/lists/config/admission.applications")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "TEACHER")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"pageSize\":25}"))
        .andExpect(status().isForbidden());
  }

  @Test
  void schoolConfigResetDeletesOverride() throws Exception {
    EffectiveListConfig cfg = new EffectiveListConfig();
    cfg.setPageKey("admission.applications");
    cfg.setCustomized(false);
    cfg.setResolvedFrom("SYSTEM");
    when(lists.resetSchoolConfig(eq("admission.applications"), any())).thenReturn(cfg);

    mvc.perform(
            delete("/api/config/lists/config/admission.applications")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "OWNER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.customized").value(false))
        .andExpect(jsonPath("$.data.resolvedFrom").value("SYSTEM"));
  }
}
