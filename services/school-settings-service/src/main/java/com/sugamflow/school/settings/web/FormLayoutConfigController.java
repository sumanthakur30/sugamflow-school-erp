package com.sugamflow.school.settings.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.settings.model.formlayout.EffectiveFormLayout;
import com.sugamflow.school.settings.model.formlayout.FormLayoutDef;
import com.sugamflow.school.settings.model.formlayout.SchoolFormLayoutSaveRequest;
import com.sugamflow.school.settings.service.FormLayoutConfigService;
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
 * Form Layout Configuration APIs — registry, effective resolve with inheritance, scoped editors,
 * and user prefs (Phase 4).
 */
@RestController
@RequestMapping("/api/config/form-layouts")
public class FormLayoutConfigController {

  private final FormLayoutConfigService layouts;

  public FormLayoutConfigController(FormLayoutConfigService layouts) {
    this.layouts = layouts;
  }

  @GetMapping("/forms")
  public ApiResponse<List<FormLayoutDef>> forms(
      @RequestParam(name = "module", required = false) String module) {
    return ApiResponse.ok(layouts.listForms(module));
  }

  @GetMapping("/forms/{formKey}")
  public ApiResponse<FormLayoutDef> form(@PathVariable("formKey") String formKey) {
    return ApiResponse.ok(layouts.getForm(formKey));
  }

  @GetMapping("/effective/{formKey}")
  public ApiResponse<EffectiveFormLayout> effective(@PathVariable("formKey") String formKey) {
    return ApiResponse.ok(layouts.effective(formKey, TenantContext.require()));
  }

  /** Thin USER-layer prefs (non-locked fields only). Declared before scoped editor routes. */
  @GetMapping("/config/{formKey}/me")
  public ApiResponse<EffectiveFormLayout> userConfig(@PathVariable("formKey") String formKey) {
    return ApiResponse.ok(layouts.getUserConfig(formKey, TenantContext.require()));
  }

  @PutMapping("/config/{formKey}/me")
  public ApiResponse<EffectiveFormLayout> saveUserConfig(
      @PathVariable("formKey") String formKey,
      @RequestBody(required = false) SchoolFormLayoutSaveRequest body) {
    return ApiResponse.ok(layouts.saveUserConfig(formKey, TenantContext.require(), body));
  }

  @DeleteMapping("/config/{formKey}/me")
  public ApiResponse<EffectiveFormLayout> resetUserConfig(@PathVariable("formKey") String formKey) {
    return ApiResponse.ok(layouts.resetUserConfig(formKey, TenantContext.require()));
  }

  /**
   * Scoped editor load. {@code scope}=SCHOOL|CAMPUS|ROLE (default SCHOOL). CAMPUS needs {@code
   * branchId}; ROLE needs {@code roleCode}.
   */
  @GetMapping("/config/{formKey}")
  public ApiResponse<EffectiveFormLayout> scopedConfig(
      @PathVariable("formKey") String formKey,
      @RequestParam(name = "scope", defaultValue = "SCHOOL") String scope,
      @RequestParam(name = "branchId", required = false) String branchId,
      @RequestParam(name = "roleCode", required = false) String roleCode) {
    return ApiResponse.ok(
        layouts.getScopedConfig(formKey, TenantContext.require(), scope, branchId, roleCode));
  }

  @PutMapping("/config/{formKey}")
  public ApiResponse<EffectiveFormLayout> saveScopedConfig(
      @PathVariable("formKey") String formKey,
      @RequestParam(name = "scope", defaultValue = "SCHOOL") String scope,
      @RequestParam(name = "branchId", required = false) String branchId,
      @RequestParam(name = "roleCode", required = false) String roleCode,
      @RequestBody(required = false) SchoolFormLayoutSaveRequest body) {
    return ApiResponse.ok(
        layouts.saveScopedConfig(formKey, TenantContext.require(), scope, branchId, roleCode, body));
  }

  @DeleteMapping("/config/{formKey}")
  public ApiResponse<EffectiveFormLayout> resetScopedConfig(
      @PathVariable("formKey") String formKey,
      @RequestParam(name = "scope", defaultValue = "SCHOOL") String scope,
      @RequestParam(name = "branchId", required = false) String branchId,
      @RequestParam(name = "roleCode", required = false) String roleCode) {
    return ApiResponse.ok(
        layouts.resetScopedConfig(formKey, TenantContext.require(), scope, branchId, roleCode));
  }
}
