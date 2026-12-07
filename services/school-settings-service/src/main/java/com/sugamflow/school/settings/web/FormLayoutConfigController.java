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
 * Form Layout Configuration APIs — registry, effective resolve, school-scoped editor (Phase 3).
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

  /** School-scoped editor load (Phase 3). {@code scope} reserved for Phase 4 (default SCHOOL). */
  @GetMapping("/config/{formKey}")
  public ApiResponse<EffectiveFormLayout> schoolConfig(
      @PathVariable("formKey") String formKey,
      @RequestParam(name = "scope", defaultValue = "SCHOOL") String scope) {
    return ApiResponse.ok(layouts.getSchoolConfig(formKey, TenantContext.require()));
  }

  @PutMapping("/config/{formKey}")
  public ApiResponse<EffectiveFormLayout> saveSchoolConfig(
      @PathVariable("formKey") String formKey,
      @RequestParam(name = "scope", defaultValue = "SCHOOL") String scope,
      @RequestBody(required = false) SchoolFormLayoutSaveRequest body) {
    return ApiResponse.ok(layouts.saveSchoolConfig(formKey, TenantContext.require(), body));
  }

  @DeleteMapping("/config/{formKey}")
  public ApiResponse<EffectiveFormLayout> resetSchoolConfig(
      @PathVariable("formKey") String formKey,
      @RequestParam(name = "scope", defaultValue = "SCHOOL") String scope) {
    return ApiResponse.ok(layouts.resetSchoolConfig(formKey, TenantContext.require()));
  }
}
