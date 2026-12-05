package com.sugamflow.school.settings.dashboard;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Default role_dashboard_config payloads for the seven Slice 2 workspaces. */
public final class RoleDashboardDefaults {

  private RoleDashboardDefaults() {}

  public static Map<String, Object> forRole(String role) {
    String key = role == null ? "" : role.trim().toUpperCase();
    return switch (key) {
      case "SUPER_ADMIN" -> base(
          "Platform home",
          "Institutions, subscriptions, and support health across SugamFlow School.",
          List.of("kpis", "quickActions", "priority", "attention"),
          List.of());
      case "SHOP_OWNER", "OWNER", "ADMIN", "PRINCIPAL" -> base(
          "School home",
          "Campus KPIs, attendance coverage, fee health, and exceptions needing action.",
          List.of("kpis", "quickActions", "priority", "attention", "exceptions"),
          List.of());
      case "RECEPTION", "RECEPTIONIST" -> base(
          "Front-desk home",
          "Today's enquiries, admissions follow-ups, and gate-pass shortcuts.",
          List.of("kpis", "quickActions", "priority", "attention"),
          List.of("exceptions"));
      case "ACCOUNTANT", "ACCOUNTS", "FINANCE" -> base(
          "Finance home",
          "Collections, pending dues, and daybook shortcuts for the fee desk.",
          List.of("kpis", "quickActions", "priority", "attention", "exceptions"),
          List.of());
      case "TEACHER" -> base(
          "Teacher home",
          "Your classes, timetable slots, and attendance/marks shortcuts.",
          List.of("kpis", "quickActions", "priority", "attention"),
          List.of("exceptions"));
      case "PARENT", "GUARDIAN" -> base(
          "Parent home",
          "Linked children, attendance, fees due, and the latest result.",
          List.of("kpis", "quickActions", "priority", "attention"),
          List.of("exceptions"));
      case "STUDENT" -> base(
          "Student home",
          "Attendance, next class, homework, and published results.",
          List.of("kpis", "quickActions", "priority", "attention"),
          List.of("exceptions"));
      default -> base(
          "Staff dashboard",
          "Campus overview and priority actions for your role.",
          List.of("kpis", "quickActions", "priority", "attention"),
          List.of("exceptions"));
    };
  }

  private static Map<String, Object> base(
      String title, String subtitle, List<String> order, List<String> hidden) {
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("title", title);
    out.put("subtitle", subtitle);
    out.put("widgetOrder", order);
    out.put("hiddenWidgets", hidden);
    // Legacy key kept so older clients keep working.
    out.put("widgets", List.of("summary", "notices", "quickActions"));
    out.put("reports", List.of());
    return out;
  }
}
