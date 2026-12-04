package com.sugamflow.school.formbuilder.customfield;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sugamflow.school.common.tenant.TenantFilter;
import com.sugamflow.school.formbuilder.config.ConfigWriteGuardConfig;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class CustomFieldControllerTest {

  private CustomFieldService service;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    service = mock(CustomFieldService.class);
    mvc =
        MockMvcBuilders.standaloneSetup(new CustomFieldController(service))
            .setControllerAdvice(new CustomFieldExceptionHandler())
            .addFilters(new TenantFilter())
            .addInterceptors(ConfigWriteGuardConfig.guard(true))
            .build();
  }

  private static MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder req, String role) {
    return req.header("X-Tenant-Id", "demo-school")
        .header("X-Auth-Role", role)
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"key\":\"house\",\"label\":\"House\",\"type\":\"TEXT\"}");
  }

  @Test
  void anyRoleCanReadDefinitions() throws Exception {
    when(service.list(eq("demo-school"), isNull(), anyBoolean())).thenReturn(List.of(Map.of("key", "house")));
    mvc.perform(as(get("/api/forms/custom-fields"), "TEACHER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data[0].key").value("house"));
  }

  @Test
  void teacherCannotWriteButAdminCan() throws Exception {
    mvc.perform(as(post("/api/forms/custom-fields"), "TEACHER")).andExpect(status().isForbidden());
    verify(service, never()).create(anyString(), any(), any(), any());
    when(service.create(eq("demo-school"), any(), any(), any())).thenReturn(Map.of("key", "house"));
    mvc.perform(as(post("/api/forms/custom-fields"), "SCHOOL_ADMIN")).andExpect(status().isOk());
  }

  @Test
  void quotaAndValidationErrorsMapToHttpStatus() throws Exception {
    when(service.create(anyString(), any(), any(), any()))
        .thenThrow(new CustomFieldException(HttpStatus.CONFLICT, "QUOTA_EXCEEDED", "Custom field limit reached"));
    mvc.perform(as(post("/api/forms/custom-fields"), "SCHOOL_ADMIN"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.success").value(false))
        .andExpect(jsonPath("$.data.code").value("QUOTA_EXCEEDED"));
  }

  @Test
  void validateEndpointRunsTheServerValidatorForTheCallerRole() throws Exception {
    when(service.list(eq("demo-school"), isNull(), anyBoolean()))
        .thenReturn(List.of(Map.of("key", "aadhaar", "label", "Aadhaar", "type", "AADHAAR", "required", true)));
    mvc.perform(
            get("/api/forms/custom-fields").header("X-Tenant-Id", "demo-school").header("X-Auth-Role", "TEACHER"))
        .andExpect(status().isOk());
    mvc.perform(
            post("/api/forms/custom-fields/validate")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "TEACHER")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"values\":{\"aadhaar\":\"123\"}}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.valid").value(false))
        .andExpect(jsonPath("$.data.errors.aadhaar").exists());
  }
}
