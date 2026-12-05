package com.sugamflow.school.attendance.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.LocalTime;
import org.junit.jupiter.api.Test;

class PendingAttendanceEscalationRulesTest {

  @Test
  void pastCutoffRespectsEscalationDelay() {
    assertTrue(
        PendingAttendanceEscalationRules.isPastCutoff("08:00", 30, LocalTime.of(8, 45)));
    assertFalse(
        PendingAttendanceEscalationRules.isPastCutoff("08:00", 30, LocalTime.of(8, 20)));
  }

  @Test
  void buildsEscalationCopy() {
    assertEquals(
        "Attendance unmarked: Grade 5-A (2026-12-05)",
        PendingAttendanceEscalationRules.subject("Grade 5-A", "2026-12-05"));
    assertTrue(
        PendingAttendanceEscalationRules.body("Grade 5-A", "2026-12-05", "09:15", 30)
            .contains("09:15"));
  }
}
