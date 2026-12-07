package com.sugamflow.school.settings.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.settings.model.listconfig.EffectiveListConfig;
import com.sugamflow.school.settings.model.listconfig.ListPageDef;
import com.sugamflow.school.settings.service.ListConfigService;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * List &amp; Table Configuration APIs (Phase 2: registry + effective resolve). Settings editor UI is
 * Phase 3.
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
}
