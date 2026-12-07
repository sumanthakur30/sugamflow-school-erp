package com.sugamflow.school.settings.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.LinkedHashMap;
import java.util.Map;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "list_column_registry")
public class ListColumnRegistryEntity {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "page_key", nullable = false, length = 128)
  private String pageKey;

  @Column(name = "column_key", nullable = false, length = 128)
  private String columnKey;

  @Column(name = "label_default", nullable = false, length = 128)
  private String labelDefault;

  @Column(name = "data_type", nullable = false, length = 32)
  private String dataType = "TEXT";

  @Column(nullable = false)
  private boolean sortable;

  @Column(nullable = false)
  private boolean filterable;

  @Column(nullable = false)
  private boolean sensitive;

  @Column(nullable = false, length = 32)
  private String source;

  @Column(name = "form_field_key", length = 128)
  private String formFieldKey;

  @Column(name = "default_visible", nullable = false)
  private boolean defaultVisible = true;

  @Column(name = "default_sequence", nullable = false)
  private int defaultSequence;

  @Column(nullable = false)
  private boolean mandatory;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(nullable = false, columnDefinition = "jsonb")
  private Map<String, Object> payload = new LinkedHashMap<>();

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

  public String getColumnKey() {
    return columnKey;
  }

  public void setColumnKey(String columnKey) {
    this.columnKey = columnKey;
  }

  public String getLabelDefault() {
    return labelDefault;
  }

  public void setLabelDefault(String labelDefault) {
    this.labelDefault = labelDefault;
  }

  public String getDataType() {
    return dataType;
  }

  public void setDataType(String dataType) {
    this.dataType = dataType;
  }

  public boolean isSortable() {
    return sortable;
  }

  public void setSortable(boolean sortable) {
    this.sortable = sortable;
  }

  public boolean isFilterable() {
    return filterable;
  }

  public void setFilterable(boolean filterable) {
    this.filterable = filterable;
  }

  public boolean isSensitive() {
    return sensitive;
  }

  public void setSensitive(boolean sensitive) {
    this.sensitive = sensitive;
  }

  public String getSource() {
    return source;
  }

  public void setSource(String source) {
    this.source = source;
  }

  public String getFormFieldKey() {
    return formFieldKey;
  }

  public void setFormFieldKey(String formFieldKey) {
    this.formFieldKey = formFieldKey;
  }

  public boolean isDefaultVisible() {
    return defaultVisible;
  }

  public void setDefaultVisible(boolean defaultVisible) {
    this.defaultVisible = defaultVisible;
  }

  public int getDefaultSequence() {
    return defaultSequence;
  }

  public void setDefaultSequence(int defaultSequence) {
    this.defaultSequence = defaultSequence;
  }

  public boolean isMandatory() {
    return mandatory;
  }

  public void setMandatory(boolean mandatory) {
    this.mandatory = mandatory;
  }

  public Map<String, Object> getPayload() {
    return payload;
  }

  public void setPayload(Map<String, Object> payload) {
    this.payload = payload == null ? new LinkedHashMap<>() : payload;
  }
}
