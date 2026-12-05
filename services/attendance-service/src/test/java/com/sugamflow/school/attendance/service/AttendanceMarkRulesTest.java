package com.sugamflow.school.attendance.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalTime;
import java.util.Map;
import org.junit.jupiter.api.Test;

class AttendanceMarkRulesTest {

  @Test
  void deriveStatusUpgradesPresentByClock() {
    Map<String, Object> settings =
        Map.of(
            "enableAttendanceRules",
            true,
            "markLateAfter",
            "08:00",
            "markHalfDayAfter",
            "11:00");
    assertEquals("PRESENT", AttendanceMarkRules.deriveStatus("PRESENT", settings, LocalTime.of(7, 50)));
    assertEquals("LATE", AttendanceMarkRules.deriveStatus("PRESENT", settings, LocalTime.of(8, 0)));
    assertEquals("HALF_DAY", AttendanceMarkRules.deriveStatus("PRESENT", settings, LocalTime.of(11, 0)));
    assertEquals("ABSENT", AttendanceMarkRules.deriveStatus("ABSENT", settings, LocalTime.of(12, 0)));
  }

  @Test
  void resolveLateCutoffPrefersMarkLateAfter() {
    assertEquals(
        "08:30",
        AttendanceMarkRules.resolveLateCutoff(
            Map.of("markLateAfter", "08:30", "lateCutoffTime", "09:15")));
    assertEquals(
        "09:15", AttendanceMarkRules.resolveLateCutoff(Map.of("lateCutoffTime", "09:15")));
    assertEquals("08:00", AttendanceMarkRules.resolveLateCutoff(Map.of()));
  }

  @Test
  void titlesExposedForUi() {
    Map<String, Object> titles =
        AttendanceMarkRules.titles(
            Map.of("lateTitle", "Late mark", "halfDayTitle", "Half Day", "markLateAfter", "08:00"));
    assertEquals("Late mark", titles.get("lateTitle"));
    assertEquals("Half Day", titles.get("halfDayTitle"));
    assertEquals("08:00", titles.get("lateCutoffTime"));
  }

  @Test
  void pastAutoAbsentRequiresConfiguredTime() {
    assertFalse(AttendanceMarkRules.pastAutoAbsent("", LocalTime.of(10, 0)));
    assertFalse(AttendanceMarkRules.pastAutoAbsent(null, LocalTime.of(10, 0)));
    assertTrue(AttendanceMarkRules.pastAutoAbsent("10:00", LocalTime.of(10, 0)));
    assertFalse(AttendanceMarkRules.pastAutoAbsent("10:00", LocalTime.of(9, 59)));
  }

  @Test
  void rulesCanBeDisabled() {
    assertEquals(
        "PRESENT",
        AttendanceMarkRules.deriveStatus(
            "PRESENT", Map.of("enableAttendanceRules", false), LocalTime.of(12, 0)));
  }
}
