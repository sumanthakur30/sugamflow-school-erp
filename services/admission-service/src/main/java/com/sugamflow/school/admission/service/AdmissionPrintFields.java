package com.sugamflow.school.admission.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * AM-8 — build printable field rows from form {@code showOnPrint} / {@code enabled} flags (D7).
 */
public final class AdmissionPrintFields {

  private AdmissionPrintFields() {}

  /**
   * Rows for the admission_form report table: {@code [{label, value}, ...]}. Disabled or
   * {@code showOnPrint=false} fields are omitted; missing showOnPrint defaults to true.
   */
  @SuppressWarnings("unchecked")
  public static List<Map<String, Object>> rows(Map<String, Object> form, Map<String, Object> answers) {
    Map<String, Object> values = answers == null ? Map.of() : answers;
    List<Map<String, Object>> out = new ArrayList<>();
    if (form == null) {
      return out;
    }
    Object sectionsObj = form.get("sections");
    if (!(sectionsObj instanceof List<?> sections)) {
      return out;
    }
    for (Object sectionObj : sections) {
      if (!(sectionObj instanceof Map<?, ?>)) {
        continue;
      }
      Map<String, Object> section = (Map<String, Object>) sectionObj;
      Object fieldsObj = section.get("fields");
      if (!(fieldsObj instanceof List<?> fields)) {
        continue;
      }
      for (Object fieldObj : fields) {
        if (!(fieldObj instanceof Map<?, ?>)) {
          continue;
        }
        Map<String, Object> field = (Map<String, Object>) fieldObj;
        String key = str(field.get("key"));
        if (key.isBlank()) {
          continue;
        }
        if (Boolean.FALSE.equals(field.get("enabled"))) {
          continue;
        }
        if (Boolean.FALSE.equals(field.get("showOnPrint"))) {
          continue;
        }
        String label = str(field.get("label"));
        if (label.isBlank()) {
          label = key;
        }
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("label", label);
        row.put("value", displayValue(values.get(key)));
        out.add(row);
      }
    }
    return out;
  }

  private static String displayValue(Object raw) {
    if (raw == null) {
      return "";
    }
    if (raw instanceof List<?> list) {
      List<String> parts = new ArrayList<>();
      for (Object item : list) {
        String text = str(item);
        if (!text.isBlank()) {
          parts.add(text);
        }
      }
      return String.join(", ", parts);
    }
    return str(raw);
  }

  private static String str(Object v) {
    return v == null ? "" : String.valueOf(v).trim();
  }
}
