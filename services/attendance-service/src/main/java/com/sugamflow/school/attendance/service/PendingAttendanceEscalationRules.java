package com.sugamflow.school.attendance.service;

import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** Pure cutoff / message helpers for pending attendance auto-escalation. */
public final class PendingAttendanceEscalationRules {

  public static final ZoneId ZONE = ZoneId.of("Asia/Kolkata");
  private static final DateTimeFormatter HM = DateTimeFormatter.ofPattern("H:mm");

  private PendingAttendanceEscalationRules() {}

  public static boolean isPastCutoff(String cutoff, int escalationMinutes, LocalTime now) {
    try {
      LocalTime cut = LocalTime.parse(cutoff == null || cutoff.isBlank() ? "09:15" : cutoff.trim(), HM);
      LocalTime trigger = cut.plusMinutes(Math.max(0, escalationMinutes));
      return !now.isBefore(trigger);
    } catch (Exception ex) {
      return false;
    }
  }

  public static boolean isPastCutoff(String cutoff, int escalationMinutes) {
    return isPastCutoff(cutoff, escalationMinutes, LocalTime.now(ZONE));
  }

  public static String subject(String sectionLabel, String date) {
    return "Attendance unmarked: " + blankTo(sectionLabel, "section") + " (" + date + ")";
  }

  public static String body(String sectionLabel, String date, String cutoff, int escalationMinutes) {
    return String.format(
        Locale.ROOT,
        "Attendance for %s on %s is still unmarked past cutoff %s (+%d min). Please mark the roster.",
        blankTo(sectionLabel, "section"),
        date,
        blankTo(cutoff, "09:15"),
        Math.max(0, escalationMinutes));
  }

  private static String blankTo(String raw, String fallback) {
    return raw == null || raw.isBlank() ? fallback : raw.trim();
  }
}
