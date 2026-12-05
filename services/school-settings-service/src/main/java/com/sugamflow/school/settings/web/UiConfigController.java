package com.sugamflow.school.settings.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.common.security.PersonaRoles;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.dashboard.DashboardSummaryService;
import com.sugamflow.school.settings.model.AcademicSessionOption;
import com.sugamflow.school.settings.model.UiScreenConfig;
import com.sugamflow.school.settings.model.UserNavPrefs;
import com.sugamflow.school.settings.service.SettingsConfigService;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/config/ui")
public class UiConfigController {

  private final SettingsConfigService store;
  private final DashboardSummaryService dashboardSummary;

  public UiConfigController(SettingsConfigService store, DashboardSummaryService dashboardSummary) {
    this.store = store;
    this.dashboardSummary = dashboardSummary;
  }

  @GetMapping("/screens/{screenKey}")
  public ApiResponse<UiScreenConfig> getScreen(@PathVariable("screenKey") String screenKey) {
    return ApiResponse.ok(store.getScreen(screenKey, TenantContext.require().organizationId()));
  }

  @PutMapping("/screens/{screenKey}")
  public ApiResponse<UiScreenConfig> saveScreen(
      @PathVariable("screenKey") String screenKey, @RequestBody UiScreenConfig body) {
    body.setScreenKey(screenKey);
    return ApiResponse.ok(store.saveScreen(TenantContext.require().organizationId(), body));
  }

  /** Signed-in user's pinned favorites and recently visited pages (Customise Menu). */
  @GetMapping("/nav-prefs")
  public ApiResponse<UserNavPrefs> navPrefs() {
    TenantScope scope = TenantContext.require();
    return ApiResponse.ok(store.getUserNavPrefs(scope.organizationId(), scope.userId()));
  }

  @PutMapping("/nav-prefs")
  public ApiResponse<UserNavPrefs> saveNavPrefs(@RequestBody UserNavPrefs body) {
    TenantScope scope = TenantContext.require();
    return ApiResponse.ok(store.saveUserNavPrefs(scope.organizationId(), scope.userId(), body));
  }

  /** Academic session list for the top-bar switcher (merges with lifecycle rows in the UI). */
  @GetMapping("/academic-sessions")
  public ApiResponse<List<AcademicSessionOption>> academicSessions() {
    return ApiResponse.ok(store.listAcademicSessions(TenantContext.require()));
  }

  /**
   * Cached role dashboard aggregate (Default D5). Replaces the browser fan-out of 10–13 list
   * calls with one summary keyed by org/branch/session/role/user.
   */
  @GetMapping("/dashboard/summary")
  public ApiResponse<Map<String, Object>> dashboardSummary(
      @RequestParam(name = "role", required = false) String role,
      @RequestParam(name = "fresh", required = false, defaultValue = "false") boolean fresh) {
    TenantScope scope = TenantContext.require();
    String requested = PersonaRoles.normalize(role == null ? scope.roleCode() : role);
    String current = PersonaRoles.normalize(scope.roleCode());
    if (!PersonaRoles.isElevated(current) && !requested.equals(current)) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN, "Dashboard access is limited to the signed-in role");
    }
    return ApiResponse.ok(dashboardSummary.summary(scope, requested, fresh));
  }

  @GetMapping("/roles/{roleCode}/dashboard")
  public ApiResponse<Map<String, Object>> roleDashboard(@PathVariable("roleCode") String roleCode) {
    TenantScope scope = TenantContext.require();
    String requested = PersonaRoles.normalize(roleCode);
    String current = PersonaRoles.normalize(scope.roleCode());
    if (!PersonaRoles.isElevated(current) && !requested.equals(current)) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN, "Dashboard access is limited to the signed-in role");
    }
    return ApiResponse.ok(store.getRoleDashboard(scope.organizationId(), requested));
  }

  @PutMapping("/roles/{roleCode}/dashboard")
  public ApiResponse<Map<String, Object>> saveRoleDashboard(
      @PathVariable("roleCode") String roleCode, @RequestBody Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    if (!PersonaRoles.isElevated(scope.roleCode())) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN, "Dashboard configuration requires an elevated role");
    }
    return ApiResponse.ok(
        store.saveRoleDashboard(
            scope.organizationId(), PersonaRoles.normalize(roleCode), body));
  }

  @GetMapping("/ai")
  public ApiResponse<Map<String, Object>> ai() {
    return ApiResponse.ok(store.getAi(TenantContext.require().organizationId()));
  }

  @PutMapping("/ai")
  public ApiResponse<Map<String, Object>> saveAi(@RequestBody Map<String, Object> body) {
    TenantScope t = TenantContext.require();
    return ApiResponse.ok(store.saveAi(t.organizationId(), body));
  }
}
