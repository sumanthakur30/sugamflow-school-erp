package com.sugamflow.school.settings.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.settings.model.listconfig.EffectiveListConfig;
import com.sugamflow.school.settings.model.listconfig.ListPageDef;
import com.sugamflow.school.settings.model.listconfig.ListSavedViewDef;
import com.sugamflow.school.settings.model.listconfig.ListSavedViewSaveRequest;
import com.sugamflow.school.settings.model.listconfig.SchoolListConfigSaveRequest;
import com.sugamflow.school.settings.service.ListConfigService;
import com.sugamflow.school.settings.service.ListSavedViewService;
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
 * List &amp; Table Configuration APIs — registry, effective resolve with inheritance, scoped
 * editors, user prefs, and saved views (Phase 7).
 *
 * <p>Page keys use {@code {pageKey}} (matches dots, not slashes) so {@code .../config/{key}/me}
 * stays distinct from the scoped editor routes.
 */
@RestController
@RequestMapping("/api/config/lists")
public class ListConfigController {

  private final ListConfigService lists;
  private final ListSavedViewService savedViews;

  public ListConfigController(ListConfigService lists, ListSavedViewService savedViews) {
    this.lists = lists;
    this.savedViews = savedViews;
  }

  @GetMapping("/pages")
  public ApiResponse<List<ListPageDef>> pages(
      @RequestParam(name = "module", required = false) String module) {
    return ApiResponse.ok(lists.listPages(module));
  }

  @GetMapping("/pages/{pageKey}")
  public ApiResponse<ListPageDef> page(@PathVariable("pageKey") String pageKey) {
    return ApiResponse.ok(lists.getPage(pageKey));
  }

  @GetMapping("/effective/{pageKey}")
  public ApiResponse<EffectiveListConfig> effective(@PathVariable("pageKey") String pageKey) {
    return ApiResponse.ok(lists.effective(pageKey, TenantContext.require()));
  }

  /** Thin USER-layer prefs (non-locked fields only). Declared before scoped editor routes. */
  @GetMapping("/config/{pageKey}/me")
  public ApiResponse<EffectiveListConfig> userConfig(@PathVariable("pageKey") String pageKey) {
    return ApiResponse.ok(lists.getUserConfig(pageKey, TenantContext.require()));
  }

  @PutMapping("/config/{pageKey}/me")
  public ApiResponse<EffectiveListConfig> saveUserConfig(
      @PathVariable("pageKey") String pageKey,
      @RequestBody(required = false) SchoolListConfigSaveRequest body) {
    return ApiResponse.ok(lists.saveUserConfig(pageKey, TenantContext.require(), body));
  }

  @DeleteMapping("/config/{pageKey}/me")
  public ApiResponse<EffectiveListConfig> resetUserConfig(@PathVariable("pageKey") String pageKey) {
    return ApiResponse.ok(lists.resetUserConfig(pageKey, TenantContext.require()));
  }

  /**
   * Scoped editor load. {@code scope}=SCHOOL|CAMPUS|ROLE (default SCHOOL). CAMPUS needs {@code
   * branchId}; ROLE needs {@code roleCode}.
   */
  @GetMapping("/config/{pageKey}")
  public ApiResponse<EffectiveListConfig> scopedConfig(
      @PathVariable("pageKey") String pageKey,
      @RequestParam(name = "scope", defaultValue = "SCHOOL") String scope,
      @RequestParam(name = "branchId", required = false) String branchId,
      @RequestParam(name = "roleCode", required = false) String roleCode) {
    return ApiResponse.ok(
        lists.getScopedConfig(pageKey, TenantContext.require(), scope, branchId, roleCode));
  }

  @PutMapping("/config/{pageKey}")
  public ApiResponse<EffectiveListConfig> saveScopedConfig(
      @PathVariable("pageKey") String pageKey,
      @RequestParam(name = "scope", defaultValue = "SCHOOL") String scope,
      @RequestParam(name = "branchId", required = false) String branchId,
      @RequestParam(name = "roleCode", required = false) String roleCode,
      @RequestBody(required = false) SchoolListConfigSaveRequest body) {
    return ApiResponse.ok(
        lists.saveScopedConfig(pageKey, TenantContext.require(), scope, branchId, roleCode, body));
  }

  @DeleteMapping("/config/{pageKey}")
  public ApiResponse<EffectiveListConfig> resetScopedConfig(
      @PathVariable("pageKey") String pageKey,
      @RequestParam(name = "scope", defaultValue = "SCHOOL") String scope,
      @RequestParam(name = "branchId", required = false) String branchId,
      @RequestParam(name = "roleCode", required = false) String roleCode) {
    return ApiResponse.ok(
        lists.resetScopedConfig(pageKey, TenantContext.require(), scope, branchId, roleCode));
  }

  /** Phase 7 — saved views for the current user (plus shared views on the page). */
  @GetMapping("/views/{pageKey}")
  public ApiResponse<List<ListSavedViewDef>> listViews(@PathVariable("pageKey") String pageKey) {
    return ApiResponse.ok(savedViews.list(pageKey, TenantContext.require()));
  }

  @PostMapping("/views/{pageKey}")
  public ApiResponse<ListSavedViewDef> createView(
      @PathVariable("pageKey") String pageKey,
      @RequestBody(required = false) ListSavedViewSaveRequest body) {
    return ApiResponse.ok(savedViews.create(pageKey, TenantContext.require(), body));
  }

  @PutMapping("/views/{pageKey}/{viewId}")
  public ApiResponse<ListSavedViewDef> updateView(
      @PathVariable("pageKey") String pageKey,
      @PathVariable("viewId") Long viewId,
      @RequestBody(required = false) ListSavedViewSaveRequest body) {
    return ApiResponse.ok(savedViews.update(pageKey, viewId, TenantContext.require(), body));
  }

  @DeleteMapping("/views/{pageKey}/{viewId}")
  public ApiResponse<Map<String, Object>> deleteView(
      @PathVariable("pageKey") String pageKey, @PathVariable("viewId") Long viewId) {
    savedViews.delete(pageKey, viewId, TenantContext.require());
    return ApiResponse.ok(Map.of("deleted", true, "id", viewId));
  }
}
