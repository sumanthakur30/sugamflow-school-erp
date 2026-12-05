package com.sugamflow.school.settings.service;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Resolves baseline teacher permission codes from staff module settings. */
public final class TeacherPermissionDefaults {

  public static final List<String> BASELINE =
      List.of("MANAGE_CUSTOMERS", "MANAGE_ORDERS");

  private TeacherPermissionDefaults() {}

  @SuppressWarnings("unchecked")
  public static List<String> fromSettings(Map<String, Object> staffSettings) {
    Map<String, Object> settings = staffSettings == null ? Map.of() : staffSettings;
    if (Boolean.FALSE.equals(settings.get("applyTeacherDefaultsOnInvite"))) {
      return List.of();
    }
    Set<String> out = new LinkedHashSet<>();
    Object raw = settings.get("defaultTeacherPermissions");
    if (raw instanceof List<?> list) {
      for (Object item : list) {
        String code = normalize(String.valueOf(item));
        if (!code.isBlank()) {
          out.add(code);
        }
      }
    }
    if (out.isEmpty()) {
      out.addAll(BASELINE);
    }
    if (!Boolean.FALSE.equals(settings.get("teacherCanMarkAttendance"))) {
      out.add("MANAGE_ORDERS");
    }
    if (!Boolean.FALSE.equals(settings.get("teacherCanEnterMarks"))) {
      out.add("MANAGE_CUSTOMERS");
    }
    return new ArrayList<>(out);
  }

  private static String normalize(String raw) {
    return raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
  }
}
