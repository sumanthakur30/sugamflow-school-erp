package com.sugamflow.school.workflow.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sugamflow.school.common.tenant.TenantFilter;
import com.sugamflow.school.workflow.config.ConfigWriteGuardConfig;
import com.sugamflow.school.workflow.service.WorkflowRuntimeService;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class WorkflowRuntimeControllerTest {

  private WorkflowRuntimeService runtime;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    runtime = mock(WorkflowRuntimeService.class);
    mvc =
        MockMvcBuilders.standaloneSetup(new WorkflowRuntimeController(runtime))
            .addFilters(new TenantFilter())
            .addInterceptors(ConfigWriteGuardConfig.guard(true))
            .build();
  }

  @Test
  void runtimeWritesStayOpenForNonAdminRoles() throws Exception {
    when(runtime.start(anyMap())).thenReturn(Map.of("status", "RUNNING"));
    when(runtime.inbox(any(), any())).thenReturn(List.of());
    when(runtime.inboxCount()).thenReturn(Map.of("pending", 0));
    when(runtime.decideTask(any(), anyMap())).thenReturn(Map.of("status", "COMPLETED"));

    mvc.perform(
            post("/api/workflows/runtime/instances")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "ACCOUNTANT")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    "{\"workflowKey\":\"fee_concession\",\"entityType\":\"FEE_ADJUSTMENT\",\"entityId\":\"1\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.success").value(true));

    mvc.perform(
            get("/api/workflows/runtime/inbox")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "ACCOUNTANT"))
        .andExpect(status().isOk());

    UUID taskId = UUID.randomUUID();
    mvc.perform(
            post("/api/workflows/runtime/tasks/" + taskId + "/decide")
                .header("X-Tenant-Id", "demo-school")
                .header("X-Auth-Role", "TEACHER")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"action\":\"APPROVE\"}"))
        .andExpect(status().isOk());
  }
}
