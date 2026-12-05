package com.sugamflow.school.reportbuilder.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Helpers for repeating table / marksheet grid elements. */
public final class ReportTableElementRules {

  private ReportTableElementRules() {}

  @SuppressWarnings("unchecked")
  public static List<Map<String, Object>> columns(Object raw) {
    if (!(raw instanceof List<?> list)) {
      return List.of();
    }
    List<Map<String, Object>> out = new ArrayList<>();
    for (Object item : list) {
      if (item instanceof Map<?, ?> entry) {
        Map<String, Object> m = new LinkedHashMap<>();
        entry.forEach((k, v) -> m.put(String.valueOf(k), v));
        Map<String, Object> col = new LinkedHashMap<>();
        col.put("key", String.valueOf(m.getOrDefault("key", "")));
        col.put("label", String.valueOf(m.getOrDefault("label", m.getOrDefault("key", ""))));
        Object width = m.get("width");
        if (width instanceof Number n) {
          col.put("width", n.intValue());
        } else {
          try {
            col.put("width", width == null ? 100 : Integer.parseInt(String.valueOf(width)));
          } catch (NumberFormatException ex) {
            col.put("width", 100);
          }
        }
        out.add(col);
      }
    }
    return out;
  }

  @SuppressWarnings("unchecked")
  public static List<Map<String, Object>> resolveRows(Map<String, Object> data, String path) {
    Object cursor = data;
    if (path != null && !path.isBlank()) {
      for (String part : path.split("\\.")) {
        if (!(cursor instanceof Map<?, ?> map)) {
          return List.of();
        }
        cursor = map.get(part);
      }
    }
    if (!(cursor instanceof List<?> list)) {
      return List.of();
    }
    List<Map<String, Object>> rows = new ArrayList<>();
    for (Object item : list) {
      if (item instanceof Map<?, ?> m) {
        rows.add(new LinkedHashMap<>((Map<String, Object>) m));
      }
    }
    return rows;
  }

  public static String cellValue(Map<String, Object> row, String key) {
    if (row == null || key == null || key.isBlank()) {
      return "";
    }
    Object value = row.get(key);
    return value == null ? "" : String.valueOf(value);
  }
}
