package com.sugamflow.school.workflow.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.workflow.service.WorkflowRuntimeService;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workflows/runtime")
public class WorkflowRuntimeController {

  private final WorkflowRuntimeService runtime;

  public WorkflowRuntimeController(WorkflowRuntimeService runtime) {
    this.runtime = runtime;
  }

  @PostMapping("/instances")
  public ApiResponse<Map<String, Object>> start(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(runtime.start(body));
  }

  @GetMapping("/instances/{id}")
  public ApiResponse<Map<String, Object>> get(@PathVariable("id") UUID id) {
    return ApiResponse.ok(runtime.getInstance(id));
  }

  @GetMapping("/instances/{id}/history")
  public ApiResponse<List<Map<String, Object>>> history(@PathVariable("id") UUID id) {
    return ApiResponse.ok(runtime.history(id));
  }

  @GetMapping("/inbox")
  public ApiResponse<List<Map<String, Object>>> inbox(
      @RequestParam(required = false) String role,
      @RequestParam(required = false) String status) {
    return ApiResponse.ok(runtime.inbox(role, status));
  }

  @GetMapping("/inbox/count")
  public ApiResponse<Map<String, Object>> inboxCount() {
    return ApiResponse.ok(runtime.inboxCount());
  }

  @PostMapping("/tasks/{taskId}/decide")
  public ApiResponse<Map<String, Object>> decide(
      @PathVariable("taskId") UUID taskId, @RequestBody Map<String, Object> body) {
    return ApiResponse.ok(runtime.decideTask(taskId, body));
  }

  @PostMapping("/sync")
  public ApiResponse<Map<String, Object>> syncFromDomain(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(runtime.syncFromDomain(body));
  }

  @PostMapping("/escalate-due")
  public ApiResponse<Map<String, Object>> escalateDue() {
    return ApiResponse.ok(runtime.escalateDue());
  }
}
