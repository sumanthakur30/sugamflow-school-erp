package com.sugamflow.school.student.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.student.parent.ParentAccountService;
import java.util.Map;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/student/parent-accounts")
public class ParentAccountController {

  private final ParentAccountService service;

  public ParentAccountController(ParentAccountService service) {
    this.service = service;
  }

  @PostMapping("/generate")
  public ApiResponse<Map<String, Object>> generate(@RequestBody(required = false) Map<String, Object> body) {
    return ApiResponse.ok(service.generate(body == null ? Map.of() : body));
  }
}
