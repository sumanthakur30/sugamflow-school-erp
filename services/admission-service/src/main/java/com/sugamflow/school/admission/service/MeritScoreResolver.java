package com.sugamflow.school.admission.service;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Resolves a numeric merit score from application answers. Prefers an explicit {@code meritScore}
 * override, then common percentage / marks keys. Pure helper — no I/O.
 */
public final class MeritScoreResolver {

  public static final List<String> SCORE_KEYS =
      List.of(
          "meritScore",
          "previousPercentage",
          "previousMarksPercentage",
          "entranceScore",
          "entranceMarks",
          "percentage",
          "marksPercentage",
          "totalMarks",
          "marks",
          "score");

  private MeritScoreResolver() {}

  public record ResolvedScore(BigDecimal score, String sourceKey) {}

  public static ResolvedScore resolve(Map<String, Object> answers) {
    if (answers == null || answers.isEmpty()) {
      return new ResolvedScore(null, null);
    }
    for (String key : SCORE_KEYS) {
      BigDecimal value = parseNumber(answers.get(key));
      if (value != null) {
        return new ResolvedScore(value, key);
      }
    }
    // Case-insensitive fallback for custom field keys.
    for (Map.Entry<String, Object> entry : answers.entrySet()) {
      String key = entry.getKey() == null ? "" : entry.getKey().trim();
      if (key.isEmpty()) {
        continue;
      }
      String lower = key.toLowerCase(Locale.ROOT);
      if (!SCORE_KEYS.stream().map(String::toLowerCase).toList().contains(lower)
          && !lower.contains("percent")
          && !lower.contains("mark")
          && !lower.contains("score")
          && !lower.contains("merit")) {
        continue;
      }
      BigDecimal value = parseNumber(entry.getValue());
      if (value != null) {
        return new ResolvedScore(value, key);
      }
    }
    return new ResolvedScore(null, null);
  }

  public static String classLabel(Map<String, Object> answers) {
    if (answers == null) {
      return "";
    }
    for (String key : List.of("classApplied", "classAppliedFor", "class", "gradeApplied")) {
      Object raw = answers.get(key);
      if (raw != null) {
        String value = String.valueOf(raw).trim();
        if (!value.isBlank()) {
          return value;
        }
      }
    }
    return "";
  }

  public static String applicantName(Map<String, Object> answers) {
    if (answers == null) {
      return "";
    }
    for (String key : List.of("fullName", "studentName", "applicantName", "name")) {
      Object raw = answers.get(key);
      if (raw != null) {
        String value = String.valueOf(raw).trim();
        if (!value.isBlank()) {
          return value;
        }
      }
    }
    return "";
  }

  public static String mobile(Map<String, Object> answers) {
    if (answers == null) {
      return "";
    }
    for (String key : List.of("mobile", "phone", "guardianMobile")) {
      Object raw = answers.get(key);
      if (raw != null) {
        String value = String.valueOf(raw).trim();
        if (!value.isBlank()) {
          return value;
        }
      }
    }
    return "";
  }

  static BigDecimal parseNumber(Object raw) {
    if (raw == null) {
      return null;
    }
    if (raw instanceof Number number) {
      return BigDecimal.valueOf(number.doubleValue());
    }
    String text = String.valueOf(raw).trim();
    if (text.isEmpty()) {
      return null;
    }
    // Allow "87.5%" or "87.5 / 100".
    text = text.replace("%", " ").replace(",", "").trim();
    if (text.contains("/")) {
      String[] parts = text.split("/");
      if (parts.length >= 1) {
        text = parts[0].trim();
      }
    }
    try {
      return new BigDecimal(text);
    } catch (NumberFormatException ex) {
      return null;
    }
  }
}
