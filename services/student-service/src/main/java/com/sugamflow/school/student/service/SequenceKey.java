package com.sugamflow.school.student.service;

import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;

/** Built-in sequence keys for school auto-numbering (session-scoped rules). */
public enum SequenceKey {
  ENQUIRY("ENQ"),
  REGISTRATION("REG"),
  ADMISSION("ADM"),
  SR("SR"),
  ROLL("ROLL"),
  RECEIPT("RCP");

  private final String defaultPrefix;

  SequenceKey(String defaultPrefix) {
    this.defaultPrefix = defaultPrefix;
  }

  public String wireName() {
    return name();
  }

  public String defaultPrefix() {
    return defaultPrefix;
  }

  public static Optional<SequenceKey> parse(String raw) {
    if (raw == null || raw.isBlank()) {
      return Optional.empty();
    }
    String key = raw.trim().toUpperCase(Locale.ROOT);
    return Arrays.stream(values()).filter(v -> v.name().equals(key)).findFirst();
  }

  public static SequenceKey[] catalog() {
    return values();
  }
}