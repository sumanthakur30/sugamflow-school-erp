package com.sugamflow.school.settings.model.formlayout;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Resolved form layout for the current tenant context (Phase 2: SYSTEM + SCHOOL). */
public class EffectiveFormLayout {

  private String formKey;
  private String title;
  private String routePath;
  private String featureFlag;
  private String layoutMode;
  private String source;
  private String definitionFormKey;
  private List<FormTabDef> tabs = new ArrayList<>();
  private List<String> hostChrome = new ArrayList<>();
  private Map<String, Object> permissions = new LinkedHashMap<>();
  private String resolvedFrom = "SYSTEM";
  private boolean customized;
  private boolean viewLocked;
  /** Scope being edited when loaded via scoped config APIs. */
  private String editScope;

  public String getFormKey() {
    return formKey;
  }

  public void setFormKey(String formKey) {
    this.formKey = formKey;
  }

  public String getTitle() {
    return title;
  }

  public void setTitle(String title) {
    this.title = title;
  }

  public String getRoutePath() {
    return routePath;
  }

  public void setRoutePath(String routePath) {
    this.routePath = routePath;
  }

  public String getFeatureFlag() {
    return featureFlag;
  }

  public void setFeatureFlag(String featureFlag) {
    this.featureFlag = featureFlag;
  }

  public String getLayoutMode() {
    return layoutMode;
  }

  public void setLayoutMode(String layoutMode) {
    this.layoutMode = layoutMode;
  }

  public String getSource() {
    return source;
  }

  public void setSource(String source) {
    this.source = source;
  }

  public String getDefinitionFormKey() {
    return definitionFormKey;
  }

  public void setDefinitionFormKey(String definitionFormKey) {
    this.definitionFormKey = definitionFormKey;
  }

  public List<FormTabDef> getTabs() {
    return tabs;
  }

  public void setTabs(List<FormTabDef> tabs) {
    this.tabs = tabs == null ? new ArrayList<>() : tabs;
  }

  public List<String> getHostChrome() {
    return hostChrome;
  }

  public void setHostChrome(List<String> hostChrome) {
    this.hostChrome = hostChrome == null ? new ArrayList<>() : hostChrome;
  }

  public Map<String, Object> getPermissions() {
    return permissions;
  }

  public void setPermissions(Map<String, Object> permissions) {
    this.permissions = permissions == null ? new LinkedHashMap<>() : permissions;
  }

  public String getResolvedFrom() {
    return resolvedFrom;
  }

  public void setResolvedFrom(String resolvedFrom) {
    this.resolvedFrom = resolvedFrom;
  }

  public boolean isCustomized() {
    return customized;
  }

  public void setCustomized(boolean customized) {
    this.customized = customized;
  }

  public boolean isViewLocked() {
    return viewLocked;
  }

  public void setViewLocked(boolean viewLocked) {
    this.viewLocked = viewLocked;
  }

  public String getEditScope() {
    return editScope;
  }

  public void setEditScope(String editScope) {
    this.editScope = editScope;
  }
}
