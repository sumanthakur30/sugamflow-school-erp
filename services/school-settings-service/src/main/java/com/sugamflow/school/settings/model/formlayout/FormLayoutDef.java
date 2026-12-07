package com.sugamflow.school.settings.model.formlayout;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Registered form layout catalog entry (optionally with tabs). */
public class FormLayoutDef {

  private String formKey;
  private String moduleKey;
  private String routePath;
  private String title;
  private String featureFlag;
  private String defaultLayoutMode;
  private String source;
  private String definitionFormKey;
  private boolean active = true;
  private Map<String, Object> payload = new LinkedHashMap<>();
  private List<FormTabDef> tabs = new ArrayList<>();

  public String getFormKey() {
    return formKey;
  }

  public void setFormKey(String formKey) {
    this.formKey = formKey;
  }

  public String getModuleKey() {
    return moduleKey;
  }

  public void setModuleKey(String moduleKey) {
    this.moduleKey = moduleKey;
  }

  public String getRoutePath() {
    return routePath;
  }

  public void setRoutePath(String routePath) {
    this.routePath = routePath;
  }

  public String getTitle() {
    return title;
  }

  public void setTitle(String title) {
    this.title = title;
  }

  public String getFeatureFlag() {
    return featureFlag;
  }

  public void setFeatureFlag(String featureFlag) {
    this.featureFlag = featureFlag;
  }

  public String getDefaultLayoutMode() {
    return defaultLayoutMode;
  }

  public void setDefaultLayoutMode(String defaultLayoutMode) {
    this.defaultLayoutMode = defaultLayoutMode;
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

  public boolean isActive() {
    return active;
  }

  public void setActive(boolean active) {
    this.active = active;
  }

  public Map<String, Object> getPayload() {
    return payload;
  }

  public void setPayload(Map<String, Object> payload) {
    this.payload = payload == null ? new LinkedHashMap<>() : payload;
  }

  public List<FormTabDef> getTabs() {
    return tabs;
  }

  public void setTabs(List<FormTabDef> tabs) {
    this.tabs = tabs == null ? new ArrayList<>() : tabs;
  }
}
