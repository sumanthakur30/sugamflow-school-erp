package com.sugamflow.school.exam.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.exam.service.CbcsGpaService;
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
@RequestMapping("/api/exam/cbcs")
public class CbcsGpaController {

  private final CbcsGpaService service;

  public CbcsGpaController(CbcsGpaService service) {
    this.service = service;
  }

  @PostMapping("/gpa")
  public ApiResponse<Map<String, Object>> compute(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.computeAndStore(body));
  }

  @GetMapping("/gpa")
  public ApiResponse<List<Map<String, Object>>> list(
      @RequestParam(name = "studentId") UUID studentId) {
    return ApiResponse.ok(service.listGpa(studentId));
  }

  @GetMapping("/transcript")
  public ApiResponse<Map<String, Object>> transcript(
      @RequestParam(name = "studentId") UUID studentId) {
    return ApiResponse.ok(service.transcriptPreview(studentId));
  }

  @GetMapping("/backlogs")
  public ApiResponse<List<Map<String, Object>>> backlogs(
      @RequestParam(name = "studentId") UUID studentId,
      @RequestParam(name = "status", required = false) String status) {
    return ApiResponse.ok(service.listBacklogs(studentId, status));
  }

  @PostMapping("/backlogs/{id}/clear")
  public ApiResponse<Map<String, Object>> clear(
      @PathVariable("id") UUID id, @RequestBody(required = false) Map<String, Object> body) {
    return ApiResponse.ok(service.clearBacklog(id, body));
  }

  @PostMapping("/eligibility")
  public ApiResponse<Map<String, Object>> eligibility(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.examEligibility(body));
  }
}
