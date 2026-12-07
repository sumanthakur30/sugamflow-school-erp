package com.sugamflow.school.settings.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "form_tab_registry")
public class FormTabRegistryEntity {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "form_key", nullable = false, length = 128)
  private String formKey;

  @Column(name = "tab_key", nullable = false, length = 128)
  private String tabKey;

  @Column(name = "label_default", nullable = false, length = 128)
  private String labelDefault;

  @Column(name = "hint_default", length = 256)
  private String hintDefault;

  @Column(name = "default_sequence", nullable = false)
  private int defaultSequence;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "section_ids", nullable = false, columnDefinition = "jsonb")
  private List<String> sectionIds = new ArrayList<>();

  @Column(nullable = false)
  private boolean mandatory;

  @Column(name = "default_visible", nullable = false)
  private boolean defaultVisible = true;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(nullable = false, columnDefinition = "jsonb")
  private Map<String, Object> payload = new LinkedHashMap<>();

  public Long getId() {
    return id;
  }

  public void setId(Long id) {
    this.id = id;
  }

  public String getFormKey() {
    return formKey;
  }

  public void setFormKey(String formKey) {
    this.formKey = formKey;
  }

  public String getTabKey() {
    return tabKey;
  }

  public void setTabKey(String tabKey) {
    this.tabKey = tabKey;
  }

  public String getLabelDefault() {
    return labelDefault;
  }

  public void setLabelDefault(String labelDefault) {
    this.labelDefault = labelDefault;
  }

  public String getHintDefault() {
    return hintDefault;
  }

  public void setHintDefault(String hintDefault) {
    this.hintDefault = hintDefault;
  }

  public int getDefaultSequence() {
    return defaultSequence;
  }

  public void setDefaultSequence(int defaultSequence) {
    this.defaultSequence = defaultSequence;
  }

  public List<String> getSectionIds() {
    return sectionIds;
  }

  public void setSectionIds(List<String> sectionIds) {
    this.sectionIds = sectionIds == null ? new ArrayList<>() : sectionIds;
  }

  public boolean isMandatory() {
    return mandatory;
  }

  public void setMandatory(boolean mandatory) {
    this.mandatory = mandatory;
  }

  public boolean isDefaultVisible() {
    return defaultVisible;
  }

  public void setDefaultVisible(boolean defaultVisible) {
    this.defaultVisible = defaultVisible;
  }

  public Map<String, Object> getPayload() {
    return payload;
  }

  public void setPayload(Map<String, Object> payload) {
    this.payload = payload == null ? new LinkedHashMap<>() : payload;
  }
}
