package com.sugamflow.school.settings.catalog;

import java.util.List;
import java.util.Map;

/** Active dependents to warn about when disabling a foundational module. */
public final class ModuleDependencyCatalog {

  private static final Map<String, List<String>> DEPENDENTS =
      Map.of(
          "student", List.of("attendance", "exam", "fee", "transport", "hostel", "library", "lms"),
          "admission", List.of("student", "fee"),
          "attendance", List.of("exam", "payroll"),
          "exam", List.of("lms", "parent_portal", "student_portal"),
          "fee", List.of("parent_portal", "hostel", "transport"),
          "staff", List.of("payroll", "teacher_portal"));

  private ModuleDependencyCatalog() {}

  public static List<String> dependentsOf(String moduleKey) {
    if (moduleKey == null) {
      return List.of();
    }
    return DEPENDENTS.getOrDefault(moduleKey, List.of());
  }
}
