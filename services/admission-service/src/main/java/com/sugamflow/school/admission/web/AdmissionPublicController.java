package com.sugamflow.school.admission.web;

import com.sugamflow.school.admission.service.AdmissionApplicationService;
import com.sugamflow.school.admission.service.PublicCustomFormService;
import com.sugamflow.school.common.api.ApiResponse;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Unauthenticated online admission from the School Website Platform. Organization must already be
 * resolved by website host mapping on the client; server still validates feature flags.
 */
@RestController
@RequestMapping("/api/admission/public")
public class AdmissionPublicController {

  private final AdmissionApplicationService service;
  private final PublicCustomFormService publicForms;

  public AdmissionPublicController(
      AdmissionApplicationService service, PublicCustomFormService publicForms) {
    this.service = service;
    this.publicForms = publicForms;
  }

  @GetMapping("/form")
  public ApiResponse<Map<String, Object>> form(
      @RequestParam("organizationId") String organizationId,
      @RequestParam(value = "branchId", required = false) String branchId) {
    return ApiResponse.ok(service.publicFormSchema(organizationId, branchId));
  }

  @PostMapping("/apply")
  public ApiResponse<Map<String, Object>> apply(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.submitFromWebsite(body));
  }

  @GetMapping("/forms/{slug}")
  public ApiResponse<Map<String, Object>> customForm(
      @PathVariable("slug") String slug,
      @RequestParam("organizationId") String organizationId,
      @RequestParam(value = "branchId", required = false) String branchId) {
    return ApiResponse.ok(publicForms.schema(organizationId, slug, branchId));
  }

  @PostMapping("/forms/{slug}/submit")
  public ApiResponse<Map<String, Object>> submitCustomForm(
      @PathVariable("slug") String slug, @RequestBody Map<String, Object> body) {
    Map<String, Object> payload =
        body == null ? new java.util.LinkedHashMap<>() : new java.util.LinkedHashMap<>(body);
    payload.put("slug", slug);
    return ApiResponse.ok(publicForms.submitWithOptionalApplication(payload));
  }

  @PostMapping("/forms/payment/confirm")
  public ApiResponse<Map<String, Object>> confirmPayment(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(publicForms.confirmPayment(body == null ? Map.of() : body));
  }
}
