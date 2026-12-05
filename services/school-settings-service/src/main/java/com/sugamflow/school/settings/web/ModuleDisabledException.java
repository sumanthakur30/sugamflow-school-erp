package com.sugamflow.school.settings.web;

public class ModuleDisabledException extends RuntimeException {

  private final String moduleKey;
  private final String disableMode;

  public ModuleDisabledException(String moduleKey, String disableMode) {
    super("MODULE_DISABLED: " + moduleKey + " (" + disableMode + ")");
    this.moduleKey = moduleKey;
    this.disableMode = disableMode;
  }

  public String getModuleKey() {
    return moduleKey;
  }

  public String getDisableMode() {
    return disableMode;
  }
}
