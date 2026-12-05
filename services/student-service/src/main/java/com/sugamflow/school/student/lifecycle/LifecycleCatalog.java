package com.sugamflow.school.student.lifecycle;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Default academic lifecycle configuration — no school-specific hardcoding. */
public final class LifecycleCatalog {

  public static final String TYPE_PROMOTION_MAP = "PROMOTION_MAP";
  public static final String TYPE_STATUS_POLICY = "STATUS_POLICY";
  public static final String TYPE_TC_POLICY = "TC_POLICY";
  public static final String TYPE_ACADEMIC_SESSION = "ACADEMIC_SESSION";

  public static final String FEATURE_ACADEMIC_LIFECYCLE = "FEATURE_ACADEMIC_LIFECYCLE";

  public static final String EVENT_PROMOTE = "PROMOTE";
  public static final String EVENT_ROLLOVER = "ROLLOVER";
  public static final String EVENT_TC = "TC_ISSUE";
  public static final String EVENT_MIGRATION = "MIGRATION_ISSUE";
  public static final String EVENT_DROPOUT = "DROPOUT";
  public static final String EVENT_ALUMNI = "ALUMNI";
  public static final String EVENT_SECTION_CHANGE = "SECTION_CHANGE";
  public static final String EVENT_CAMPUS_TRANSFER = "CAMPUS_TRANSFER";
  public static final String EVENT_SEMESTER_PROGRESS = "SEMESTER_PROGRESS";

  public static final String ACTION_BLOCK_TC = "BLOCK_TC";
  public static final String ACTION_BLOCK_MIGRATION = "BLOCK_MIGRATION";

  public static final String MODE_SCHOOL_K12 = "SCHOOL_K12";
  public static final String MODE_COLLEGE_HIGHER_ED = "COLLEGE_HIGHER_ED";

  private LifecycleCatalog() {}

  /** Mode-aware default promotion / progression maps. K-12 remains the default. */
  public static List<Map<String, Object>> defaultPromotionMaps() {
    return defaultPromotionMaps(MODE_SCHOOL_K12);
  }

  public static List<Map<String, Object>> defaultPromotionMaps(String institutionMode) {
    if (MODE_COLLEGE_HIGHER_ED.equalsIgnoreCase(String.valueOf(institutionMode))) {
      return defaultCollegeProgressionMaps();
    }
    List<Map<String, Object>> list = new ArrayList<>();
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("definitionKey", "default_grade_map");
    m.put("name", "Default grade promotion map");
    m.put(
        "mappings",
        Map.of(
            "Grade 7-A", "Grade 8-A",
            "Grade 8-A", "Grade 9-A",
            "Grade 9-A", "Grade 10-A",
            "Grade 10-A", "Grade 11-A",
            "Grade 11-A", "Grade 12-A"));
    m.put("notes", "Customize via Academic Lifecycle admin — keys match classField answers.");
    list.add(m);
    return list;
  }

  public static List<Map<String, Object>> defaultCollegeProgressionMaps() {
    List<Map<String, Object>> list = new ArrayList<>();
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("definitionKey", "default_semester_map");
    m.put("name", "Default semester progression map");
    Map<String, Object> mappings = new LinkedHashMap<>();
    for (int i = 1; i < 8; i++) {
      mappings.put("Sem " + i, "Sem " + (i + 1));
    }
    m.put("mappings", mappings);
    m.put("carryForwardBacklogs", true);
    m.put("notes", "College semester progression with backlog / ATKT carry-forward.");
    list.add(m);
    return list;
  }

  public static List<Map<String, Object>> defaultStatusPolicies() {
    List<Map<String, Object>> list = new ArrayList<>();
    Map<String, Object> p = new LinkedHashMap<>();
    p.put("definitionKey", "default_statuses");
    p.put("name", "Default student status policy");
    p.put(
        "allowedStatuses",
        List.of("ACTIVE", "PROMOTED", "TRANSFERRED", "DROPOUT", "ALUMNI", "TC_ISSUED"));
    p.put("activeStatus", "ACTIVE");
    p.put("promotedStatus", "ACTIVE");
    p.put("tcStatus", "TRANSFERRED");
    p.put("dropoutStatus", "DROPOUT");
    p.put("alumniStatus", "ALUMNI");
    p.put(
        "terminalStatuses",
        List.of("TRANSFERRED", "DROPOUT", "ALUMNI", "TC_ISSUED"));
    list.add(p);
    return list;
  }

  public static List<Map<String, Object>> defaultTcPolicies() {
    return defaultTcPolicies(MODE_SCHOOL_K12);
  }

  public static List<Map<String, Object>> defaultTcPolicies(String institutionMode) {
    List<Map<String, Object>> list = new ArrayList<>();
    if (MODE_COLLEGE_HIGHER_ED.equalsIgnoreCase(String.valueOf(institutionMode))) {
      Map<String, Object> migration = new LinkedHashMap<>();
      migration.put("definitionKey", "default_migration");
      migration.put("name", "Default migration certificate policy");
      migration.put("templateKey", "migration_certificate");
      migration.put("requiredFeatureFlag", "FEATURE_REPORT_BUILDER");
      migration.put("blockIfTerminal", true);
      migration.put("clearanceEnabled", true);
      migration.put("clearanceProviders", List.of("fee", "library"));
      migration.put("blockActions", List.of(ACTION_BLOCK_MIGRATION, ACTION_BLOCK_TC));
      migration.put(
          "notes",
          "Migration / Provisional Degree via Report Designer; clearance via Rule Engine.");
      list.add(migration);
      return list;
    }
    Map<String, Object> t = new LinkedHashMap<>();
    t.put("definitionKey", "default_tc");
    t.put("name", "Default transfer certificate policy");
    t.put("templateKey", "transfer_certificate");
    t.put("requiredFeatureFlag", "FEATURE_REPORT_BUILDER");
    t.put("blockIfTerminal", true);
    t.put("clearanceEnabled", true);
    t.put("clearanceProviders", List.of("fee", "library"));
    t.put("blockActions", List.of(ACTION_BLOCK_TC));
    t.put("notes", "TC PDF via Report Designer; fee/library clearance via Rule Engine (BLOCK_TC).");
    list.add(t);
    return list;
  }

  public static List<Map<String, Object>> defaultSessions() {
    List<Map<String, Object>> list = new ArrayList<>();
    list.add(session("2025-26", "Academic Year 2025-26", "2026-27", true));
    list.add(session("2026-27", "Academic Year 2026-27", null, false));
    return list;
  }

  private static Map<String, Object> session(
      String key, String name, String nextKey, boolean current) {
    Map<String, Object> s = new LinkedHashMap<>();
    s.put("definitionKey", key);
    s.put("name", name);
    s.put("nextSessionKey", nextKey);
    s.put("current", current);
    // SS-1: Apr–Mar school year defaults (overridable from School Profile).
    s.put("schoolMonths", List.of(4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3));
    s.put("sessionStartMonth", 4);
    String[] parts = key.split("-");
    if (parts.length >= 1 && parts[0].matches("\\d{4}")) {
      int startYear = Integer.parseInt(parts[0]);
      s.put("startDate", startYear + "-04-01");
      s.put("endDate", (startYear + 1) + "-03-31");
    }
    return s;
  }
}
