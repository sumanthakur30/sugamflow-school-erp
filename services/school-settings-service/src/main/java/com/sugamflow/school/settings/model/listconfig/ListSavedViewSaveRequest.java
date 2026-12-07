package com.sugamflow.school.settings.model.listconfig;

import java.util.LinkedHashMap;
import java.util.Map;

/** Create / update payload for a saved list view. */
public class ListSavedViewSaveRequest {

  private String name;
  private Boolean shared;
  private Map<String, Object> payload = new LinkedHashMap<>();

  public String getName() {
    return name;
  }

  public void setName(String name) {
    this.name = name;
  }

  public Boolean getShared() {
    return shared;
  }

  public void setShared(Boolean shared) {
    this.shared = shared;
  }

  public Map<String, Object> getPayload() {
    return payload;
  }

  public void setPayload(Map<String, Object> payload) {
    this.payload = payload == null ? new LinkedHashMap<>() : payload;
  }
}
