package com.sugamflow.school.settings.model.listconfig;

import java.util.LinkedHashMap;
import java.util.Map;

/** Catalog or effective column definition for a registered list page. */
public class ListColumnDef {

  private String key;
  private String label;
  private String dataType;
  private boolean sortable;
  private boolean filterable;
  private boolean sensitive;
  private String source;
  private String formFieldKey;
  private boolean visible = true;
  private int sequence;
  private boolean mandatory;
  private boolean locked;
  /** Scope that locked this column (SCHOOL|CAMPUS|ROLE), when locked. */
  private String lockedBy;
  private String kind;
  /** Optional CSS width hint (e.g. 8rem, 120px). */
  private String width;
  /** left | center | right */
  private String align;
  /** SYSTEM|SCHOOL|CAMPUS|ROLE|USER — last layer that set presentation for this column. */
  private String inheritedFrom;
  private Map<String, Object> payload = new LinkedHashMap<>();

  public String getKey() {
    return key;
  }

  public void setKey(String key) {
    this.key = key;
  }

  public String getLabel() {
    return label;
  }

  public void setLabel(String label) {
    this.label = label;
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

  public boolean isVisible() {
    return visible;
  }

  public void setVisible(boolean visible) {
    this.visible = visible;
  }

  public int getSequence() {
    return sequence;
  }

  public void setSequence(int sequence) {
    this.sequence = sequence;
  }

  public boolean isMandatory() {
    return mandatory;
  }

  public void setMandatory(boolean mandatory) {
    this.mandatory = mandatory;
  }

  public boolean isLocked() {
    return locked;
  }

  public void setLocked(boolean locked) {
    this.locked = locked;
  }

  public String getLockedBy() {
    return lockedBy;
  }

  public void setLockedBy(String lockedBy) {
    this.lockedBy = lockedBy;
  }

  public String getKind() {
    return kind;
  }

  public void setKind(String kind) {
    this.kind = kind;
  }

  public String getWidth() {
    return width;
  }

  public void setWidth(String width) {
    this.width = width;
  }

  public String getAlign() {
    return align;
  }

  public void setAlign(String align) {
    this.align = align;
  }

  public String getInheritedFrom() {
    return inheritedFrom;
  }

  public void setInheritedFrom(String inheritedFrom) {
    this.inheritedFrom = inheritedFrom;
  }

  public Map<String, Object> getPayload() {
    return payload;
  }

  public void setPayload(Map<String, Object> payload) {
    this.payload = payload == null ? new LinkedHashMap<>() : payload;
  }
}
