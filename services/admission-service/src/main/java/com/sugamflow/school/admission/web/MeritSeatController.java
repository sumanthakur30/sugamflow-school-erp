package com.sugamflow.school.admission.web;

import com.sugamflow.school.admission.service.MeritSeatService;
import com.sugamflow.school.common.api.ApiResponse;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admission/merit")
public class MeritSeatController {

  private final MeritSeatService service;

  public MeritSeatController(MeritSeatService service) {
    this.service = service;
  }

  @GetMapping("/desk")
  public ApiResponse<Map<String, Object>> desk(@RequestParam(required = false) String classLabel) {
    return ApiResponse.ok(service.desk(classLabel));
  }

  @GetMapping("/pools")
  public ApiResponse<List<Map<String, Object>>> pools() {
    return ApiResponse.ok(service.listPools());
  }

  @PutMapping("/pools")
  public ApiResponse<Map<String, Object>> upsertPool(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.upsertPool(body == null ? Map.of() : body));
  }

  @DeleteMapping("/pools/{poolId}")
  public ApiResponse<Map<String, Object>> deletePool(@PathVariable("poolId") UUID poolId) {
    return ApiResponse.ok(service.deletePool(poolId));
  }

  @PostMapping("/pools/{poolId}/rank")
  public ApiResponse<Map<String, Object>> rankAndFill(@PathVariable("poolId") UUID poolId) {
    return ApiResponse.ok(service.rankAndFill(poolId));
  }

  @PutMapping("/applications/{applicationId}/score")
  public ApiResponse<Map<String, Object>> setScore(
      @PathVariable("applicationId") UUID applicationId,
      @RequestBody(required = false) Map<String, Object> body) {
    return ApiResponse.ok(service.setScore(applicationId, body == null ? Map.of() : body));
  }

  @PutMapping("/applications/{applicationId}/seat-status")
  public ApiResponse<Map<String, Object>> setSeatStatus(
      @PathVariable("applicationId") UUID applicationId,
      @RequestBody(required = false) Map<String, Object> body) {
    return ApiResponse.ok(service.setSeatStatus(applicationId, body == null ? Map.of() : body));
  }
}