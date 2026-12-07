package com.sugamflow.school.settings.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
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
import com.sugamflow.school.settings.model.listconfig.ListSavedViewDef;
import com.sugamflow.school.settings.service.ListConfigService;
import com.sugamflow.school.settings.service.ListSavedViewService;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class ListConfigControllerTest {

  private ListConfigService lists;
  private ListSavedViewService savedViews;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    lists = mock(ListConfigService.class);
    savedViews = mock(ListSavedViewService.class);
    mvc =
        MockMvcBuilders.standaloneSetup(new ListConfigController(lists, savedViews))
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
  void scopedConfigGetAndPutAcceptDottedPageKey() throws Exception {
    EffectiveListConfig cfg = new EffectiveListConfig();
    cfg.setPageKey("admission.applications");
    cfg.setDensity("COMPACT");
    cfg.setCustomized(true);
    cfg.setPageSize(25);
    cfg.setEditScope("SCHOOL");
    when(lists.getScopedConfig(eq("admission.applications"), any(), eq("SCHOOL"), isNull(), isNull()))
        .thenReturn(cfg);
    when(lists.saveScopedConfig(
            eq("admission.applications"), any(), eq("SCHOOL"), isNull(), isNull(), any()))
        .thenReturn(cfg);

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
    verify(lists)
        .saveScopedConfig(
            eq("admission.applications"),
            any(),
            eq("SCHOOL"),
            isNull(),
            isNull(),
            any(SchoolListConfigSaveRequest.class));
  }

  @Test
  void campusScopePassesBranchId() throws Exception {
    EffectiveListConfig cfg = new EffectiveListConfig();
    cfg.setPageKey("admission.applications");
    cfg.setEditScope("CAMPUS");
    when(lists.getScopedConfig(eq("admission.applications"), any(), eq("CAMPUS"), eq("main"), isNull()))
        .thenReturn(cfg);

    mvc.perform(
            get("/api/config/lists/config/admission.applications")
                .param("scope", "CAMPUS")
                .param("branchId", "main")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "ADMIN"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.editScope").value("CAMPUS"));
  }

  @Test
  void userConfigMeRoute() throws Exception {
    EffectiveListConfig cfg = new EffectiveListConfig();
    cfg.setPageKey("admission.applications");
    cfg.setEditScope("USER");
    when(lists.getUserConfig(eq("admission.applications"), any())).thenReturn(cfg);

    mvc.perform(
            get("/api/config/lists/config/admission.applications/me")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-User", "u1")
                .header("X-Auth-Role", "TEACHER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.editScope").value("USER"));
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
    when(lists.resetScopedConfig(eq("admission.applications"), any(), eq("SCHOOL"), isNull(), isNull()))
        .thenReturn(cfg);

    mvc.perform(
            delete("/api/config/lists/config/admission.applications")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "OWNER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.customized").value(false))
        .andExpect(jsonPath("$.data.resolvedFrom").value("SYSTEM"));
  }

  @Test
  void savedViewsListRoute() throws Exception {
    ListSavedViewDef view = new ListSavedViewDef();
    view.setId(9L);
    view.setPageKey("admission.applications");
    view.setName("My desk");
    when(savedViews.list(eq("admission.applications"), any())).thenReturn(List.of(view));

    mvc.perform(
            get("/api/config/lists/views/admission.applications")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-User", "u1")
                .header("X-Auth-Role", "TEACHER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data[0].name").value("My desk"));
  }
}
