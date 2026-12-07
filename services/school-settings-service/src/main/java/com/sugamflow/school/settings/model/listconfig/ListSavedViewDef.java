package com.sugamflow.school.settings.model.listconfig;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/** Named saved list view (Phase 7). */
public class ListSavedViewDef {

  private Long id;
  private String pageKey;
  private String name;
  private boolean shared;
  private boolean ownedByMe;
  private Map<String, Object> payload = new LinkedHashMap<>();
  private Instant updatedAt;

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

  public String getName() {
    return name;
  }

  public void setName(String name) {
    this.name = name;
  }

  public boolean isShared() {
    return shared;
  }

  public void setShared(boolean shared) {
    this.shared = shared;
  }

  public boolean isOwnedByMe() {
    return ownedByMe;
  }

  public void setOwnedByMe(boolean ownedByMe) {
    this.ownedByMe = ownedByMe;
  }

  public Map<String, Object> getPayload() {
    return payload;
  }

  public void setPayload(Map<String, Object> payload) {
    this.payload = payload == null ? new LinkedHashMap<>() : payload;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  public void setUpdatedAt(Instant updatedAt) {
    this.updatedAt = updatedAt;
  }
}
