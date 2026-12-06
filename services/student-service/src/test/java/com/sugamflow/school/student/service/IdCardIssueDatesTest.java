package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;

class IdCardIssueDatesTest {

  @Test
  void sessionEndFromShortAndLongIds() {
    assertEquals(2026, IdCardIssueDates.sessionEndYear("2025-26"));
    assertEquals(2026, IdCardIssueDates.sessionEndYear("2025-2026"));
    assertEquals("31 Mar 2026", IdCardIssueDates.sessionEndLabel("2025-26"));
    assertEquals("2026-03-31", IdCardIssueDates.sessionEndIso("2025-2026"));
    assertNull(IdCardIssueDates.sessionEndYear("main"));
  }

  @Test
  void explicitExpiresAtWinsOverSession() {
    assertEquals(
        "15 Jun 2027", IdCardIssueDates.displayExpiresAt("2027-06-15", "2025-26"));
    assertEquals(
        "2027-06-15", IdCardIssueDates.metaExpiresAt("2027-06-15", "2025-26"));
  }

  @Test
  void blankExplicitFallsBackToSessionEnd() {
    assertEquals("31 Mar 2026", IdCardIssueDates.displayExpiresAt("", "2025-26"));
    assertEquals("2026-03-31", IdCardIssueDates.metaExpiresAt("—", "2025-26"));
  }
}
