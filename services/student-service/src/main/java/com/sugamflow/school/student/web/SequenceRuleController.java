package com.sugamflow.school.student.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.student.service.SequenceNumberService;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/student/sequence-rules")
public class SequenceRuleController {

  private final SequenceNumberService service;

  public SequenceRuleController(SequenceNumberService service) {
    this.service = service;
  }

  @GetMapping
  public ApiResponse<List<Map<String, Object>>> list() {
    return ApiResponse.ok(service.listRules());
  }

  @GetMapping("/{key}")
  public ApiResponse<Map<String, Object>> get(@PathVariable("key") String key) {
    return ApiResponse.ok(service.getRule(key));
  }

  @PutMapping("/{key}")
  public ApiResponse<Map<String, Object>> upsert(
      @PathVariable("key") String key, @RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.upsertRule(key, body));
  }

  @GetMapping("/{key}/preview")
  public ApiResponse<Map<String, Object>> preview(
      @PathVariable("key") String key,
      @RequestParam(name = "seq", defaultValue = "1") long seq,
      @RequestParam(name = "branch", required = false) String branch) {
    return ApiResponse.ok(service.preview(key, branch, seq));
  }

  @PostMapping("/{key}/next")
  public ApiResponse<Map<String, Object>> next(
      @PathVariable("key") String key,
      @RequestParam(name = "branch", required = false) String branch) {
    return ApiResponse.ok(service.nextValue(key, branch));
  }
}