package com.sugamflow.school.admission.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * AM-5 — resolve Applications / register columns from published form {@code listColumns} /
 * {@code showInListing} (D5). Additive; falls back to Vedmarg-shaped defaults.
 */
public final class AdmissionListingColumns {

  /** D5 defaults when form metadata is empty. */
  public static final List<String> DEFAULT_META_KEYS =
      List.of(
          "admissionNo",
          "rollNo",
          "fullName",
          "fatherName",
          "classApplied",
          "sectionLetter",
          "mobile");

  private static final Map<String, String> LABEL_OVERRIDES = Map.ofEntries(
      Map.entry("fullName", "Student Name"),
      Map.entry("admissionNo", "Admission No."),
      Map.entry("rollNo", "Roll No."),
      Map.entry("fatherName", "Father Name"),
      Map.entry("classApplied", "Class"),
      Map.entry("classGrade", "Class"),
      Map.entry("sectionLetter", "Section"),
      Map.entry("mobile", "Mobile"),
      Map.entry("email", "Email"),
      Map.entry("bloodGroup", "Blood Group"),
      Map.entry("status", "Status"),
      Map.entry("createdAt", "Applied On"));

  private AdmissionListingColumns() {}

  /** Meta answer keys for listing / register (no system columns). */
  @SuppressWarnings("unchecked")
  public static List<String> resolveMetaKeys(Map<String, Object> form) {
    Map<String, FieldMeta> fields = fieldIndex(form);
    List<String> fromPayload = new ArrayList<>();
    Object rawCols = form == null ? null : form.get("listColumns");
    if (rawCols instanceof List<?> list) {
      for (Object item : list) {
        if (item == null) continue;
        String key = String.valueOf(item).trim();
        if (!key.isEmpty()) {
          fromPayload.add(key);
        }
      }
    }

    List<String> raw;
    if (!fromPayload.isEmpty()) {
      raw = new ArrayList<>();
      for (String key : fromPayload) {
        FieldMeta meta = fields.get(key);
        if (meta != null && !meta.enabled) {
          continue;
        }
        raw.add(key);
      }
    } else {
      List<String> flagged = new ArrayList<>();
      for (FieldMeta meta : fields.values()) {
        if (meta.enabled && meta.showInListing) {
          flagged.add(meta.key);
        }
      }
      if (!flagged.isEmpty()) {
        raw = flagged;
      } else if (fields.isEmpty()) {
        raw = new ArrayList<>(DEFAULT_META_KEYS);
      } else {
        raw = new ArrayList<>();
        for (String key : DEFAULT_META_KEYS) {
          FieldMeta meta = fields.get(key);
          if (meta == null || meta.enabled) {
            raw.add(key);
          }
        }
      }
    }
    return collapseClassColumns(raw);
  }

  /**
   * D7 export ≠ hide: register uses form {@code listColumns} / showInListing (not UI hide).
   * Sensitive meta fields are omitted when {@code includeSensitive} is false.
   */
  public static List<Map<String, Object>> resolveRegisterColumns(Map<String, Object> form) {
    return resolveRegisterColumns(form, true);
  }

  public static List<Map<String, Object>> resolveRegisterColumns(
      Map<String, Object> form, boolean includeSensitive) {
    Map<String, FieldMeta> fields = fieldIndex(form);
    List<Map<String, Object>> columns = new ArrayList<>();
    for (String key : resolveMetaKeys(form)) {
      FieldMeta meta = fields.get(key);
      if (!includeSensitive && isSensitiveKey(key, meta)) {
        continue;
      }
      String label =
          LABEL_OVERRIDES.getOrDefault(
              key, meta != null && meta.label != null && !meta.label.isBlank() ? meta.label : key);
      Map<String, Object> col = new LinkedHashMap<>();
      col.put("key", key);
      col.put("label", label);
      columns.add(col);
    }
    // Operational export columns (not form fields).
    columns.add(Map.of("key", "status", "label", "Status"));
    columns.add(Map.of("key", "createdAt", "label", "Applied On"));
    return columns;
  }

  private static final Set<String> SENSITIVE_KEYS =
      Set.of("mobile", "aadhaar", "aadhar", "email", "phone");

  private static boolean isSensitiveKey(String key, FieldMeta meta) {
    if (meta != null && meta.sensitive) {
      return true;
    }
    return SENSITIVE_KEYS.contains(normalize(key));
  }

  /** Pull a display value for a register/list column from a list DTO + answers. */
  @SuppressWarnings("unchecked")
  public static String cellValue(Map<String, Object> app, String key) {
    if (app == null || key == null || key.isBlank()) {
      return "";
    }
    Map<String, Object> answers =
        app.get("answers") instanceof Map<?, ?> m
            ? new LinkedHashMap<>((Map<String, Object>) m)
            : Map.of();
    String n = normalize(key);
    return switch (n) {
      case "fullname", "studentname", "applicant", "applicantname" ->
          firstNonBlank(
              str(answers.get("fullName")),
              firstNonBlank(str(answers.get("studentName")), str(app.get("fullName"))));
      case "mobile" ->
          firstNonBlank(str(answers.get("mobile")), str(app.get("mobile")));
      case "email" -> firstNonBlank(str(answers.get("email")), str(app.get("email")));
      case "classapplied", "classsection", "class", "classgrade", "grade" ->
          formatClass(answers, app);
      case "sectionletter", "section", "sectionname" ->
          firstNonBlank(
              str(answers.get("sectionLetter")),
              firstNonBlank(str(answers.get("section")), str(answers.get("sectionName"))));
      case "admissionno" ->
          firstNonBlank(
              str(app.get("enrolledAdmissionNo")),
              firstNonBlank(str(answers.get("admissionNo")), str(app.get("admissionNo"))));
      case "rollno" -> str(answers.get("rollNo"));
      case "fathername" -> str(answers.get("fatherName"));
      case "status" -> str(app.get("status"));
      case "createdat" -> str(app.get("createdAt"));
      case "updatedat" -> str(app.get("updatedAt"));
      default -> str(answers.get(key));
    };
  }

  private static String formatClass(Map<String, Object> answers, Map<String, Object> app) {
    String grade = firstNonBlank(str(answers.get("classGrade")), str(answers.get("grade")));
    String section =
        firstNonBlank(
            str(answers.get("sectionLetter")),
            firstNonBlank(str(answers.get("section")), str(answers.get("sectionName"))));
    if (!grade.isBlank() && !section.isBlank()) {
      return "Grade " + grade + "-" + section;
    }
    if (!grade.isBlank()) {
      return "Grade " + grade;
    }
    return firstNonBlank(str(answers.get("classApplied")), str(app.get("classApplied")));
  }

  private static List<String> collapseClassColumns(List<String> keys) {
    boolean hasClassApplied = false;
    boolean hasSectionLetter = false;
    for (String key : keys) {
      String n = normalize(key);
      if (n.equals("classapplied") || n.equals("classsection") || n.equals("class")) {
        hasClassApplied = true;
      }
      if (n.equals("sectionletter")) {
        hasSectionLetter = true;
      }
    }
    List<String> out = new ArrayList<>();
    Set<String> seen = new LinkedHashSet<>();
    for (String key : keys) {
      String n = normalize(key);
      if (!seen.add(n)) {
        continue;
      }
      if (hasClassApplied && (n.equals("classgrade") || n.equals("grade"))) {
        continue;
      }
      if (hasSectionLetter && (n.equals("section") || n.equals("sectionname"))) {
        continue;
      }
      if (hasClassApplied
          && (n.equals("section") || n.equals("sectionname"))
          && !n.equals("sectionletter")) {
        // keep only when sectionLetter absent — already handled above
      }
      out.add(key);
    }
    return out;
  }

  @SuppressWarnings("unchecked")
  private static Map<String, FieldMeta> fieldIndex(Map<String, Object> form) {
    Map<String, FieldMeta> out = new LinkedHashMap<>();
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
        boolean enabled = !Boolean.FALSE.equals(field.get("enabled"));
        boolean listing = Boolean.TRUE.equals(field.get("showInListing"));
        boolean sensitive = Boolean.TRUE.equals(field.get("sensitive"));
        out.put(key, new FieldMeta(key, str(field.get("label")), enabled, listing, sensitive));
      }
    }
    return out;
  }

  private static String normalize(String key) {
    return key == null ? "" : key.replaceAll("[^a-zA-Z0-9]", "").toLowerCase(Locale.ROOT);
  }

  private static String str(Object v) {
    return v == null ? "" : String.valueOf(v).trim();
  }

  private static String firstNonBlank(String a, String b) {
    if (a != null && !a.isBlank()) return a;
    return b == null ? "" : b;
  }

  private record FieldMeta(
      String key, String label, boolean enabled, boolean showInListing, boolean sensitive) {}
}
