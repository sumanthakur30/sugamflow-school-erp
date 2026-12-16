package com.sugamflow.school.settings.web;

public class OverrideNotFoundException extends RuntimeException {
  private final String moduleKey;
  private final String tier;

  public OverrideNotFoundException(String moduleKey, String tier) {
    super("No " + tier + " override for " + moduleKey);
    this.moduleKey = moduleKey;
    this.tier = tier;
  }

  public String moduleKey() {
    return moduleKey;
  }

  public String tier() {
    return tier;
  }
}
