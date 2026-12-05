package com.sugamflow.school.student.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.student.service.WellnessService;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/student/wellness")
public class WellnessController {

  private final WellnessService service;

  public WellnessController(WellnessService service) {
    this.service = service;
  }

  @GetMapping("/desk")
  public ApiResponse<Map<String, Object>> desk(@RequestParam Map<String, String> query) {
    return ApiResponse.ok(service.desk(query == null ? Map.of() : query));
  }

  @GetMapping("/students")
  public ApiResponse<List<Map<String, Object>>> students(
      @RequestParam(required = false) String q) {
    return ApiResponse.ok(service.searchStudents(q));
  }

  @PostMapping("/records")
  public ApiResponse<Map<String, Object>> create(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.create(body == null ? Map.of() : body));
  }

  @PutMapping("/records/{id}")
  public ApiResponse<Map<String, Object>> update(
      @PathVariable("id") UUID id, @RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.update(id, body == null ? Map.of() : body));
  }
}
