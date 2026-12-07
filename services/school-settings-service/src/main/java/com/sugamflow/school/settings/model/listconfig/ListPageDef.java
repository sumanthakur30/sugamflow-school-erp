package com.sugamflow.school.settings.model.listconfig;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Registered list page catalog entry (optionally with columns). */
public class ListPageDef {

  private String pageKey;
  private String moduleKey;
  private String routePath;
  private String title;
  private String featureFlag;
  private String defaultSortBy;
  private String defaultSortDir;
  private int defaultPageSize;
  private boolean supportsExport;
  private boolean active = true;
  private Map<String, Object> payload = new LinkedHashMap<>();
  private List<ListColumnDef> columns = new ArrayList<>();

  public String getPageKey() {
    return pageKey;
  }

  public void setPageKey(String pageKey) {
    this.pageKey = pageKey;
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

  public String getDefaultSortBy() {
    return defaultSortBy;
  }

  public void setDefaultSortBy(String defaultSortBy) {
    this.defaultSortBy = defaultSortBy;
  }

  public String getDefaultSortDir() {
    return defaultSortDir;
  }

  public void setDefaultSortDir(String defaultSortDir) {
    this.defaultSortDir = defaultSortDir;
  }

  public int getDefaultPageSize() {
    return defaultPageSize;
  }

  public void setDefaultPageSize(int defaultPageSize) {
    this.defaultPageSize = defaultPageSize;
  }

  public boolean isSupportsExport() {
    return supportsExport;
  }

  public void setSupportsExport(boolean supportsExport) {
    this.supportsExport = supportsExport;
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

  public List<ListColumnDef> getColumns() {
    return columns;
  }

  public void setColumns(List<ListColumnDef> columns) {
    this.columns = columns == null ? new ArrayList<>() : columns;
  }
}
