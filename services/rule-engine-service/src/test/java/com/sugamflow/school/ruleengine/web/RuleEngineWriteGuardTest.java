package com.sugamflow.school.ruleengine.web;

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
import com.sugamflow.school.ruleengine.config.ConfigWriteGuardConfig;
import com.sugamflow.school.ruleengine.service.BusinessRuleService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class RuleEngineWriteGuardTest {

  private BusinessRuleService service;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    service = mock(BusinessRuleService.class);
    mvc =
        MockMvcBuilders.standaloneSetup(new RuleEngineController(service))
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
    return req.contentType(MediaType.APPLICATION_JSON).content("{\"id\":\"r1\"}");
  }

  @Test
  void teacherCannotCreateOrEditRules() throws Exception {
    mvc.perform(as(post("/api/rules"), "TEACHER", null)).andExpect(status().isForbidden());
    mvc.perform(as(put("/api/rules/r1"), "TEACHER", null)).andExpect(status().isForbidden());
    verify(service, never()).save(anyString(), anyString(), any());
  }

  @Test
  void evaluateStaysOpenForEveryStaffRole() throws Exception {
    mvc.perform(as(post("/api/rules/evaluate"), "TEACHER", null)).andExpect(status().isOk());
    mvc.perform(as(post("/api/rules/evaluate"), "ACCOUNTANT", null)).andExpect(status().isOk());
  }

  @Test
  void adminCanWriteAndAnyoneCanRead() throws Exception {
    mvc.perform(as(put("/api/rules/r1"), "SUPER_ADMIN", null)).andExpect(status().isOk());
    mvc.perform(as(get("/api/rules/r1"), "TEACHER", null)).andExpect(status().isOk());
  }
}
