package com.sugamflow.school.settings.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.catalog.ModuleDependencyCatalog;
import com.sugamflow.school.settings.catalog.SettingFieldCatalog;
import com.sugamflow.school.settings.integration.AttendanceBiometricSyncClient;
import com.sugamflow.school.settings.integration.AuditClient;
import com.sugamflow.school.settings.model.DisableMode;
import com.sugamflow.school.settings.model.ModuleSettings;
import com.sugamflow.school.settings.service.SettingsConfigService;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/config/modules")
public class ModuleSettingsController {

  private final SettingsConfigService store;
  private final AuditClient auditClient;
  private final AttendanceBiometricSyncClient biometricSync;

  public ModuleSettingsController(
      SettingsConfigService store,
      AuditClient auditClient,
      AttendanceBiometricSyncClient biometricSync) {
    this.store = store;
    this.auditClient = auditClient;
    this.biometricSync = biometricSync;
  }

  @GetMapping
  public ApiResponse<List<String>> listModules() {
    return ApiResponse.ok(SettingsConfigService.MODULE_KEYS);
  }

  @GetMapping("/schema")
  public ApiResponse<Map<String, Object>> schema() {
    return ApiResponse.ok(buildSchema());
  }

  @GetMapping("/catalog/schema")
  public ApiResponse<Map<String, Object>> schemaCatalog() {
    return ApiResponse.ok(buildSchema());
  }

  @GetMapping("/{moduleKey}")
  public ApiResponse<ModuleSettings> get(@PathVariable("moduleKey") String moduleKey) {
    TenantScope t = TenantContext.require();
    return ApiResponse.ok(
        store.getModule(moduleKey, t.organizationId(), t.branchId(), t.academicSessionId()));
  }

  @GetMapping("/{moduleKey}/access")
  public ApiResponse<Map<String, Object>> access(@PathVariable("moduleKey") String moduleKey) {
    TenantScope t = TenantContext.require();
    ModuleSettings ms =
        store.getModule(moduleKey, t.organizationId(), t.branchId(), t.academicSessionId());
    boolean enabled = ms.isEnabled();
    DisableMode mode = ms.resolvedDisableMode();
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("moduleKey", moduleKey);
    out.put("enabled", enabled);
    out.put("disableMode", mode.name());
    out.put("writable", enabled || !mode.blocksWrites());
    out.put("readable", enabled || !mode.blocksReads());
    out.put("hideFromNav", !enabled && mode.hideFromNav());
    out.put("resolvedFrom", ms.getResolvedFrom());
    out.put("dependencyWarnings", ModuleDependencyCatalog.dependentsOf(moduleKey));
    return ApiResponse.ok(out);
  }

  @PutMapping("/{moduleKey}")
  public ApiResponse<ModuleSettings> save(
      @PathVariable("moduleKey") String moduleKey, @RequestBody ModuleSettings body) {
    TenantScope t = TenantContext.require();
    if ("attendance".equals(moduleKey) && body.getSettings() != null) {
      SettingsConfigService.normalizeAttendanceLateAliasOnSave(body.getSettings());
    }
    List<String> problems = SettingFieldCatalog.validate(moduleKey, body.getSettings());
    if (!problems.isEmpty()) {
      throw new SettingsValidationException(problems);
    }
    ModuleSettings before =
        store.getModule(moduleKey, t.organizationId(), t.branchId(), t.academicSessionId());
    body.setModuleKey(moduleKey);
    body.setOrganizationId(t.organizationId());
    body.setBranchId(t.branchId());
    body.setAcademicSessionId(t.academicSessionId());
    if (body.getDisableMode() == null || body.getDisableMode().isBlank()) {
      Object fromPayload =
          body.getSettings() == null ? null : body.getSettings().get("disableMode");
      body.setDisableMode(
          fromPayload == null ? before.getDisableMode() : DisableMode.from(fromPayload).name());
    }
    ModuleSettings saved = store.saveModule(body);
    auditClient.recordChange(
        "MODULE_SETTINGS",
        moduleKey,
        before,
        saved,
        "Module settings saved: " + moduleKey);
    if ("attendance".equals(moduleKey) && saved.getSettings() != null) {
      biometricSync.syncSchoolDay(t, saved.getSettings());
    }
    return ApiResponse.ok(saved);
  }

  private Map<String, Object> buildSchema() {
    Map<String, Object> catalog = new LinkedHashMap<>();
    for (String key : SettingsConfigService.MODULE_KEYS) {
      Map<String, Object> entry = new LinkedHashMap<>();
      entry.put("title", key.substring(0, 1).toUpperCase() + key.substring(1).replace('_', ' ') + " Settings");
      entry.put("configurable", true);
      entry.put("fields", SettingFieldCatalog.fieldsFor(key));
      entry.put("disableModes", List.of(
          DisableMode.HIDE_NAV_READ_HISTORY.name(),
          DisableMode.READ_ONLY.name(),
          DisableMode.HARD_BLOCK.name()));
      entry.put("dependents", ModuleDependencyCatalog.dependentsOf(key));
      catalog.put(key, entry);
    }
    return catalog;
  }

  @ExceptionHandler(SettingsValidationException.class)
  public ResponseEntity<ApiResponse<List<String>>> invalid(SettingsValidationException e) {
    return ResponseEntity.badRequest()
        .body(new ApiResponse<>(false, e.problems(), "Not saved. " + e.getMessage()));
  }

  @ExceptionHandler(ModuleDisabledException.class)
  public ResponseEntity<ApiResponse<Map<String, Object>>> disabled(ModuleDisabledException e) {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("code", "MODULE_DISABLED");
    body.put("moduleKey", e.getModuleKey());
    body.put("disableMode", e.getDisableMode());
    return ResponseEntity.status(HttpStatus.FORBIDDEN)
        .body(new ApiResponse<>(false, body, "MODULE_DISABLED"));
  }
}
