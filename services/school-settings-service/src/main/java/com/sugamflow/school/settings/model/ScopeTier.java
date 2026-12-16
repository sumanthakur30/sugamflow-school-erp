package com.sugamflow.school.settings.model;

import java.util.Locale;

/**
 * Where a module document is stored. {@code SESSION} is the exact (campus, session) row that every
 * save has always written; {@code CAMPUS} and {@code ORG} are the wider rows that reads already fall
 * back to.
 */
public enum ScopeTier {
  SESSION,
  CAMPUS,
  ORG;

  /** @return {@link #SESSION} for a blank value, so callers that send nothing keep today's behaviour. */
  public static ScopeTier parse(String raw) {
    if (raw == null || raw.isBlank()) {
      return SESSION;
    }
    String v = raw.trim().toUpperCase(Locale.ROOT);
    if ("BRANCH".equals(v)) {
      return CAMPUS;
    }
    try {
      return valueOf(v);
    } catch (IllegalArgumentException ex) {
      throw new IllegalArgumentException("Unknown scope tier '" + raw + "'. Use SESSION, CAMPUS or ORG.");
    }
  }

  /** The value stored in {@code ModuleSettings.resolvedFrom} for a row written at this tier. */
  public String resolvedFromName() {
    return this == CAMPUS ? "BRANCH" : name();
  }
}
