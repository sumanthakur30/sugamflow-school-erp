package com.sugamflow.school.settings.model.listconfig;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Resolved list configuration for the current tenant context. */
public class EffectiveListConfig {

  private String pageKey;
  private String title;
  private String routePath;
  private String featureFlag;
  private List<ListColumnDef> columns = new ArrayList<>();
  private List<Map<String, Object>> filters = new ArrayList<>();
  private List<Map<String, Object>> actions = new ArrayList<>();
  private String sortBy;
  private String sortDir;
  private int pageSize;
  /** COMPACT | COMFORTABLE | SPACIOUS */
  private String density = "COMFORTABLE";
  private boolean supportsExport;
  private boolean customized;
  private boolean viewLocked;
  private Map<String, Object> permissions = new LinkedHashMap<>();
  private String resolvedFrom = "SYSTEM";
  /** Layers applied least→most specific, e.g. SYSTEM, SCHOOL, CAMPUS. */
  private List<String> inheritanceChain = new ArrayList<>();
  /** Scope being edited when loaded via scoped config APIs. */
  private String editScope;
  private String editBranchId;
  private String editRoleCode;

  public String getPageKey() {
    return pageKey;
  }

  public void setPageKey(String pageKey) {
    this.pageKey = pageKey;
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

  public List<ListColumnDef> getColumns() {
    return columns;
  }

  public void setColumns(List<ListColumnDef> columns) {
    this.columns = columns == null ? new ArrayList<>() : columns;
  }

  public List<Map<String, Object>> getFilters() {
    return filters;
  }

  public void setFilters(List<Map<String, Object>> filters) {
    this.filters = filters == null ? new ArrayList<>() : filters;
  }

  public List<Map<String, Object>> getActions() {
    return actions;
  }

  public void setActions(List<Map<String, Object>> actions) {
    this.actions = actions == null ? new ArrayList<>() : actions;
  }

  public String getSortBy() {
    return sortBy;
  }

  public void setSortBy(String sortBy) {
    this.sortBy = sortBy;
  }

  public String getSortDir() {
    return sortDir;
  }

  public void setSortDir(String sortDir) {
    this.sortDir = sortDir;
  }

  public int getPageSize() {
    return pageSize;
  }

  public void setPageSize(int pageSize) {
    this.pageSize = pageSize;
  }

  public String getDensity() {
    return density;
  }

  public void setDensity(String density) {
    this.density = density;
  }

  public boolean isSupportsExport() {
    return supportsExport;
  }

  public void setSupportsExport(boolean supportsExport) {
    this.supportsExport = supportsExport;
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

  public List<String> getInheritanceChain() {
    return inheritanceChain;
  }

  public void setInheritanceChain(List<String> inheritanceChain) {
    this.inheritanceChain = inheritanceChain == null ? new ArrayList<>() : inheritanceChain;
  }

  public String getEditScope() {
    return editScope;
  }

  public void setEditScope(String editScope) {
    this.editScope = editScope;
  }

  public String getEditBranchId() {
    return editBranchId;
  }

  public void setEditBranchId(String editBranchId) {
    this.editBranchId = editBranchId;
  }

  public String getEditRoleCode() {
    return editRoleCode;
  }

  public void setEditRoleCode(String editRoleCode) {
    this.editRoleCode = editRoleCode;
  }
}
