package com.sugamflow.school.reportbuilder.service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Palette + normalization for drag-drop report designer elements (metadata-driven). */
public final class ReportElementCatalog {

  /** Designer sample portrait so {{student.photoDirectUrl}} previews before a student photo exists. */
  public static final String SAMPLE_PHOTO_DATA_URL =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAABACAYAAABcIPRGAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAFQSURBVGhD7dQxDsIwDEZhDssRuAVHZGXmCqAMldBrVduJG6eNh29Bavy/hdvr/fme2Y0/nE0GRMuAaBkQLQPo/niK+E0LtwCO1OAbNVwCOMyCb1k1B3BQDb5p0RTAIS34tlZ1AAd44A2NOQN42BNvSTLAG29J5gvgQW+8JzEHFDzqibckGeCNtyRzBhQ87IE3NOYNKDigBd/WagooOKQG37RoDig4yIJvWbkEFBymwTdquAUsOHILv2nhHtBbBkTLgGgZEM0lgP/zFnzLqjqAQzzwhoY5gEePwJt71AE80gM3bFEF8OGeuIXEAD4YgZvUAXwoEreJAXxgBNx43QB+OBJuzYDeuHUVwA9Gw72rgNEjuDUDeuPWzYBRI7jx2gGjRXCbKmCUCG4yBURHcAupAgo+3AM3bFEHLHjkCLy5xxyw4FEPvKFRHfCPQyz4ltUP8fzWUNoQNcsAAAAASUVORK5CYII=";

  private ReportElementCatalog() {}

  public static final List<Map<String, Object>> ELEMENT_TYPES =
      List.of(
          type("heading", "Heading", 420, 28, true),
          type("text", "Text", 420, 40, true),
          type("field", "Data field", 280, 24, false),
          type("line", "Horizontal line", 500, 2, false),
          type("box", "Box / frame", 320, 80, false),
          type("image", "Image placeholder", 120, 120, false),
          type("qr", "QR code", 120, 120, true),
          type("barcode", "Barcode (CODE_128)", 160, 40, true),
          type("table", "Repeating table / grid", 520, 140, false));

  private static Map<String, Object> type(
      String key, String label, int defaultWidth, int defaultHeight, boolean hasText) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("type", key);
    m.put("label", label);
    m.put("defaultWidth", defaultWidth);
    m.put("defaultHeight", defaultHeight);
    m.put("hasText", hasText);
    return m;
  }

  public static Map<String, Object> newElement(String type, int x, int y) {
    Map<String, Object> def =
        ELEMENT_TYPES.stream()
            .filter(t -> type.equals(t.get("type")))
            .findFirst()
            .orElse(ELEMENT_TYPES.get(1));
    Map<String, Object> el = new LinkedHashMap<>();
    el.put("id", UUID.randomUUID().toString());
    el.put("type", def.get("type"));
    el.put("x", x);
    el.put("y", y);
    el.put("width", def.get("defaultWidth"));
    el.put("height", def.get("defaultHeight"));
    el.put("fontSize", "heading".equals(type) ? 18 : 11);
    el.put("align", "left");
    el.put("bold", "heading".equals(type));
    switch (String.valueOf(def.get("type"))) {
      case "heading" -> el.put("text", "Heading");
      case "text" -> el.put("text", "Sample text {{student.name}}");
      case "field" -> {
        el.put("bind", "student.name");
        el.put("text", "{{student.name}}");
      }
      case "line" -> el.put("text", "");
      case "box" -> el.put("text", "");
      case "image" -> {
        el.put("text", "{{student.photoDirectUrl}}");
        el.put("bind", "student.photoDirectUrl");
        el.put("objectFit", "cover");
      }
      case "qr" -> {
        el.put("bind", "context.verifyUrl");
        el.put("text", "{{context.verifyUrl}}");
      }
      case "barcode" -> {
        // Default: admission no for student ID cards; re-bind to employee.employeeNo for staff.
        el.put("bind", "student.admissionNo");
        el.put("text", "{{student.admissionNo}}");
        el.put("format", "CODE_128");
      }
      case "table", "grid" -> {
        el.put("rowsBind", "marks.rows");
        el.put(
            "columns",
            List.of(
                Map.of("key", "subject", "label", "Subject", "width", 180),
                Map.of("key", "maxMarks", "label", "Max", "width", 70),
                Map.of("key", "marks", "label", "Marks", "width", 70),
                Map.of("key", "grade", "label", "Grade", "width", 70)));
        el.put("header", true);
        el.put("text", "");
      }
      default -> el.put("text", "");
    }
    return el;
  }

  @SuppressWarnings("unchecked")
  public static List<Map<String, Object>> normalizeElements(Object raw) {
    if (!(raw instanceof List<?> list)) {
      return List.of();
    }
    java.util.ArrayList<Map<String, Object>> out = new java.util.ArrayList<>();
    int i = 0;
    for (Object item : list) {
      if (!(item instanceof Map<?, ?> m)) {
        continue;
      }
      Map<String, Object> el = new LinkedHashMap<>((Map<String, Object>) m);
      if (el.get("id") == null || String.valueOf(el.get("id")).isBlank()) {
        el.put("id", "el-" + (++i) + "-" + UUID.randomUUID().toString().substring(0, 8));
      }
      String type = String.valueOf(el.getOrDefault("type", "text"));
      el.put("type", type);
      el.put("x", intOr(el.get("x"), 40));
      el.put("y", intOr(el.get("y"), 40 + i * 28));
      el.put("width", intOr(el.get("width"), defaultWidth(type)));
      el.put("height", intOr(el.get("height"), defaultHeight(type)));
      el.put("fontSize", intOr(el.get("fontSize"), "heading".equals(type) ? 18 : 11));
      el.put("align", String.valueOf(el.getOrDefault("align", "left")));
      if (!el.containsKey("bold")) {
        el.put("bold", "heading".equals(type));
      }
      if (!el.containsKey("text") && el.containsKey("bind")) {
        el.put("text", "{{" + el.get("bind") + "}}");
      }
      if ("image".equals(type)) {
        String text = String.valueOf(el.getOrDefault("text", ""));
        String bind = String.valueOf(el.getOrDefault("bind", ""));
        if (text.contains("student.photoBase64") || "student.photoBase64".equals(bind)) {
          el.put("text", "{{student.photoDirectUrl}}");
          el.put("bind", "student.photoDirectUrl");
        } else if (text.contains("student.photoDirectUrl")
            && (bind.isBlank() || "null".equals(bind))) {
          el.put("bind", "student.photoDirectUrl");
        }
        if (!el.containsKey("objectFit") || String.valueOf(el.get("objectFit")).isBlank()) {
          el.put("objectFit", "cover");
        }
      }
      if ("barcode".equals(type)) {
        if (!el.containsKey("format") || String.valueOf(el.get("format")).isBlank()) {
          el.put("format", "CODE_128");
        }
        if (!el.containsKey("bind") || String.valueOf(el.get("bind")).isBlank()) {
          el.put("bind", "student.admissionNo");
        }
        if (!el.containsKey("text") || String.valueOf(el.get("text")).isBlank()) {
          el.put("text", "{{" + el.get("bind") + "}}");
        }
      }
      if ("table".equals(type) || "grid".equals(type)) {
        el.put("type", "table");
        if (!el.containsKey("rowsBind") || String.valueOf(el.get("rowsBind")).isBlank()) {
          el.put("rowsBind", "marks.rows");
        }
        if (!(el.get("columns") instanceof List<?> cols) || cols.isEmpty()) {
          el.put(
              "columns",
              List.of(
                  Map.of("key", "subject", "label", "Subject", "width", 180),
                  Map.of("key", "maxMarks", "label", "Max", "width", 70),
                  Map.of("key", "marks", "label", "Marks", "width", 70),
                  Map.of("key", "grade", "label", "Grade", "width", 70)));
        }
        if (!el.containsKey("header")) {
          el.put("header", true);
        }
      }
      out.add(el);
    }
    return out;
  }

  private static int defaultWidth(String type) {
    return switch (type) {
      case "line" -> 500;
      case "box" -> 320;
      case "image" -> 120;
      case "qr" -> 120;
      case "barcode" -> 160;
      case "field" -> 280;
      case "table", "grid" -> 520;
      default -> 420;
    };
  }

  private static int defaultHeight(String type) {
    return switch (type) {
      case "heading" -> 28;
      case "line" -> 2;
      case "box" -> 80;
      case "image" -> 120;
      case "qr" -> 120;
      case "barcode" -> 40;
      case "table", "grid" -> 140;
      default -> 24;
    };
  }

  private static int intOr(Object v, int d) {
    if (v instanceof Number n) {
      return n.intValue();
    }
    try {
      return v != null ? Integer.parseInt(String.valueOf(v)) : d;
    } catch (NumberFormatException ex) {
      return d;
    }
  }

  public static Map<String, Object> samplePreviewData() {
    Map<String, Object> student = new LinkedHashMap<>();
    student.put("name", "Priya Nair");
    student.put("grade", "Grade 8");
    student.put("section", "A");
    student.put("admissionNo", "ADM-1001");
    student.put("classApplied", "Grade 8");
    student.put("classSection", "Grade 8 - A");
    student.put("rollNo", "8A12");
    student.put("rollLine", "Roll  8A12  ·  ADM-1001");
    student.put("dob", "10/12/2007");
    student.put("dateOfBirth", "10/12/2007");
    student.put("bloodGroup", "O+");
    student.put("mobileNo", "9999900001");
    student.put("emergencyNo", "9871986210");
    student.put("emergencyContact", "9871986210");
    student.put("pen", "PEN1234567");
    student.put("transportMode", "Bus");
    student.put("penNumber", "PEN1234567");
    student.put("apaarId", "APAAR-998877");
    student.put("photoBase64", "");
    student.put("photoDirectUrl", SAMPLE_PHOTO_DATA_URL);
    student.put("photoContentUrl", "");
    Map<String, Object> employee = new LinkedHashMap<>();
    employee.put("name", "Anita Rao");
    employee.put("fullName", "Anita Rao");
    employee.put("employeeNo", "EMP-204");
    employee.put("designation", "Teacher");
    employee.put("department", "Science");
    Map<String, Object> application = new LinkedHashMap<>();
    application.put("fullName", "Priya Nair");
    application.put("classApplied", "Grade 8");
    application.put("email", "priya@example.com");
    application.put("mobile", "9999900001");
    Map<String, Object> payment = new LinkedHashMap<>();
    payment.put("studentName", "Priya Nair");
    payment.put("admissionNo", "ADM-1001");
    payment.put("feeHead", "Tuition");
    payment.put("amount", "12500");
    payment.put("paymentMode", "UPI");
    Map<String, Object> marks = new LinkedHashMap<>();
    marks.put(
        "rows",
        List.of(
            Map.of("subject", "English", "maxMarks", "100", "marks", "88", "grade", "A"),
            Map.of("subject", "Mathematics", "maxMarks", "100", "marks", "92", "grade", "A+"),
            Map.of("subject", "Science", "maxMarks", "100", "marks", "81", "grade", "A")));
    Map<String, Object> context = new LinkedHashMap<>();
    context.put("organizationId", "demo-school");
    context.put("organizationName", "Demo School");
    context.put("schoolName", "Demo School");
    context.put("branchId", "main");
    context.put("branchName", "Main");
    context.put("academicSessionId", "2025-26");
    context.put("sessionLabel", "2025-2026");
    context.put("issuedAt", "16 Jul 2026");
    context.put("expiresAt", "31 Mar 2027");
    context.put("offerLetterUrl", "https://example.local/offer.pdf");
    context.put("feeReceiptUrl", "https://example.local/receipt.pdf");
    context.put("verifyUrl", "https://example.local/verify/document/demo-token");
    context.put("logoUrl", "");
    context.put("schoolAddress", "12 MG Road, Bengaluru");
    context.put("affiliation", "CBSE Aff. 123456");
    context.put("watermarkText", "Demo School");
    Map<String, Object> data = new LinkedHashMap<>();
    Map<String, Object> exam = new LinkedHashMap<>();
    exam.put("name", "Mid-Term Examination");
    exam.put("termKey", "TERM1");
    exam.put(
        "papers",
        List.of(
            Map.of("name", "Mid-Term", "subject", "English", "examDate", "10 Mar 2026"),
            Map.of("name", "Mid-Term", "subject", "Mathematics", "examDate", "12 Mar 2026"),
            Map.of("name", "Mid-Term", "subject", "Science", "examDate", "14 Mar 2026")));
    data.put("student", student);
    data.put("employee", employee);
    data.put("staff", employee);
    data.put("application", application);
    data.put("payment", payment);
    data.put("marks", marks);
    data.put("exam", exam);
    data.put("document", Map.of("type", "BONAFIDE", "referenceNo", "BNF-2025-26-0001"));
    data.put("context", context);
    data.put(
        "tc",
        Map.of(
            "leavingDate",
            "31 Mar 2026",
            "reason",
            "Parent transfer",
            "remarks",
            "All dues cleared",
            "issuedAt",
            "16 Jul 2026"));
    return data;
  }

  /**
   * CM-5 designer token picker: flat bind paths from {@link #samplePreviewData()} (scalars only;
   * list roots like marks.rows stay as table binds).
   */
  public static List<Map<String, Object>> fieldTokens() {
    List<Map<String, Object>> out = new java.util.ArrayList<>();
    collectTokens("", samplePreviewData(), out);
    // Prefer stable order for the palette.
    out.sort(
        (a, b) ->
            String.valueOf(a.get("path")).compareToIgnoreCase(String.valueOf(b.get("path"))));
    return List.copyOf(out);
  }

  @SuppressWarnings("unchecked")
  private static void collectTokens(String prefix, Object node, List<Map<String, Object>> out) {
    if (!(node instanceof Map<?, ?> map)) {
      return;
    }
    for (Map.Entry<?, ?> e : map.entrySet()) {
      String key = String.valueOf(e.getKey());
      String path = prefix.isEmpty() ? key : prefix + "." + key;
      Object value = e.getValue();
      if (value instanceof Map<?, ?> nested) {
        collectTokens(path, nested, out);
      } else if (value instanceof List<?>) {
        Map<String, Object> token = new LinkedHashMap<>();
        token.put("path", path);
        token.put("label", humanize(path));
        token.put("group", groupOf(path));
        token.put("kind", "list");
        out.add(token);
      } else {
        Map<String, Object> token = new LinkedHashMap<>();
        token.put("path", path);
        token.put("label", humanize(path));
        token.put("group", groupOf(path));
        token.put("kind", "field");
        token.put("sample", value == null ? "" : String.valueOf(value));
        out.add(token);
      }
    }
  }

  private static String groupOf(String path) {
    int dot = path.indexOf('.');
    return dot < 0 ? path : path.substring(0, dot);
  }

  private static String humanize(String path) {
    int dot = path.lastIndexOf('.');
    String leaf = dot < 0 ? path : path.substring(dot + 1);
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < leaf.length(); i++) {
      char c = leaf.charAt(i);
      if (i > 0 && Character.isUpperCase(c) && Character.isLowerCase(leaf.charAt(i - 1))) {
        sb.append(' ');
      }
      sb.append(i == 0 ? Character.toUpperCase(c) : c);
    }
    return sb.toString().replace('_', ' ');
  }
}
