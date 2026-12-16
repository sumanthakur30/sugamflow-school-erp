package com.sugamflow.school.settings.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.catalog.ModuleDependencyCatalog;
import com.sugamflow.school.settings.catalog.SettingFieldCatalog;
import com.sugamflow.school.settings.config.SettingsProperties;
import com.sugamflow.school.settings.integration.AttendanceBiometricSyncClient;
import com.sugamflow.school.settings.integration.AuditClient;
import com.sugamflow.school.settings.model.DisableMode;
import com.sugamflow.school.settings.model.ModulePeek;
import com.sugamflow.school.settings.model.ModuleSettings;
import com.sugamflow.school.settings.model.ScopeTier;
import com.sugamflow.school.settings.service.SettingsConfigService;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/config/modules")
public class ModuleSettingsController {

  private final SettingsConfigService store;
  private final AuditClient auditClient;
  private final AttendanceBiometricSyncClient biometricSync;
  private final SettingsProperties properties;

  public ModuleSettingsController(
      SettingsConfigService store,
      AuditClient auditClient,
      AttendanceBiometricSyncClient biometricSync) {
    this(store, auditClient, biometricSync, new SettingsProperties());
  }

  @Autowired
  public ModuleSettingsController(
      SettingsConfigService store,
      AuditClient auditClient,
      AttendanceBiometricSyncClient biometricSync,
      SettingsProperties properties) {
    this.store = store;
    this.auditClient = auditClient;
    this.biometricSync = biometricSync;
    this.properties = properties;
  }

  private boolean scopeTiersEnabled() {
    return properties.getScopeTiers().isEnabled();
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

  /** Whether the tier-aware read and write endpoints are on. Absent on older servers (404). */
  @GetMapping("/catalog/scope-tiers")
  public ApiResponse<Map<String, Object>> scopeTiers() {
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("enabled", scopeTiersEnabled());
    out.put("tiers", List.of(ScopeTier.SESSION.name(), ScopeTier.CAMPUS.name(), ScopeTier.ORG.name()));
    out.put("defaultWriteTier", ScopeTier.SESSION.name());
    return ApiResponse.ok(out);
  }

  /** Non-seeding read: the resolved document and which tiers hold a row. */
  @GetMapping(value = "/{moduleKey}", params = "peek=true")
  public ApiResponse<ModulePeek> peek(@PathVariable("moduleKey") String moduleKey) {
    requireScopeTiers();
    TenantScope t = TenantContext.require();
    return ApiResponse.ok(
        store.peekModule(moduleKey, t.organizationId(), t.branchId(), t.academicSessionId()));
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
      @PathVariable("moduleKey") String moduleKey,
      @RequestBody ModuleSettings body,
      @RequestParam(name = "tier", required = false) String tierParam) {
    TenantScope t = TenantContext.require();
    ScopeTier tier = parseTier(tierParam);
    if (tier != ScopeTier.SESSION) {
      requireScopeTiers();
      return saveAtTier(moduleKey, body, tier, t);
    }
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
    if (scopeTiersEnabled()) {
      boolean existed =
          store
              .findTierRow(moduleKey, t.organizationId(), t.branchId(), t.academicSessionId())
              .isPresent();
      auditClient.recordChange(
          "MODULE_SETTINGS",
          moduleKey,
          withTierMarkers(before, ScopeTier.SESSION, t.branchId(), t.academicSessionId(), true),
          withTierMarkers(saved, ScopeTier.SESSION, t.branchId(), t.academicSessionId(), existed),
          "Module settings saved: " + moduleKey);
    } else {
      auditClient.recordChange(
          "MODULE_SETTINGS",
          moduleKey,
          before,
          saved,
          "Module settings saved: " + moduleKey);
    }
    if ("attendance".equals(moduleKey) && saved.getSettings() != null) {
      biometricSync.syncSchoolDay(t, saved.getSettings());
    }
    return ApiResponse.ok(saved);
  }

  /**
   * Writes the campus-wide or school-wide row instead of the caller's (campus, session) row. The
   * "before" snapshot is a non-seeding peek, so this never creates a row at the caller's session
   * tier as a side effect.
   */
  private ApiResponse<ModuleSettings> saveAtTier(
      String moduleKey, ModuleSettings body, ScopeTier tier, TenantScope t) {
    String rowBranch = tier == ScopeTier.ORG ? null : blankToNull(t.branchId());
    if (tier == ScopeTier.CAMPUS && rowBranch == null) {
      throw new ScopeTierException("Select a campus before saving campus-wide settings.");
    }
    if ("attendance".equals(moduleKey) && body.getSettings() != null) {
      SettingsConfigService.normalizeAttendanceLateAliasOnSave(body.getSettings());
    }
    List<String> problems = SettingFieldCatalog.validate(moduleKey, body.getSettings());
    if (!problems.isEmpty()) {
      throw new SettingsValidationException(problems);
    }
    Optional<ModuleSettings> existing =
        store.findTierRow(moduleKey, t.organizationId(), rowBranch, null);
    ModuleSettings before =
        existing.orElseGet(
            () ->
                store
                    .peekModule(moduleKey, t.organizationId(), t.branchId(), t.academicSessionId())
                    .effective());
    body.setModuleKey(moduleKey);
    body.setOrganizationId(t.organizationId());
    body.setBranchId(rowBranch);
    body.setAcademicSessionId(null);
    if (body.getDisableMode() == null || body.getDisableMode().isBlank()) {
      Object fromPayload =
          body.getSettings() == null ? null : body.getSettings().get("disableMode");
      body.setDisableMode(
          fromPayload == null ? before.getDisableMode() : DisableMode.from(fromPayload).name());
    }
    ModuleSettings saved = store.saveModuleExact(body);
    auditClient.recordChange(
        "MODULE_SETTINGS",
        moduleKey,
        withTierMarkers(before, tier, rowBranch, null, existing.isPresent()),
        withTierMarkers(saved, tier, rowBranch, null, true),
        "Module settings saved at " + tier.name() + " tier: " + moduleKey);
    if ("attendance".equals(moduleKey)) {
      ModuleSettings effective =
          store
              .peekModule(moduleKey, t.organizationId(), t.branchId(), t.academicSessionId())
              .effective();
      if (effective.getSettings() != null) {
        biometricSync.syncSchoolDay(t, effective.getSettings());
      }
    }
    return ApiResponse.ok(saved);
  }

  /**
   * Removes the override stored at one tier, so reads fall back to the next wider tier. The tier is
   * required: there is no default, because the default for writes (the session row) is not
   * something to delete by accident.
   */
  @DeleteMapping("/{moduleKey}")
  public ApiResponse<ModulePeek> deleteOverride(
      @PathVariable("moduleKey") String moduleKey,
      @RequestParam(name = "tier", required = false) String tierParam) {
    requireScopeTiers();
    if (tierParam == null || tierParam.isBlank()) {
      throw new ScopeTierException("tier is required (SESSION, CAMPUS or ORG).");
    }
    TenantScope t = TenantContext.require();
    ScopeTier tier = parseTier(tierParam);
    String rowBranch = tier == ScopeTier.ORG ? null : blankToNull(t.branchId());
    String rowSession = tier == ScopeTier.SESSION ? blankToNull(t.academicSessionId()) : null;
    if (rowBranch == null && tier != ScopeTier.ORG) {
      throw new ScopeTierException("Select a campus before removing a campus override.");
    }
    if (tier == ScopeTier.SESSION && rowSession == null) {
      throw new ScopeTierException("Select a session before removing a session override.");
    }
    Optional<ModuleSettings> existing =
        store.findTierRow(moduleKey, t.organizationId(), rowBranch, rowSession);
    if (existing.isEmpty()) {
      throw new OverrideNotFoundException(moduleKey, tier.name());
    }
    store.deleteTierRow(moduleKey, t.organizationId(), rowBranch, rowSession);
    ModulePeek after =
        store.peekModule(moduleKey, t.organizationId(), t.branchId(), t.academicSessionId());
    auditClient.recordChange(
        "MODULE_SETTINGS",
        moduleKey,
        withTierMarkers(existing.get(), tier, rowBranch, rowSession, true),
        withTierMarkers(after.effective(), tier, rowBranch, rowSession, false),
        "Module settings override removed at " + tier.name() + " tier: " + moduleKey);
    return ApiResponse.ok(after);
  }

  private static ScopeTier parseTier(String raw) {
    try {
      return ScopeTier.parse(raw);
    } catch (IllegalArgumentException ex) {
      throw new ScopeTierException(ex.getMessage());
    }
  }

  private void requireScopeTiers() {
    if (!scopeTiersEnabled()) {
      throw new ScopeTiersDisabledException();
    }
  }

  /**
   * The audit row records which row a change touched, so a rollback can restore that row rather
   * than whichever (campus, session) the person rolling back happens to be viewing.
   */
  static Map<String, Object> withTierMarkers(
      ModuleSettings doc, ScopeTier tier, String branch, String session, boolean rowExisted) {
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("moduleKey", doc.getModuleKey());
    out.put("organizationId", doc.getOrganizationId());
    out.put("branchId", doc.getBranchId());
    out.put("academicSessionId", doc.getAcademicSessionId());
    out.put("settings", doc.getSettings());
    out.put("disableMode", doc.getDisableMode());
    out.put("schemaVersion", doc.getSchemaVersion());
    out.put("resolvedFrom", doc.getResolvedFrom());
    out.put("dependencyWarnings", doc.getDependencyWarnings());
    out.put("scopeTier", tier.name());
    out.put("scopeBranchId", blankToNull(branch));
    out.put("scopeSessionId", blankToNull(session));
    out.put("scopeRowExisted", rowExisted);
    return out;
  }

  private static String blankToNull(String v) {
    return v == null || v.isBlank() ? null : v.trim();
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

  @ExceptionHandler(ScopeTiersDisabledException.class)
  public ResponseEntity<ApiResponse<Map<String, Object>>> tiersDisabled(ScopeTiersDisabledException e) {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("code", "SCOPE_TIERS_DISABLED");
    return ResponseEntity.status(HttpStatus.CONFLICT)
        .body(new ApiResponse<>(false, body, "Campus-wide and school-wide settings are not enabled yet."));
  }

  @ExceptionHandler(OverrideNotFoundException.class)
  public ResponseEntity<ApiResponse<Map<String, Object>>> noOverride(OverrideNotFoundException e) {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("code", "NO_OVERRIDE");
    body.put("moduleKey", e.moduleKey());
    body.put("tier", e.tier());
    return ResponseEntity.status(HttpStatus.NOT_FOUND)
        .body(new ApiResponse<>(false, body, "There is no override stored at that level."));
  }

  @ExceptionHandler(ScopeTierException.class)
  public ResponseEntity<ApiResponse<Object>> badTier(ScopeTierException e) {
    return ResponseEntity.badRequest().body(new ApiResponse<>(false, null, e.getMessage()));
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
