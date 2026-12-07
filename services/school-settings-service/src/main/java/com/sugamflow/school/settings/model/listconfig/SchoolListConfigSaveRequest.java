package com.sugamflow.school.settings.model.listconfig;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** School-scoped list override payload (Phase 3 Settings editor). */
public class SchoolListConfigSaveRequest {

  private List<Map<String, Object>> columns = new ArrayList<>();
  private String sortBy;
  private String sortDir;
  private Integer pageSize;
  private String density;

  public List<Map<String, Object>> getColumns() {
    return columns;
  }

  public void setColumns(List<Map<String, Object>> columns) {
    this.columns = columns == null ? new ArrayList<>() : columns;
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

  public Integer getPageSize() {
    return pageSize;
  }

  public void setPageSize(Integer pageSize) {
    this.pageSize = pageSize;
  }

  public String getDensity() {
    return density;
  }

  public void setDensity(String density) {
    this.density = density;
  }
}
