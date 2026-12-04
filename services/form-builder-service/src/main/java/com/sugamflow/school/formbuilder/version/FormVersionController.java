package com.sugamflow.school.formbuilder.version;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Version, resolve and import-template endpoints. Writes are covered by the /api/forms write guard. */
@RestController
@RequestMapping("/api/forms/{formKey}")
public class FormVersionController {

  private static final String XLSX =
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  private final FormVersionService service;

  public FormVersionController(FormVersionService service) {
    this.service = service;
  }

  @GetMapping("/versions")
  public ApiResponse<List<Map<String, Object>>> list(@PathVariable("formKey") String formKey) {
    return ApiResponse.ok(service.list(org(), formKey));
  }

  @GetMapping("/versions/{version}")
  public ApiResponse<Map<String, Object>> get(
      @PathVariable("formKey") String formKey, @PathVariable("version") int version) {
    return ApiResponse.ok(service.get(org(), formKey, version));
  }

  @PostMapping("/versions")
  public ApiResponse<Map<String, Object>> createDraft(
      @PathVariable("formKey") String formKey, @RequestBody(required = false) Map<String, Object> body) {
    return ApiResponse.ok(
        service.createDraft(org(), formKey, body == null ? Map.of() : body, TenantContext.require().userId()));
  }

  @PutMapping("/versions/{version}")
  public ApiResponse<Map<String, Object>> updateDraft(
      @PathVariable("formKey") String formKey,
      @PathVariable("version") int version,
      @RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.updateDraft(org(), formKey, version, body));
  }

  @PostMapping("/versions/{version}/publish")
  public ApiResponse<Map<String, Object>> publish(
      @PathVariable("formKey") String formKey, @PathVariable("version") int version) {
    TenantScope scope = TenantContext.require();
    return ApiResponse.ok(service.publish(scope.organizationId(), formKey, version, scope.userId()));
  }

  @PostMapping("/versions/{version}/archive")
  public ApiResponse<Map<String, Object>> archive(
      @PathVariable("formKey") String formKey, @PathVariable("version") int version) {
    return ApiResponse.ok(service.archive(org(), formKey, version));
  }

  @GetMapping("/resolve")
  public ApiResponse<Map<String, Object>> resolve(
      @PathVariable("formKey") String formKey,
      @RequestParam(name = "branchId", required = false) String branchId,
      @RequestParam(name = "academicSessionId", required = false) String academicSessionId) {
    TenantScope scope = TenantContext.require();
    return ApiResponse.ok(
        service.resolve(
            scope.organizationId(),
            formKey,
            branchId != null ? branchId : scope.branchId(),
            academicSessionId != null ? academicSessionId : scope.academicSessionId()));
  }

  @GetMapping("/import-template")
  public ResponseEntity<byte[]> importTemplate(
      @PathVariable("formKey") String formKey,
      @RequestParam(name = "version", required = false) Integer version) {
    byte[] bytes = service.importTemplate(org(), formKey, version);
    return ResponseEntity.ok()
        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + formKey + "-import-template.xlsx\"")
        .contentType(MediaType.parseMediaType(XLSX))
        .body(bytes);
  }

  private static String org() {
    return TenantContext.require().organizationId();
  }
}
