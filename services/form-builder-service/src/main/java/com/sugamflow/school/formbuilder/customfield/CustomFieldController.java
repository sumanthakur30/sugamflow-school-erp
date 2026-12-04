package com.sugamflow.school.formbuilder.customfield;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.common.customfield.CustomFieldSpec;
import com.sugamflow.school.common.customfield.CustomFieldValidator;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Reads are open to every signed-in caller (the student form needs the definitions); writes are
 * covered by the existing {@code /api/forms/**} config write guard.
 */
@RestController
@RequestMapping("/api/forms/custom-fields")
public class CustomFieldController {

  private final CustomFieldService service;

  public CustomFieldController(CustomFieldService service) {
    this.service = service;
  }

  @GetMapping("/types")
  public ApiResponse<List<Map<String, Object>>> types() {
    return ApiResponse.ok(CustomFieldService.typeCatalog());
  }

  @GetMapping
  public ApiResponse<List<Map<String, Object>>> list(
      @RequestParam(value = "entity", required = false) String entity,
      @RequestParam(value = "includeArchived", defaultValue = "false") boolean includeArchived) {
    return ApiResponse.ok(service.list(org(), entity, includeArchived));
  }

  @GetMapping("/quota")
  public ApiResponse<Map<String, Object>> quota(
      @RequestParam(value = "entity", required = false) String entity) {
    return ApiResponse.ok(service.quota(org(), entity));
  }

  @PostMapping
  public ApiResponse<Map<String, Object>> create(
      @RequestParam(value = "entity", required = false) String entity,
      @RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.create(org(), entity, user(), body));
  }

  @PutMapping("/{key}")
  public ApiResponse<Map<String, Object>> update(
      @PathVariable("key") String key,
      @RequestParam(value = "entity", required = false) String entity,
      @RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.update(org(), entity, user(), key, body));
  }

  @DeleteMapping("/{key}")
  public ApiResponse<Map<String, Object>> archive(
      @PathVariable("key") String key,
      @RequestParam(value = "entity", required = false) String entity) {
    return ApiResponse.ok(service.archive(org(), entity, user(), key));
  }

  @PostMapping("/{key}/restore")
  public ApiResponse<Map<String, Object>> restore(
      @PathVariable("key") String key,
      @RequestParam(value = "entity", required = false) String entity) {
    return ApiResponse.ok(service.restore(org(), entity, user(), key));
  }

  /** Dry-run of the server validator for the caller's role; stores nothing. */
  @PostMapping("/validate")
  public ApiResponse<Map<String, Object>> validate(
      @RequestParam(value = "entity", required = false) String entity,
      @RequestBody Map<String, Object> body) {
    List<CustomFieldSpec> specs = CustomFieldSpec.fromMaps(service.list(org(), entity, false));
    @SuppressWarnings("unchecked")
    Map<String, Object> values =
        body.get("values") instanceof Map<?, ?> m ? (Map<String, Object>) m : Map.of();
    CustomFieldValidator.Result result =
        CustomFieldValidator.validate(specs, values, TenantContext.require());
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("valid", result.ok());
    out.put("accepted", result.accepted());
    out.put("errors", result.errors());
    out.put("ignored", result.ignored());
    return ApiResponse.ok(out);
  }

  private static String org() {
    return TenantContext.require().organizationId();
  }

  private static String user() {
    TenantScope scope = TenantContext.require();
    return scope.userId();
  }
}
