package com.sugamflow.school.student.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;

/** Parent OTP helpers for student gate-pass exit verification. */
public final class GatePassOtpRules {

  private static final SecureRandom RANDOM = new SecureRandom();
  public static final int DEFAULT_TTL_SECONDS = 300;

  private GatePassOtpRules() {}

  public static String generateCode() {
    int value = 100000 + RANDOM.nextInt(900000);
    return String.valueOf(value);
  }

  public static String hash(String code) {
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      byte[] hashed = digest.digest(normalize(code).getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(hashed);
    } catch (Exception ex) {
      throw new IllegalStateException("OTP hash unavailable", ex);
    }
  }

  public static boolean matches(String code, String expectedHash) {
    if (code == null || expectedHash == null || expectedHash.isBlank()) {
      return false;
    }
    return hash(code).equalsIgnoreCase(expectedHash.trim());
  }

  public static boolean expired(Object expiresAtRaw, Instant now) {
    if (expiresAtRaw == null) {
      return true;
    }
    try {
      Instant expires = Instant.parse(String.valueOf(expiresAtRaw));
      return now.isAfter(expires);
    } catch (Exception ex) {
      return true;
    }
  }

  public static boolean otpRequired(Map<String, Object> securitySettings) {
    if (securitySettings == null || securitySettings.isEmpty()) {
      return true;
    }
    Object raw = securitySettings.get("gatePassOtpRequired");
    if (raw instanceof Boolean b) {
      return b;
    }
    if (raw == null) {
      return true;
    }
    String value = String.valueOf(raw).trim();
    return !"false".equalsIgnoreCase(value) && !"0".equals(value);
  }

  public static String normalize(String code) {
    return code == null ? "" : code.trim().replace(" ", "");
  }

  public static String maskMobile(String mobile) {
    if (mobile == null) {
      return "";
    }
    String digits = mobile.replaceAll("\\D", "");
    if (digits.length() < 4) {
      return "****";
    }
    return "******" + digits.substring(digits.length() - 4);
  }

  public static String firstGuardianMobile(Map<String, Object> studentAnswers) {
    if (studentAnswers == null) {
      return null;
    }
    for (String key :
        new String[] {
          "fatherMobile", "motherMobile", "guardianMobile", "mobile", "phone", "whatsapp"
        }) {
      Object raw = studentAnswers.get(key);
      if (raw == null) {
        continue;
      }
      String digits = String.valueOf(raw).replaceAll("\\D", "");
      if (digits.length() >= 10) {
        return digits;
      }
    }
    return null;
  }

  public static String eventKey() {
    return "GATE_PASS";
  }

  public static String channel() {
    return "WHATSAPP";
  }

  public static String upper(String value) {
    return value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
  }
}
