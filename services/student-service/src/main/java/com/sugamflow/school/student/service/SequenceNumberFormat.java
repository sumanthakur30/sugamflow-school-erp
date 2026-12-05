package com.sugamflow.school.student.service;

import com.sugamflow.school.student.persistence.entity.SequenceRuleEntity;
import java.time.LocalDate;

/** Formats a sequence number from a stored rule (prefix, year, branch, zero-pad). */
public final class SequenceNumberFormat {

  private SequenceNumberFormat() {}

  public static String format(SequenceRuleEntity rule, String branchId, long sequence, LocalDate today) {
    return stem(rule, branchId, today) + pad(sequence, rule.getZeroPadWidth());
  }

  public static String preview(
      SequenceRuleEntity rule, String branchId, long sampleSequence, LocalDate today) {
    return format(rule, branchId, sampleSequence, today);
  }

  public static String stem(SequenceRuleEntity rule, String branchId, LocalDate today) {
    String separator = separator(rule.getSeparator());
    StringBuilder out = new StringBuilder(normalizedPrefix(rule.getPrefix()));
    String year = year(rule.getYearDigits(), today);
    if (!year.isEmpty()) {
      out.append(separator).append(year);
    }
    if (rule.isIncludeBranch()) {
      out.append(separator).append(branchToken(branchId));
    }
    out.append(separator);
    return out.toString();
  }

  public static String normalizedPrefix(String raw) {
    String cleaned = raw == null ? "" : raw.replaceAll("[^A-Za-z0-9]", "").toUpperCase();
    if (cleaned.isBlank()) {
      return "SEQ";
    }
    return cleaned.length() > 12 ? cleaned.substring(0, 12) : cleaned;
  }

  static SequenceRuleEntity defaultRule(SequenceKey key) {
    SequenceRuleEntity entity = new SequenceRuleEntity();
    entity.setSequenceKey(key.wireName());
    entity.setPrefix(key.defaultPrefix());
    entity.setSeparator("-");
    entity.setYearDigits(4);
    entity.setIncludeBranch(true);
    entity.setZeroPadWidth(4);
    entity.setResetEachSession(true);
    entity.setEnabled(true);
    return entity;
  }

  private static String separator(String raw) {
    if (raw == null || raw.isBlank()) {
      return "-";
    }
    String trimmed = raw.trim();
    return trimmed.length() > 3 ? trimmed.substring(0, 3) : trimmed;
  }

  private static String year(int digits, LocalDate today) {
    int yearDigits = Math.max(0, Math.min(4, digits));
    String year = String.valueOf(today.getYear());
    if (yearDigits == 0) {
      return "";
    }
    if (yearDigits == 2) {
      return year.substring(2);
    }
    return year;
  }

  public static String branchLabel(String branchId) {
    String branch =
        branchId == null || branchId.isBlank()
            ? "MAIN"
            : branchId.toUpperCase().replaceAll("[^A-Z0-9]", "");
    if (branch.isBlank()) {
      branch = "MAIN";
    }
    return branch.length() > 6 ? branch.substring(0, 6) : branch;
  }

  private static String branchToken(String branchId) {
    return branchLabel(branchId);
  }

  private static String pad(long sequence, int width) {
    int padWidth = Math.min(8, Math.max(1, width));
    long value = Math.max(1, sequence);
    return String.format("%0" + padWidth + "d", value);
  }
}