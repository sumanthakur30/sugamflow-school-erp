package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.Map;
import org.junit.jupiter.api.Test;

class GatePassOtpRulesTest {

  @Test
  void hashMatchesNormalizedCode() {
    String code = "123456";
    String hash = GatePassOtpRules.hash(code);
    assertTrue(GatePassOtpRules.matches("123456", hash));
    assertTrue(GatePassOtpRules.matches(" 123456 ", hash));
    assertFalse(GatePassOtpRules.matches("000000", hash));
  }

  @Test
  void expiryUsesInstant() {
    Instant now = Instant.parse("2026-05-01T10:00:00Z");
    assertTrue(GatePassOtpRules.expired("2026-05-01T09:59:00Z", now));
    assertFalse(GatePassOtpRules.expired("2026-05-01T10:01:00Z", now));
  }

  @Test
  void otpRequiredDefaultsTrue() {
    assertTrue(GatePassOtpRules.otpRequired(Map.of()));
    assertFalse(GatePassOtpRules.otpRequired(Map.of("gatePassOtpRequired", false)));
  }

  @Test
  void masksMobileLeavingLastFour() {
    assertEquals("******3210", GatePassOtpRules.maskMobile("9876543210"));
  }

  @Test
  void picksGuardianMobileFromAnswers() {
    assertEquals(
        "9876543210",
        GatePassOtpRules.firstGuardianMobile(Map.of("fatherMobile", "9876543210")));
  }
}
