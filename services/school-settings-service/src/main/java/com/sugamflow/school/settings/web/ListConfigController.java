package com.sugamflow.school.settings.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.settings.model.listconfig.EffectiveListConfig;
import com.sugamflow.school.settings.model.listconfig.ListPageDef;
import com.sugamflow.school.settings.model.listconfig.SchoolListConfigSaveRequest;
import com.sugamflow.school.settings.service.ListConfigService;
import java.util.List;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * List &amp; Table Configuration APIs — registry, effective resolve, and school-scoped editor
 * (Phase 3 Settings UI).
 */
@RestController
@RequestMapping("/api/config/lists")
public class ListConfigController {

  private final ListConfigService lists;

  public ListConfigController(ListConfigService lists) {
    this.lists = lists;
  }

  @GetMapping("/pages")
  public ApiResponse<List<ListPageDef>> pages(
      @RequestParam(name = "module", required = false) String module) {
    return ApiResponse.ok(lists.listPages(module));
  }

  @GetMapping("/pages/{pageKey:.+}")
  public ApiResponse<ListPageDef> page(@PathVariable("pageKey") String pageKey) {
    return ApiResponse.ok(lists.getPage(pageKey));
  }

  @GetMapping("/effective/{pageKey:.+}")
  public ApiResponse<EffectiveListConfig> effective(@PathVariable("pageKey") String pageKey) {
    return ApiResponse.ok(lists.effective(pageKey, TenantContext.require()));
  }

  /** School-scoped editor load (Phase 3). */
  @GetMapping("/config/{pageKey:.+}")
  public ApiResponse<EffectiveListConfig> schoolConfig(@PathVariable("pageKey") String pageKey) {
    return ApiResponse.ok(lists.getSchoolConfig(pageKey, TenantContext.require()));
  }

  /** Persist school defaults for a registered list page. */
  @PutMapping("/config/{pageKey:.+}")
  public ApiResponse<EffectiveListConfig> saveSchoolConfig(
      @PathVariable("pageKey") String pageKey, @RequestBody(required = false) SchoolListConfigSaveRequest body) {
    return ApiResponse.ok(lists.saveSchoolConfig(pageKey, TenantContext.require(), body));
  }

  /** Delete school override and return SYSTEM defaults. */
  @DeleteMapping("/config/{pageKey:.+}")
  public ApiResponse<EffectiveListConfig> resetSchoolConfig(
      @PathVariable("pageKey") String pageKey) {
    return ApiResponse.ok(lists.resetSchoolConfig(pageKey, TenantContext.require()));
  }
}
