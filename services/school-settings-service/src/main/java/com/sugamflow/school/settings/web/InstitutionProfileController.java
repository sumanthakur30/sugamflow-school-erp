package com.sugamflow.school.settings.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.settings.service.InstitutionProfileService;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/config/institution")
public class InstitutionProfileController {

  private final InstitutionProfileService service;

  public InstitutionProfileController(InstitutionProfileService service) {
    this.service = service;
  }

  @GetMapping("/profile")
  public ApiResponse<Map<String, Object>> get() {
    return ApiResponse.ok(service.get());
  }

  @PutMapping("/profile")
  public ApiResponse<Map<String, Object>> save(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.save(body));
  }

  @GetMapping("/terminology")
  public ApiResponse<Map<String, String>> terminology() {
    return ApiResponse.ok(service.terminology());
  }
}
