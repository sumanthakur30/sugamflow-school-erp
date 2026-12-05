package com.sugamflow.school.settings.model;

/**
 * Non-destructive module disable behaviour (Slice 3).
 *
 * <ul>
 *   <li>{@link #HIDE_NAV_READ_HISTORY} — hide from nav, block writes, keep GET history/exports.
 *   <li>{@link #READ_ONLY} — visible but read-only (archived sessions).
 *   <li>{@link #HARD_BLOCK} — fully restricted (e.g. plan downgrade).
 * </ul>
 */
public enum DisableMode {
  HIDE_NAV_READ_HISTORY,
  READ_ONLY,
  HARD_BLOCK;

  public static DisableMode from(Object raw) {
    if (raw == null) {
      return HIDE_NAV_READ_HISTORY;
    }
    String value = String.valueOf(raw).trim().toUpperCase();
    if (value.isEmpty()) {
      return HIDE_NAV_READ_HISTORY;
    }
    try {
      return DisableMode.valueOf(value);
    } catch (IllegalArgumentException ex) {
      return HIDE_NAV_READ_HISTORY;
    }
  }

  public boolean blocksWrites() {
    return this == HIDE_NAV_READ_HISTORY || this == READ_ONLY || this == HARD_BLOCK;
  }

  public boolean blocksReads() {
    return this == HARD_BLOCK;
  }

  public boolean hideFromNav() {
    return this == HIDE_NAV_READ_HISTORY || this == HARD_BLOCK;
  }
}
