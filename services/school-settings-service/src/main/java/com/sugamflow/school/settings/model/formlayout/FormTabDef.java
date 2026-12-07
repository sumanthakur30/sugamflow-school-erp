package com.sugamflow.school.settings.model.formlayout;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** One tab in a form layout (may map to many engine sections). */
public class FormTabDef {

  private String key;
  private String label;
  private String hint;
  private List<String> sectionIds = new ArrayList<>();
  private boolean visible = true;
  private int sequence;
  private boolean mandatory;
  private boolean locked;
  /** Scope that locked this tab (SCHOOL|CAMPUS|ROLE). */
  private String lockedBy;
  /** Last layer that set presentation (SYSTEM|SCHOOL|…). */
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

  public String getHint() {
    return hint;
  }

  public void setHint(String hint) {
    this.hint = hint;
  }

  public List<String> getSectionIds() {
    return sectionIds;
  }

  public void setSectionIds(List<String> sectionIds) {
    this.sectionIds = sectionIds == null ? new ArrayList<>() : sectionIds;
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
