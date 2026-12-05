package com.sugamflow.school.settings.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.catalog.SettingField;
import com.sugamflow.school.settings.catalog.SettingFieldCatalog;
import com.sugamflow.school.settings.catalog.SettingsCategory;
import com.sugamflow.school.settings.catalog.SettingsCategoryCatalog;
import com.sugamflow.school.settings.service.SettingsConfigService;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Read model for the Settings Control Centre: the categories the caller may open, their typed
 * fields, and whether each is still on defaults. Saving still goes through
 * {@code PUT /api/config/modules/{key}}.
 */
@RestController
@RequestMapping("/api/config/settings")
public class SettingsControlCentreController {

  public static final String STATUS_DEFAULT = "DEFAULT";
  public static final String STATUS_CONFIGURED = "CONFIGURED";
  public static final String STATUS_ATTENTION = "ATTENTION";
  public static final String STATUS_LINKED = "LINKED";

  private final SettingsConfigService store;

  public SettingsControlCentreController(SettingsConfigService store) {
    this.store = store;
  }

  public record ModuleView(String moduleKey, List<SettingField> fields) {}

  public record CategoryView(
      String key,
      String title,
      String description,
      String scope,
      String status,
      List<String> issues,
      List<ModuleView> modules) {}

  public record ControlCentreView(boolean canEdit, List<CategoryView> categories) {}

  @GetMapping("/categories")
  public ApiResponse<ControlCentreView> categories() {
    TenantScope t = TenantContext.require();
    List<CategoryView> out = new ArrayList<>();
    for (SettingsCategory c : SettingsCategoryCatalog.visibleTo(t)) {
      out.add(view(c, t));
    }
    return ApiResponse.ok(new ControlCentreView(SchoolPermissions.canManageInstitutionSettings(t), out));
  }

  private CategoryView view(SettingsCategory c, TenantScope t) {
    List<ModuleView> modules = new ArrayList<>();
    List<String> issues = new ArrayList<>();
    boolean configured = false;
    boolean anyFields = false;
    for (String moduleKey : c.modules()) {
      List<SettingField> fields = SettingFieldCatalog.fieldsFor(moduleKey);
      if (fields.isEmpty()) {
        continue;
      }
      anyFields = true;
      modules.add(new ModuleView(moduleKey, fields));
      Optional<Map<String, Object>> stored =
          store.peekModulePayload(
              moduleKey, t.organizationId(), t.branchId(), t.academicSessionId());
      if (stored.isPresent()) {
        issues.addAll(SettingFieldCatalog.validate(moduleKey, stored.get()));
        configured |= !SettingFieldCatalog.isAtDefaults(moduleKey, stored.get());
      }
    }
    String status =
        !anyFields
            ? STATUS_LINKED
            : !issues.isEmpty() ? STATUS_ATTENTION : configured ? STATUS_CONFIGURED : STATUS_DEFAULT;
    return new CategoryView(c.key(), c.title(), c.description(), c.scope(), status, issues, modules);
  }
}
