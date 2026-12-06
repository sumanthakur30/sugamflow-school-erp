package com.sugamflow.school.settings.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.settings.service.InstitutionProfileService;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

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
    try {
      return ApiResponse.ok(service.save(body));
    } catch (SecurityException ex) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage());
    }
  }

  /**
   * Effective terminology map (mode defaults ⊕ tenant overrides). Pass {@code detail=true} for
   * defaults/overrides/keys used by Settings editors.
   */
  @GetMapping("/terminology")
  public ApiResponse<?> terminology(
      @RequestParam(name = "detail", required = false, defaultValue = "false") boolean detail) {
    if (detail) {
      return ApiResponse.ok(service.terminologyDetail());
    }
    return ApiResponse.ok(service.terminology());
  }

  /**
   * Replace overrides or reset to mode defaults. Body: {@code { "overrides": { "class": "Grade" } }}
   * or {@code { "reset": true }}. Also accepted via profile PUT {@code terminology} /
   * {@code resetTerminology}.
   */
  @PutMapping("/terminology")
  public ApiResponse<Map<String, Object>> saveTerminology(
      @RequestBody(required = false) Map<String, Object> body) {
    try {
      return ApiResponse.ok(service.saveTerminology(body == null ? Map.of() : body));
    } catch (SecurityException ex) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage());
    }
  }
}
