package com.sugamflow.school.student.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.student.parent.ParentAccountService;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/student/parent-accounts")
public class ParentAccountController {

  private final ParentAccountService service;

  public ParentAccountController(ParentAccountService service) {
    this.service = service;
  }

  @GetMapping
  public ApiResponse<Map<String, Object>> list(
      @RequestParam(value = "q", required = false) String query) {
    return ApiResponse.ok(service.listParents(query));
  }

  @PostMapping("/generate")
  public ApiResponse<Map<String, Object>> generate(@RequestBody(required = false) Map<String, Object> body) {
    return ApiResponse.ok(service.generate(body == null ? Map.of() : body));
  }

  @PostMapping("/link")
  public ApiResponse<Map<String, Object>> link(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.link(body == null ? Map.of() : body));
  }

  @PostMapping("/unlink")
  public ApiResponse<Map<String, Object>> unlink(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.unlink(body == null ? Map.of() : body));
  }

  @PostMapping("/merge")
  public ApiResponse<Map<String, Object>> merge(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.merge(body == null ? Map.of() : body));
  }
}
