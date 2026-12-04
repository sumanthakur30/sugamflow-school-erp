package com.sugamflow.school.workflow.web;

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
import com.sugamflow.school.workflow.config.ConfigWriteGuardConfig;
import com.sugamflow.school.workflow.service.WorkflowDefinitionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class WorkflowWriteGuardTest {

  private WorkflowDefinitionService service;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    service = mock(WorkflowDefinitionService.class);
    mvc =
        MockMvcBuilders.standaloneSetup(new WorkflowController(service))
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
    return req.contentType(MediaType.APPLICATION_JSON).content("{\"workflowKey\":\"admission\"}");
  }

  @Test
  void nonAdminRolesCannotChangeWorkflows() throws Exception {
    for (String role : new String[] {"TEACHER", "ACCOUNTANT", "RECEPTION", "PARENT"}) {
      mvc.perform(as(post("/api/workflows"), role, null)).andExpect(status().isForbidden());
      mvc.perform(as(put("/api/workflows/admission"), role, null)).andExpect(status().isForbidden());
    }
    verify(service, never()).save(anyString(), anyString(), any());
  }

  @Test
  void adminRolesAndPermissionGrantCanWrite() throws Exception {
    mvc.perform(as(put("/api/workflows/admission"), "PRINCIPAL", null)).andExpect(status().isOk());
    mvc.perform(as(put("/api/workflows/admission"), "OWNER", null)).andExpect(status().isOk());
    mvc.perform(as(post("/api/workflows"), "RECEPTION", "MANAGE_INSTITUTION_SETTINGS"))
        .andExpect(status().isOk());
  }

  @Test
  void readsStayOpen() throws Exception {
    mvc.perform(as(get("/api/workflows/admission"), "TEACHER", null)).andExpect(status().isOk());
  }
}
