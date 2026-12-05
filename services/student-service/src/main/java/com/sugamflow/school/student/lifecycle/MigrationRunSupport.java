package com.sugamflow.school.student.lifecycle;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * Pure helpers for SPM-7 migration batch register — class/section split and orphan-event
 * aggregation. No Spring / DB dependencies.
 */
public final class MigrationRunSupport {

  private MigrationRunSupport() {}

  /** Split "Grade 8-A" → ["Grade 8", "A"]; bare "Nursery" → ["Nursery", ""]. */
  public static String[] splitClassSection(String classSection) {
    if (classSection == null || classSection.isBlank()) {
      return new String[] {"", ""};
    }
    String value = classSection.trim();
    int split = value.lastIndexOf('-');
    if (split <= 0 || split == value.length() - 1) {
      return new String[] {value, ""};
    }
    return new String[] {value.substring(0, split).trim(), value.substring(split + 1).trim()};
  }

  public static String joinDistinct(Collection<String> values) {
    if (values == null || values.isEmpty()) {
      return "";
    }
    TreeSet<String> ordered = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
    for (String v : values) {
      if (v != null) {
        String t = v.trim();
        if (!t.isEmpty()) {
          ordered.add(t);
        }
      }
    }
    return String.join(", ", ordered);
  }

  public static Map<String, String> aggregateClassSections(List<Map<String, Object>> results) {
    Set<String> fromClasses = new LinkedHashSet<>();
    Set<String> fromSections = new LinkedHashSet<>();
    Set<String> toClasses = new LinkedHashSet<>();
    Set<String> toSections = new LinkedHashSet<>();
    if (results != null) {
      for (Map<String, Object> row : results) {
        String[] from = splitClassSection(asString(row.get("fromClass")));
        String[] to = splitClassSection(asString(row.get("toClass")));
        if (!from[0].isEmpty()) {
          fromClasses.add(from[0]);
        }
        if (!from[1].isEmpty()) {
          fromSections.add(from[1]);
        }
        if (!to[0].isEmpty()) {
          toClasses.add(to[0]);
        }
        if (!to[1].isEmpty()) {
          toSections.add(to[1]);
        }
      }
    }
    Map<String, String> out = new LinkedHashMap<>();
    out.put("fromClasses", joinDistinct(fromClasses));
    out.put("fromSections", joinDistinct(fromSections));
    out.put("toClasses", joinDistinct(toClasses));
    out.put("toSections", joinDistinct(toSections));
    return out;
  }

  /**
   * Group orphan (no migration_run_id) promote/rollover events into synthetic batch rows keyed by
   * day + type + from/to class/session so pre-SPM-7 history still appears in the register.
   */
  public static List<Map<String, Object>> deriveOrphanRuns(List<Map<String, Object>> orphanEvents) {
    Map<String, List<Map<String, Object>>> groups = new LinkedHashMap<>();
    if (orphanEvents != null) {
      for (Map<String, Object> event : orphanEvents) {
        String key = orphanGroupKey(event);
        groups.computeIfAbsent(key, k -> new ArrayList<>()).add(event);
      }
    }
    List<Map<String, Object>> runs = new ArrayList<>();
    for (Map.Entry<String, List<Map<String, Object>>> entry : groups.entrySet()) {
      List<Map<String, Object>> events = entry.getValue();
      if (events.isEmpty()) {
        continue;
      }
      Map<String, Object> first = events.get(0);
      Map<String, Object> payload =
          first.get("payload") instanceof Map<?, ?> m
              ? castMap(m)
              : Map.of();
      List<Map<String, Object>> resultRows = new ArrayList<>();
      Instant latest = null;
      for (Map<String, Object> e : events) {
        Map<String, Object> p =
            e.get("payload") instanceof Map<?, ?> m ? castMap(m) : Map.of();
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("fromClass", asString(p.get("fromClass")));
        row.put("toClass", asString(p.get("toClass")));
        resultRows.add(row);
        Instant at = parseInstant(asString(e.get("createdAt")));
        if (at != null && (latest == null || at.isAfter(latest))) {
          latest = at;
        }
      }
      Map<String, String> agg = aggregateClassSections(resultRows);
      String fromSession =
          firstNonBlank(
              asString(payload.get("fromSession")),
              asString(first.get("academicSessionId")));
      String toSession =
          firstNonBlank(
              asString(payload.get("toSession")),
              asString(first.get("academicSessionId")));
      Map<String, Object> run = new LinkedHashMap<>();
      run.put("id", "derived:" + entry.getKey());
      run.put("derived", true);
      run.put("runType", asString(first.get("eventType")));
      run.put("fromSession", fromSession);
      run.put("toSession", toSession);
      run.put("fromClasses", agg.get("fromClasses"));
      run.put("fromSections", agg.get("fromSections"));
      run.put("toClasses", agg.get("toClasses"));
      run.put("toSections", agg.get("toSections"));
      run.put("totalStudents", events.size());
      run.put("actorLabel", "");
      run.put("actorUserId", "");
      run.put("actorRole", "");
      run.put("reason", asString(payload.get("reason")));
      run.put("status", "COMPLETED");
      run.put("createdAt", latest != null ? latest.toString() : asString(first.get("createdAt")));
      run.put("eventIds", events.stream().map(e -> asString(e.get("id"))).toList());
      runs.add(run);
    }
    runs.sort(
        (a, b) -> {
          Instant ia = parseInstant(asString(a.get("createdAt")));
          Instant ib = parseInstant(asString(b.get("createdAt")));
          if (ia == null && ib == null) {
            return 0;
          }
          if (ia == null) {
            return 1;
          }
          if (ib == null) {
            return -1;
          }
          return ib.compareTo(ia);
        });
    return runs;
  }

  private static String orphanGroupKey(Map<String, Object> event) {
    Map<String, Object> payload =
        event.get("payload") instanceof Map<?, ?> m ? castMap(m) : Map.of();
    Instant at = parseInstant(asString(event.get("createdAt")));
    String day = at != null ? at.truncatedTo(ChronoUnit.DAYS).toString() : "unknown";
    return String.join(
        "|",
        asString(event.get("eventType")),
        day,
        asString(payload.get("fromClass")),
        asString(payload.get("toClass")),
        asString(payload.get("fromSession")),
        asString(payload.get("toSession")));
  }

  private static Instant parseInstant(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    try {
      return Instant.parse(raw);
    } catch (Exception ex) {
      return null;
    }
  }

  private static String firstNonBlank(String a, String b) {
    if (a != null && !a.isBlank()) {
      return a;
    }
    return b != null ? b : "";
  }

  private static String asString(Object value) {
    if (value == null) {
      return "";
    }
    String s = String.valueOf(value).trim();
    return "null".equalsIgnoreCase(s) ? "" : s;
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> castMap(Map<?, ?> m) {
    return new LinkedHashMap<>((Map<String, Object>) m);
  }
}
