package com.sugamflow.school.formbuilder.catalog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sugamflow.school.common.tenant.TenantFilter;
import com.sugamflow.school.formbuilder.config.ConfigWriteGuardConfig;
import com.sugamflow.school.formbuilder.service.FormDefinitionService;
import com.sugamflow.school.formbuilder.web.FormBuilderController;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class FieldCatalogControllerTest {

  private MockMvc mvc;
  private FormDefinitionService forms;

  @BeforeEach
  void setUp() {
    forms = Mockito.mock(FormDefinitionService.class);
    mvc =
        MockMvcBuilders.standaloneSetup(
                new FieldCatalogController(), new FormBuilderController(forms))
            .addFilters(new TenantFilter())
            .addInterceptors(ConfigWriteGuardConfig.guard(true))
            .build();
  }

  @Test
  void anyStaffCanReadCatalogWithoutHittingFormKeyRoute() throws Exception {
    mvc.perform(
            get("/api/forms/field-catalog")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "TEACHER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.success").value(true))
        .andExpect(jsonPath("$.data[0].key").exists())
        .andExpect(jsonPath("$.data[0].rendererId").exists());

    mvc.perform(
            get("/api/forms/field-catalog/fullName")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "TEACHER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.key").value("fullName"))
        .andExpect(jsonPath("$.data.type").value("TEXTBOX"));

    // Unknown key → 404; must not be interpreted as formKey on FormBuilderController.
    mvc.perform(
            get("/api/forms/field-catalog/does-not-exist")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "TEACHER"))
        .andExpect(status().isNotFound());

    Mockito.verifyNoInteractions(forms);
  }

  @Test
  void existingFormKeyRouteStillWorks() throws Exception {
    Mockito.when(forms.get("demo-school", "admission_form"))
        .thenReturn(java.util.Map.of("formKey", "admission_form", "title", "Admission Application"));
    mvc.perform(
            get("/api/forms/admission_form")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "TEACHER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.formKey").value("admission_form"));
  }
}
