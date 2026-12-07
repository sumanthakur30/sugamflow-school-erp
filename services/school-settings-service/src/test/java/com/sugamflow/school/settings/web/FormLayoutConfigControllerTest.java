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
import com.sugamflow.school.settings.model.formlayout.EffectiveFormLayout;
import com.sugamflow.school.settings.model.formlayout.FormLayoutDef;
import com.sugamflow.school.settings.model.formlayout.FormTabDef;
import com.sugamflow.school.settings.model.formlayout.SchoolFormLayoutSaveRequest;
import com.sugamflow.school.settings.service.FormLayoutConfigService;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class FormLayoutConfigControllerTest {

  private FormLayoutConfigService layouts;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    layouts = mock(FormLayoutConfigService.class);
    mvc =
        MockMvcBuilders.standaloneSetup(new FormLayoutConfigController(layouts))
            .addFilters(new TenantFilter())
            .addInterceptors(ConfigWriteGuardConfig.guard(true))
            .build();
  }

  @Test
  void effectiveAcceptsDottedFormKey() throws Exception {
    EffectiveFormLayout cfg = new EffectiveFormLayout();
    cfg.setFormKey("students.admit");
    cfg.setLayoutMode("TABS");
    FormTabDef tab = new FormTabDef();
    tab.setKey("student");
    tab.setLabel("Student");
    tab.setVisible(true);
    cfg.setTabs(List.of(tab));
    when(layouts.effective(eq("students.admit"), any())).thenReturn(cfg);

    mvc.perform(
            get("/api/config/form-layouts/effective/students.admit")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Branch-Id", "main")
                .header("X-Auth-Role", "OWNER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.formKey").value("students.admit"))
        .andExpect(jsonPath("$.data.layoutMode").value("TABS"))
        .andExpect(jsonPath("$.data.tabs[0].key").value("student"));
  }

  @Test
  void formsCatalogReturnsSeededSummaries() throws Exception {
    FormLayoutDef form = new FormLayoutDef();
    form.setFormKey("students.admit");
    form.setTitle("Student Admission");
    when(layouts.listForms(null)).thenReturn(List.of(form));

    mvc.perform(
            get("/api/config/form-layouts/forms")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "ADMIN"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data[0].formKey").value("students.admit"));
  }

  @Test
  void scopedConfigGetPutDeleteAcceptDottedFormKey() throws Exception {
    EffectiveFormLayout cfg = new EffectiveFormLayout();
    cfg.setFormKey("students.admit");
    cfg.setLayoutMode("TABS");
    cfg.setEditScope("SCHOOL");
    cfg.setCustomized(true);
    when(layouts.getScopedConfig(eq("students.admit"), any(), eq("SCHOOL"), isNull(), isNull()))
        .thenReturn(cfg);
    when(layouts.saveScopedConfig(
            eq("students.admit"), any(), eq("SCHOOL"), isNull(), isNull(), any()))
        .thenReturn(cfg);
    when(layouts.resetScopedConfig(eq("students.admit"), any(), eq("SCHOOL"), isNull(), isNull()))
        .thenReturn(cfg);

    mvc.perform(
            get("/api/config/form-layouts/config/students.admit")
                .param("scope", "SCHOOL")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "OWNER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.editScope").value("SCHOOL"));

    mvc.perform(
            put("/api/config/form-layouts/config/students.admit")
                .param("scope", "SCHOOL")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "OWNER")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    "{\"layoutMode\":\"TABS\",\"tabs\":[{\"key\":\"student\",\"label\":\"Learner\",\"sequence\":10,\"visible\":true}]}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.formKey").value("students.admit"));
    verify(layouts)
        .saveScopedConfig(
            eq("students.admit"),
            any(),
            eq("SCHOOL"),
            isNull(),
            isNull(),
            any(SchoolFormLayoutSaveRequest.class));

    mvc.perform(
            delete("/api/config/form-layouts/config/students.admit")
                .param("scope", "SCHOOL")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "OWNER"))
        .andExpect(status().isOk());
  }

  @Test
  void campusScopePassesBranchId() throws Exception {
    EffectiveFormLayout cfg = new EffectiveFormLayout();
    cfg.setFormKey("students.admit");
    cfg.setEditScope("CAMPUS");
    cfg.setEditBranchId("main");
    when(layouts.getScopedConfig(eq("students.admit"), any(), eq("CAMPUS"), eq("main"), isNull()))
        .thenReturn(cfg);

    mvc.perform(
            get("/api/config/form-layouts/config/students.admit")
                .param("scope", "CAMPUS")
                .param("branchId", "main")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "ADMIN"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.editScope").value("CAMPUS"))
        .andExpect(jsonPath("$.data.editBranchId").value("main"));
  }

  @Test
  void userConfigMeRoute() throws Exception {
    EffectiveFormLayout cfg = new EffectiveFormLayout();
    cfg.setFormKey("students.admit");
    cfg.setResolvedFrom("USER");
    when(layouts.getUserConfig(eq("students.admit"), any())).thenReturn(cfg);

    mvc.perform(
            get("/api/config/form-layouts/config/students.admit/me")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-User", "u1")
                .header("X-Auth-Role", "TEACHER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.formKey").value("students.admit"));
  }

  @Test
  void userConfigMePutPrefsOnly() throws Exception {
    EffectiveFormLayout cfg = new EffectiveFormLayout();
    cfg.setFormKey("students.admit");
    cfg.setLastActiveTabKey("family_address");
    cfg.setCompact(true);
    cfg.setResolvedFrom("USER");
    when(layouts.saveUserConfig(eq("students.admit"), any(), any())).thenReturn(cfg);

    mvc.perform(
            put("/api/config/form-layouts/config/students.admit/me")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-User", "u1")
                .header("X-Auth-Role", "TEACHER")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"lastActiveTabKey\":\"family_address\",\"compact\":true}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.lastActiveTabKey").value("family_address"))
        .andExpect(jsonPath("$.data.compact").value(true));
  }

  @Test
  void schoolConfigPutBlockedForTeacher() throws Exception {
    mvc.perform(
            put("/api/config/form-layouts/config/students.admit")
                .param("scope", "SCHOOL")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "TEACHER")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"layoutMode\":\"TABS\"}"))
        .andExpect(status().isForbidden());
  }
}
