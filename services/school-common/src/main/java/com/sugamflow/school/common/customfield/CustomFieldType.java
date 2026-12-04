package com.sugamflow.school.common.customfield;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/** The 14 custom field types a school can add to a student profile. */
public enum CustomFieldType {
  TEXT,
  LONG_TEXT,
  NUMBER,
  DECIMAL,
  DATE,
  PHONE,
  EMAIL,
  DROPDOWN,
  MULTI_SELECT,
  YES_NO,
  AADHAAR,
  PEN,
  APAAR,
  SAMAGRA_ID;

  public boolean isGovernmentId() {
    return this == AADHAAR || this == PEN || this == APAAR || this == SAMAGRA_ID;
  }

  public boolean hasOptions() {
    return this == DROPDOWN || this == MULTI_SELECT;
  }

  public static Optional<CustomFieldType> parse(Object raw) {
    if (raw == null) {
      return Optional.empty();
    }
    String normalized = String.valueOf(raw).trim().toUpperCase(Locale.ROOT).replace('-', '_');
    return Arrays.stream(values()).filter(t -> t.name().equals(normalized)).findFirst();
  }

  public static List<String> names() {
    return Arrays.stream(values()).map(Enum::name).toList();
  }
}
