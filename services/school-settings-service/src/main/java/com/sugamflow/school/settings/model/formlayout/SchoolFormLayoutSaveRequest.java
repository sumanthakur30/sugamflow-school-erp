package com.sugamflow.school.settings.model.formlayout;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** School-scoped form layout override payload (Phase 3 Settings editor). */
public class SchoolFormLayoutSaveRequest {

  private List<Map<String, Object>> tabs = new ArrayList<>();
  private String layoutMode;
  /** When true, more-specific scopes cannot override this layout (Phase 4 consumers). */
  private Boolean locked;
  /** Phase 7 USER prefs — last focused registry tab key (e.g. student). */
  private String lastActiveTabKey;
  /** Phase 7 USER prefs — denser spacing on the live form. */
  private Boolean compact;

  public List<Map<String, Object>> getTabs() {
    return tabs;
  }

  public void setTabs(List<Map<String, Object>> tabs) {
    this.tabs = tabs == null ? new ArrayList<>() : tabs;
  }

  public String getLayoutMode() {
    return layoutMode;
  }

  public void setLayoutMode(String layoutMode) {
    this.layoutMode = layoutMode;
  }

  public Boolean getLocked() {
    return locked;
  }

  public void setLocked(Boolean locked) {
    this.locked = locked;
  }

  public String getLastActiveTabKey() {
    return lastActiveTabKey;
  }

  public void setLastActiveTabKey(String lastActiveTabKey) {
    this.lastActiveTabKey = lastActiveTabKey;
  }

  public Boolean getCompact() {
    return compact;
  }

  public void setCompact(Boolean compact) {
    this.compact = compact;
  }
}
