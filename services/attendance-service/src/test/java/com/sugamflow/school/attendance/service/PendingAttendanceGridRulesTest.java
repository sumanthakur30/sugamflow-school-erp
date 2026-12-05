package com.sugamflow.school.attendance.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.Method;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Pending-grid helpers: cellStatus via reflection; cutoff via EscalationRules (injectable now).
 */
class PendingAttendanceGridRulesTest {

  @Test
  void cellStatusMapsSessionStates() throws Exception {
    Method method =
        AttendanceRosterService.class.getDeclaredMethod(
            "cellStatus",
            Class.forName(
                "com.sugamflow.school.attendance.persistence.entity.AttendanceSessionEntity"));
    method.setAccessible(true);
    assertEquals("NONE", method.invoke(null, new Object[] {null}));

    Object draft = newSession("DRAFT");
    Object submitted = newSession("SUBMITTED");
    Object locked = newSession("LOCKED");
    assertEquals("DRAFT", method.invoke(null, draft));
    assertEquals("SUBMITTED", method.invoke(null, submitted));
    assertEquals("LOCKED", method.invoke(null, locked));
  }

  @Test
  void pastCutoffUsesEscalationMinutes() {
    // Fixed clock avoids LocalTime wraparound near midnight in Asia/Kolkata
    // (now+2h → 00:xx makes "future" cutoff look past when compared as LocalTime).
    assertTrue(
        PendingAttendanceEscalationRules.isPastCutoff("08:00", 0, LocalTime.of(10, 0)));
    assertFalse(
        PendingAttendanceEscalationRules.isPastCutoff("18:00", 0, LocalTime.of(10, 0)));
    assertFalse(
        PendingAttendanceEscalationRules.isPastCutoff("08:00", 30, LocalTime.of(8, 20)));
    assertTrue(
        PendingAttendanceEscalationRules.isPastCutoff("08:00", 30, LocalTime.of(8, 45)));
  }

  private static Object newSession(String status) throws Exception {
    Class<?> type =
        Class.forName(
            "com.sugamflow.school.attendance.persistence.entity.AttendanceSessionEntity");
    Object session = type.getDeclaredConstructor().newInstance();
    type.getMethod("setId", UUID.class).invoke(session, UUID.randomUUID());
    type.getMethod("setStatus", String.class).invoke(session, status);
    type.getMethod("setAttendanceDate", LocalDate.class).invoke(session, LocalDate.now());
    return session;
  }
}
