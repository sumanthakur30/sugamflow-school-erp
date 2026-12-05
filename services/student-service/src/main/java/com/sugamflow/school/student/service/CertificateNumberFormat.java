package com.sugamflow.school.student.service;

import java.util.Locale;

/** Formats CM-3 certificate numbers as PREFIX[-SESSION]-SEQ. */
public final class CertificateNumberFormat {

  private CertificateNumberFormat() {}

  public static String format(
      String prefix, boolean includeSession, String academicSessionId, long seq, int padWidth) {
    String safePrefix = normalizedPrefix(prefix);
    String padded = pad(seq, padWidth);
    if (!includeSession) {
      return safePrefix + "-" + padded;
    }
    String session = sessionToken(academicSessionId);
    if (session.isBlank()) {
      return safePrefix + "-" + padded;
    }
    return safePrefix + "-" + session + "-" + padded;
  }

  public static String normalizedPrefix(String raw) {
    if (raw == null || raw.isBlank()) {
      return "CRT";
    }
    String cleaned =
        raw.trim()
            .toUpperCase(Locale.ROOT)
            .replaceAll("[^A-Z0-9]+", "")
            .replaceAll("^-+|-+$", "");
    if (cleaned.isBlank()) {
      return "CRT";
    }
    return cleaned.length() > 16 ? cleaned.substring(0, 16) : cleaned;
  }

  public static String sessionToken(String academicSessionId) {
    if (academicSessionId == null || academicSessionId.isBlank()) {
      return "";
    }
    return academicSessionId.trim().replaceAll("\\s+", "");
  }

  public static String pad(long seq, int padWidth) {
    long value = Math.max(1L, seq);
    int width = Math.min(8, Math.max(1, padWidth));
    String raw = Long.toString(value);
    if (raw.length() >= width) {
      return raw;
    }
    return "0".repeat(width - raw.length()) + raw;
  }

  public static String seriesKeyForDocumentType(String documentType) {
    if (documentType == null || documentType.isBlank()) {
      return "CRT";
    }
    return switch (documentType.trim().toUpperCase(Locale.ROOT)) {
      case StudentDocumentService.TYPE_ID_CARD, "ID", "STUDENT_ID" -> "ID";
      case StudentDocumentService.TYPE_BONAFIDE, "BONAFIDE_CERTIFICATE" -> "BNF";
      case StudentDocumentService.TYPE_CHARACTER, "CHARACTER" -> "CHR";
      case "TRANSFER_CERTIFICATE", "TC" -> "TC";
      default -> "CRT";
    };
  }

  public static String defaultPrefix(String seriesKey) {
    String key = seriesKey == null ? "" : seriesKey.trim().toUpperCase(Locale.ROOT);
    return switch (key) {
      case "ID" -> "ID";
      case "BNF" -> "BNF";
      case "CHR" -> "CHR";
      case "TC" -> "TC";
      default -> key.isBlank() ? "CRT" : normalizedPrefix(key);
    };
  }
}
