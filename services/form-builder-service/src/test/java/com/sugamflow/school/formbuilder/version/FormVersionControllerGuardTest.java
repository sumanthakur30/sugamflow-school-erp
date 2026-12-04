package com.sugamflow.school.formbuilder.version;

import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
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

class FormVersionControllerGuardTest {

  private FormVersionService service;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    service = mock(FormVersionService.class);
    mvc =
        MockMvcBuilders.standaloneSetup(new FormVersionController(service))
            .setControllerAdvice(new FormVersionExceptionHandler())
            .addFilters(new TenantFilter())
            .addInterceptors(ConfigWriteGuardConfig.guard(true))
            .build();
  }

  private static MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder req, String role) {
    return req.header("X-Tenant-Id", "demo-school")
        .header("X-Auth-Role", role)
        .contentType(MediaType.APPLICATION_JSON)
        .content("{}");
  }

  @Test
  void teacherCannotPublishOrCreateDrafts() throws Exception {
    mvc.perform(as(post("/api/forms/student_master/versions/1/publish"), "TEACHER"))
        .andExpect(status().isForbidden());
    mvc.perform(as(post("/api/forms/student_master/versions"), "TEACHER")).andExpect(status().isForbidden());
    verify(service, never()).publish(anyString(), anyString(), anyInt(), anyString());
  }

  @Test
  void ownerCanPublishAndStaffCanReadVersions() throws Exception {
    when(service.publish("demo-school", "student_master", 1, null)).thenReturn(Map.of("status", "PUBLISHED"));
    mvc.perform(as(post("/api/forms/student_master/versions/1/publish"), "SHOP_OWNER"))
        .andExpect(status().isOk());

    when(service.list("demo-school", "student_master")).thenReturn(List.of());
    mvc.perform(as(get("/api/forms/student_master/versions"), "TEACHER")).andExpect(status().isOk());
  }

  @Test
  void versionErrorsMapToTheirStatusAndCode() throws Exception {
    when(service.archive("demo-school", "student_master", 1))
        .thenThrow(new FormVersionException(HttpStatus.CONFLICT, "LIVE_VERSION", "live"));
    mvc.perform(as(post("/api/forms/student_master/versions/1/archive"), "SHOP_OWNER"))
        .andExpect(status().isConflict())
        .andExpect(content().string(org.hamcrest.Matchers.containsString("LIVE_VERSION")));
  }
}
