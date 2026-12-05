package com.sugamflow.school.settings.model;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class ModuleSettings {

  private String moduleKey;
  private String organizationId;
  private String branchId;
  private String academicSessionId;
  private Map<String, Object> settings = new LinkedHashMap<>();
  private String disableMode = DisableMode.HIDE_NAV_READ_HISTORY.name();
  private int schemaVersion = 1;
  /** Which inheritance tier produced this document: SESSION, BRANCH, ORG, or DEFAULT. */
  private String resolvedFrom = "DEFAULT";
  private List<String> dependencyWarnings = List.of();

  public ModuleSettings() {}

  public ModuleSettings(String moduleKey, String organizationId, String branchId) {
    this.moduleKey = moduleKey;
    this.organizationId = organizationId;
    this.branchId = branchId;
  }

  public String getModuleKey() { return moduleKey; }
  public void setModuleKey(String moduleKey) { this.moduleKey = moduleKey; }
  public String getOrganizationId() { return organizationId; }
  public void setOrganizationId(String organizationId) { this.organizationId = organizationId; }
  public String getBranchId() { return branchId; }
  public void setBranchId(String branchId) { this.branchId = branchId; }
  public String getAcademicSessionId() { return academicSessionId; }
  public void setAcademicSessionId(String academicSessionId) { this.academicSessionId = academicSessionId; }
  public Map<String, Object> getSettings() { return settings; }
  public void setSettings(Map<String, Object> settings) { this.settings = settings; }
  public String getDisableMode() { return disableMode; }
  public void setDisableMode(String disableMode) { this.disableMode = disableMode; }
  public int getSchemaVersion() { return schemaVersion; }
  public void setSchemaVersion(int schemaVersion) { this.schemaVersion = schemaVersion; }
  public String getResolvedFrom() { return resolvedFrom; }
  public void setResolvedFrom(String resolvedFrom) { this.resolvedFrom = resolvedFrom; }
  public List<String> getDependencyWarnings() { return dependencyWarnings; }
  public void setDependencyWarnings(List<String> dependencyWarnings) {
    this.dependencyWarnings = dependencyWarnings == null ? List.of() : dependencyWarnings;
  }

  public boolean isEnabled() {
    Object enabled = settings == null ? null : settings.get("enabled");
    return enabled == null || Boolean.TRUE.equals(enabled);
  }

  public DisableMode resolvedDisableMode() {
    return DisableMode.from(disableMode);
  }
}
