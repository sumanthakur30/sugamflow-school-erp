package com.sugamflow.school.settings.web;

/** The S7 tier-aware endpoints were called while {@code settings.scope-tiers.enabled} is off. */
public class ScopeTiersDisabledException extends RuntimeException {
  public ScopeTiersDisabledException() {
    super("SCOPE_TIERS_DISABLED");
  }
}
