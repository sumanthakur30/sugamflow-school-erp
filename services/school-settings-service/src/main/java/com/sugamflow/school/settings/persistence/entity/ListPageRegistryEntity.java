package com.sugamflow.school.settings.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "list_page_registry")
public class ListPageRegistryEntity {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "page_key", nullable = false, length = 128)
  private String pageKey;

  @Column(name = "module_key", nullable = false, length = 64)
  private String moduleKey;

  @Column(name = "route_path", nullable = false, length = 256)
  private String routePath;

  @Column(nullable = false, length = 128)
  private String title;

  @Column(name = "feature_flag", length = 64)
  private String featureFlag;

  @Column(name = "default_sort_by", length = 64)
  private String defaultSortBy;

  @Column(name = "default_sort_dir", nullable = false, length = 8)
  private String defaultSortDir = "DESC";

  @Column(name = "default_page_size", nullable = false)
  private int defaultPageSize = 50;

  @Column(name = "supports_export", nullable = false)
  private boolean supportsExport;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(nullable = false, columnDefinition = "jsonb")
  private Map<String, Object> payload = new LinkedHashMap<>();

  @Column(nullable = false)
  private boolean active = true;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt = Instant.now();

  public Long getId() {
    return id;
  }

  public void setId(Long id) {
    this.id = id;
  }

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

  public Map<String, Object> getPayload() {
    return payload;
  }

  public void setPayload(Map<String, Object> payload) {
    this.payload = payload == null ? new LinkedHashMap<>() : payload;
  }

  public boolean isActive() {
    return active;
  }

  public void setActive(boolean active) {
    this.active = active;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  public void setUpdatedAt(Instant updatedAt) {
    this.updatedAt = updatedAt;
  }
}
