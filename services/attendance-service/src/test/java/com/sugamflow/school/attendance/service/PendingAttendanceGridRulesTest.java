package com.sugamflow.school.attendance.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.Method;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Reflective checks for pending-grid helpers so we do not widen AttendanceRosterService
 * visibility solely for tests.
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
  void pastCutoffUsesEscalationMinutes() throws Exception {
    Method method =
        AttendanceRosterService.class.getDeclaredMethod(
            "isPastCutoff", String.class, int.class);
    method.setAccessible(true);
    LocalTime now = LocalTime.now(ZoneId.of("Asia/Kolkata"));
    String early = now.minusHours(2).withSecond(0).withNano(0).toString().substring(0, 5);
    String late = now.plusHours(2).withSecond(0).withNano(0).toString().substring(0, 5);
    assertTrue((Boolean) method.invoke(null, early, 0));
    assertFalse((Boolean) method.invoke(null, late, 0));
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
