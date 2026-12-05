package com.sugamflow.school.attendance.service;

import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * School-day attendance clock rules from {@code module_settings.attendance} (AS-2).
 *
 * <p>D3: {@code markLateAfter} aliases {@code lateCutoffTime}. Biometric late still uses start +
 * grace; this helper drives roster/staff manual marks and pending-grid cutoff resolution.
 */
public final class AttendanceMarkRules {

  public static final ZoneId ZONE = ZoneId.of("Asia/Kolkata");
  public static final String DEFAULT_LATE_AFTER = "08:00";
  public static final String DEFAULT_HALF_DAY_AFTER = "11:00";
  public static final String DEFAULT_LATE_TITLE = "Late mark";
  public static final String DEFAULT_HALF_DAY_TITLE = "Half Day";

  private static final DateTimeFormatter HM = DateTimeFormatter.ofPattern("H:mm");

  private AttendanceMarkRules() {}

  public static boolean rulesEnabled(Map<String, Object> settings) {
    Object raw = settings == null ? null : settings.get("enableAttendanceRules");
    if (raw == null) {
      return true;
    }
    if (raw instanceof Boolean b) {
      return b;
    }
    return !"false".equalsIgnoreCase(String.valueOf(raw).trim());
  }

  /** Prefer markLateAfter, then lateCutoffTime (D3). */
  public static String resolveLateCutoff(Map<String, Object> settings) {
    String mark = text(settings, "markLateAfter");
    if (mark != null) {
      return mark;
    }
    String legacy = text(settings, "lateCutoffTime");
    return legacy != null ? legacy : DEFAULT_LATE_AFTER;
  }

  public static String resolveHalfDayAfter(Map<String, Object> settings) {
    String half = text(settings, "markHalfDayAfter");
    return half != null ? half : DEFAULT_HALF_DAY_AFTER;
  }

  public static String lateTitle(Map<String, Object> settings) {
    String title = text(settings, "lateTitle");
    return title != null ? title : DEFAULT_LATE_TITLE;
  }

  public static String halfDayTitle(Map<String, Object> settings) {
    String title = text(settings, "halfDayTitle");
    return title != null ? title : DEFAULT_HALF_DAY_TITLE;
  }

  public static Map<String, Object> titles(Map<String, Object> settings) {
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("lateTitle", lateTitle(settings));
    out.put("halfDayTitle", halfDayTitle(settings));
    out.put("markLateAfter", resolveLateCutoff(settings));
    out.put("lateCutoffTime", resolveLateCutoff(settings));
    out.put("markHalfDayAfter", resolveHalfDayAfter(settings));
    return out;
  }

  /**
   * When rules are on and the requested status is PRESENT, upgrade to LATE or HALF_DAY based on
   * clock times (half-day after takes precedence over late).
   */
  public static String deriveStatus(String requested, Map<String, Object> settings, LocalTime now) {
    String status =
        requested == null ? "" : requested.trim().toUpperCase(Locale.ROOT);
    if (!rulesEnabled(settings) || !"PRESENT".equals(status) || now == null) {
      return status;
    }
    LocalTime halfAfter = parseTime(resolveHalfDayAfter(settings));
    LocalTime lateAfter = parseTime(resolveLateCutoff(settings));
    if (halfAfter != null && !now.isBefore(halfAfter)) {
      return "HALF_DAY";
    }
    if (lateAfter != null && !now.isBefore(lateAfter)) {
      return "LATE";
    }
    return "PRESENT";
  }

  public static String deriveStatus(String requested, Map<String, Object> settings) {
    return deriveStatus(requested, settings, LocalTime.now(ZONE));
  }

  public static boolean pastAutoAbsent(String clockHhMm, LocalTime now) {
    if (clockHhMm == null || clockHhMm.isBlank()) {
      return false;
    }
    LocalTime cut = parseTime(clockHhMm);
    return cut != null && now != null && !now.isBefore(cut);
  }

  public static LocalTime parseTime(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    try {
      return LocalTime.parse(raw.trim(), HM);
    } catch (Exception ex) {
      try {
        return LocalTime.parse(raw.trim());
      } catch (Exception ignored) {
        return null;
      }
    }
  }

  private static String text(Map<String, Object> settings, String key) {
    if (settings == null || key == null) {
      return null;
    }
    Object raw = settings.get(key);
    if (raw == null) {
      return null;
    }
    String s = String.valueOf(raw).trim();
    return s.isEmpty() || "null".equalsIgnoreCase(s) ? null : s;
  }
}
