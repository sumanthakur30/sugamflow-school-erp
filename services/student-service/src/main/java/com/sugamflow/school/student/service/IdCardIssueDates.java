package com.sugamflow.school.student.service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/**
 * Shared ID-card issue dates: explicit expiry wins; otherwise academic-session end (31 Mar of the
 * session end year) so Valid lines are not printed as em-dashes.
 */
public final class IdCardIssueDates {

  private static final ZoneId SCHOOL_ZONE = ZoneId.of("Asia/Kolkata");
  private static final DateTimeFormatter CARD_DATE =
      DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.ENGLISH).withZone(SCHOOL_ZONE);

  private IdCardIssueDates() {}

  /**
   * @param explicitExpiresAt optional body {@code expiresAt} (ISO date/instant or already printed)
   * @param academicSessionId tenant session id ({@code 2025-26}, {@code 2025-2026}, …)
   * @return display label for {@code context.expiresAt}, or empty when neither source yields a date
   */
  public static String displayExpiresAt(String explicitExpiresAt, String academicSessionId) {
    String explicit = trimToEmpty(explicitExpiresAt);
    if (!explicit.isEmpty() && !"—".equals(explicit)) {
      return shortDate(explicit);
    }
    return sessionEndLabel(academicSessionId);
  }

  /**
   * ISO {@code yyyy-MM-dd} for document meta when expiry was defaulted from the session; empty when
   * unknown. Explicit body values are returned trimmed as-is when already ISO-like.
   */
  public static String metaExpiresAt(String explicitExpiresAt, String academicSessionId) {
    String explicit = trimToEmpty(explicitExpiresAt);
    if (!explicit.isEmpty() && !"—".equals(explicit)) {
      return explicit;
    }
    return sessionEndIso(academicSessionId);
  }

  public static String sessionEndLabel(String academicSessionId) {
    Integer endYear = sessionEndYear(academicSessionId);
    if (endYear == null) {
      return "";
    }
    return LocalDate.of(endYear, 3, 31).format(CARD_DATE);
  }

  public static String sessionEndIso(String academicSessionId) {
    Integer endYear = sessionEndYear(academicSessionId);
    if (endYear == null) {
      return "";
    }
    return endYear + "-03-31";
  }

  /** End calendar year of an academic session, or null when the id is not a year span. */
  public static Integer sessionEndYear(String academicSessionId) {
    if (academicSessionId == null || academicSessionId.isBlank()) {
      return null;
    }
    String value = academicSessionId.trim();
    if (value.matches("\\d{4}-\\d{2}")) {
      int start = Integer.parseInt(value.substring(0, 4));
      return start + 1;
    }
    if (value.matches("\\d{4}-\\d{4}")) {
      return Integer.parseInt(value.substring(5, 9));
    }
    if (value.matches("\\d{4}/\\d{2}")) {
      int start = Integer.parseInt(value.substring(0, 4));
      return start + 1;
    }
    if (value.matches("\\d{4}/\\d{4}")) {
      return Integer.parseInt(value.substring(5, 9));
    }
    return null;
  }

  static String shortDate(String raw) {
    String value = raw.trim();
    try {
      if (value.matches("\\d{2} [A-Za-z]{3} \\d{4}")) {
        return value;
      }
      if (value.length() >= 20 && value.contains("T")) {
        return CARD_DATE.format(Instant.parse(value));
      }
      if (value.length() >= 10 && value.charAt(4) == '-' && value.charAt(7) == '-') {
        return LocalDate.parse(value.substring(0, 10))
            .format(DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.ENGLISH));
      }
    } catch (RuntimeException ignored) {
      return value;
    }
    return value;
  }

  private static String trimToEmpty(String value) {
    return value == null ? "" : value.trim();
  }
}
