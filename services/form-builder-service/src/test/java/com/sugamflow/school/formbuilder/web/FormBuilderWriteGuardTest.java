package com.sugamflow.school.formbuilder.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sugamflow.school.common.tenant.TenantFilter;
import com.sugamflow.school.formbuilder.config.ConfigWriteGuardConfig;
import com.sugamflow.school.formbuilder.service.FormDefinitionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class FormBuilderWriteGuardTest {

  private FormDefinitionService service;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    service = mock(FormDefinitionService.class);
    mvc =
        MockMvcBuilders.standaloneSetup(new FormBuilderController(service))
            .addFilters(new TenantFilter())
            .addInterceptors(ConfigWriteGuardConfig.guard(true))
            .build();
  }

  private static MockHttpServletRequestBuilder as(
      MockHttpServletRequestBuilder req, String role, String permissions) {
    req.header("X-Tenant-Id", "demo-school").header("X-Auth-Role", role);
    if (permissions != null) {
      req.header("X-Auth-Permissions", permissions);
    }
    return req.contentType(MediaType.APPLICATION_JSON).content("{\"formKey\":\"student_master\"}");
  }

  @Test
  void teacherCannotCreateOrUpdateForms() throws Exception {
    mvc.perform(as(post("/api/forms"), "TEACHER", null)).andExpect(status().isForbidden());
    mvc.perform(as(put("/api/forms/student_master"), "TEACHER", "MARK_ATTENDANCE"))
        .andExpect(status().isForbidden());
    verify(service, never()).save(anyString(), anyString(), any());
  }

  @Test
  void ownerAndPermittedStaffCanWrite() throws Exception {
    mvc.perform(as(put("/api/forms/student_master"), "SHOP_OWNER", null)).andExpect(status().isOk());
    mvc.perform(as(post("/api/forms"), "ACCOUNTANT", "MANAGE_INSTITUTION_SETTINGS"))
        .andExpect(status().isOk());
  }

  @Test
  void anyStaffCanStillReadForms() throws Exception {
    mvc.perform(as(get("/api/forms/student_master"), "TEACHER", null)).andExpect(status().isOk());
  }
}
