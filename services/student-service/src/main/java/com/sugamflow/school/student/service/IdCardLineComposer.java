package com.sugamflow.school.student.service;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * IC-CFG-3 / D5 — single line-build rules for Identity issue and preview. Consumed by {@link
 * StudentDocumentService} (issue) and {@code POST /api/student/id-card/preview-lines}.
 *
 * <p>D6 — hardcoded safety-net lines only when zero enabled fields produce any filled value.
 */
public final class IdCardLineComposer {

  private IdCardLineComposer() {}

  public static final class Field implements IdCardLineOrder.OrderedField {
    public String key;
    public String label;
    public String type;
    public boolean on;
    public Integer order;

    @Override
    public String key() {
      return key;
    }

    @Override
    public Integer idCardOrder() {
      return order;
    }
  }

  public record ComposeResult(List<Map<String, Object>> lines, boolean usedFallback) {}

  /**
   * IC-CFG-6 / D7 — map parent_master keys onto non-colliding student catalog keys (matches student
   * module {@code guardianFieldMap} defaults).
   */
  public static final Map<String, String> PARENT_TO_ID_CARD_KEY =
      Map.of(
          "fullName", "guardianFullName",
          "name", "guardianFullName",
          "relation", "guardianRelation",
          "mobile", "guardianMobile",
          "mobileNo", "guardianMobile",
          "email", "guardianEmail");

  @SuppressWarnings("unchecked")
  public static void absorb(Map<String, Field> fields, Map<String, Object> form) {
    absorb(fields, form, null);
  }

  /**
   * @param keyRemap optional parent→catalog key map; null = use field keys as-is. Unmapped keys are
   *     skipped when a remap is provided (avoids fullName/mobile colliding with student chrome).
   */
  @SuppressWarnings("unchecked")
  public static void absorb(
      Map<String, Field> fields, Map<String, Object> form, Map<String, String> keyRemap) {
    if (form == null || fields == null) {
      return;
    }
    Object sectionsObj = form.get("sections");
    if (!(sectionsObj instanceof List<?> sections)) {
      return;
    }
    for (Object sectionObj : sections) {
      if (!(sectionObj instanceof Map<?, ?> section)) {
        continue;
      }
      Object fieldsObj = section.get("fields");
      if (!(fieldsObj instanceof List<?> sectionFields)) {
        continue;
      }
      for (Object fieldObj : sectionFields) {
        if (!(fieldObj instanceof Map<?, ?> raw)) {
          continue;
        }
        Map<String, Object> field = (Map<String, Object>) raw;
        if (!field.containsKey("showOnIdCard")) {
          continue;
        }
        String rawKey = stringOr(field.get("key"), "");
        if (rawKey.isBlank()) {
          continue;
        }
        String key = rawKey;
        if (keyRemap != null) {
          String mapped = keyRemap.get(rawKey);
          if (mapped == null || mapped.isBlank()) {
            continue;
          }
          key = mapped;
        }
        key = IdCardLineOrder.canonicalKey(key);
        boolean on = truthy(field.get("showOnIdCard"));
        Integer order = IdCardLineOrder.parseOrder(field.get("idCardOrder"));
        Field existing = fields.get(key);
        if (existing == null) {
          Field created = new Field();
          created.key = key;
          created.label = stringOr(field.get("label"), key);
          created.type = stringOr(field.get("type"), "TEXTBOX");
          created.on = on;
          created.order = order;
          fields.put(key, created);
        } else {
          if (on) {
            existing.on = true;
          }
          existing.order = IdCardLineOrder.mergeOrder(existing.order, order);
          if (existing.label == null
              || existing.label.isBlank()
              || existing.label.equals(existing.key)
              || "dob".equalsIgnoreCase(existing.label)) {
            String label = stringOr(field.get("label"), "");
            if (!label.isBlank()) {
              existing.label = label;
            }
          }
        }
      }
    }
  }

  /** Primary guardian row from student answers (CFG-6 value wiring). */
  @SuppressWarnings("unchecked")
  public static Map<String, Object> primaryGuardian(Map<String, Object> answers) {
    Object raw = answers == null ? null : answers.get("guardians");
    if (!(raw instanceof List<?> guardians) || guardians.isEmpty()) {
      return Map.of();
    }
    Map<String, Object> fallback = Map.of();
    for (Object row : guardians) {
      if (!(row instanceof Map<?, ?> g)) {
        continue;
      }
      Map<String, Object> guardian = new LinkedHashMap<>();
      for (Map.Entry<?, ?> e : g.entrySet()) {
        if (e.getKey() != null) {
          guardian.put(String.valueOf(e.getKey()), e.getValue());
        }
      }
      if (fallback.isEmpty()) {
        fallback = guardian;
      }
      if (truthy(guardian.get("isPrimary"))) {
        return guardian;
      }
    }
    return fallback;
  }

  /** Put remapped guardian* values onto the compose values map from the primary guardian. */
  public static void putGuardianIdCardValues(
      Map<String, Object> values, Map<String, Object> answers) {
    if (values == null) {
      return;
    }
    Map<String, Object> guardian = primaryGuardian(answers);
    if (guardian.isEmpty()) {
      return;
    }
    String name = stringOr(guardian.get("fullName"), stringOr(guardian.get("name"), ""));
    if (!name.isBlank()) {
      values.putIfAbsent("guardianFullName", name);
      values.putIfAbsent("guardianName", name);
    }
    String relation = stringOr(guardian.get("relation"), "");
    if (!relation.isBlank()) {
      values.putIfAbsent("guardianRelation", relation);
    }
    String mobile = stringOr(guardian.get("mobile"), stringOr(guardian.get("mobileNo"), ""));
    if (!mobile.isBlank()) {
      values.putIfAbsent("guardianMobile", mobile);
    }
    String email = stringOr(guardian.get("email"), "");
    if (!email.isBlank()) {
      values.putIfAbsent("guardianEmail", email);
    }
  }

  /**
   * Overlay draft panel toggles/order onto absorbed fields (CFG-1/2 live preview before save).
   * Keys are canonicalized (dob→dateOfBirth, …). Alias rows in one batch OR {@code showOnIdCard}.
   * Explicit {@code idCardOrder} from the panel <strong>replaces</strong> absorbed form order (so
   * drag / ↑↓ can move a field to a higher index); alias duplicates in the same batch keep the
   * lower order.
   */
  @SuppressWarnings("unchecked")
  public static void applyOverrides(Map<String, Field> fields, Object rawOverrides) {
    if (!(rawOverrides instanceof List<?> list) || fields == null) {
      return;
    }
    java.util.Set<String> showTouched = new java.util.HashSet<>();
    java.util.Set<String> orderTouched = new java.util.HashSet<>();
    for (Object item : list) {
      if (!(item instanceof Map<?, ?> raw)) {
        continue;
      }
      Map<String, Object> row = (Map<String, Object>) raw;
      String key = IdCardLineOrder.canonicalKey(stringOr(row.get("key"), ""));
      if (key == null || key.isBlank()) {
        continue;
      }
      boolean hasShow = row.containsKey("showOnIdCard");
      boolean on = hasShow ? truthy(row.get("showOnIdCard")) : false;
      boolean hasOrder = row.containsKey("idCardOrder");
      Integer order = hasOrder ? IdCardLineOrder.parseOrder(row.get("idCardOrder")) : null;
      Field existing = fields.get(key);
      if (existing == null) {
        if (!hasShow) {
          continue;
        }
        Field created = new Field();
        created.key = key;
        created.label = stringOr(row.get("label"), key);
        created.type = stringOr(row.get("type"), "TEXTBOX");
        created.on = on;
        created.order = order;
        fields.put(key, created);
        showTouched.add(key);
        if (hasOrder) {
          orderTouched.add(key);
        }
      } else {
        if (hasShow) {
          if (showTouched.contains(key)) {
            existing.on = existing.on || on;
          } else {
            existing.on = on;
            showTouched.add(key);
          }
        }
        if (hasOrder) {
          // Draft panel order replaces absorbed form order; only alias duplicates merge min.
          if (orderTouched.contains(key)) {
            existing.order = IdCardLineOrder.mergeOrder(existing.order, order);
          } else {
            existing.order = order;
            orderTouched.add(key);
          }
        }
        String label = stringOr(row.get("label"), "");
        if (!label.isBlank()
            && (existing.label == null
                || existing.label.isBlank()
                || existing.label.equals(existing.key)
                || "dob".equalsIgnoreCase(existing.label))) {
          existing.label = label;
        }
        String type = stringOr(row.get("type"), "");
        if (!type.isBlank()) {
          existing.type = type;
        }
      }
    }
  }

  public static ComposeResult compose(
      Iterable<Field> fields, Map<String, Object> answers, Map<String, Object> values) {
    return compose(fields, answers, values, null);
  }

  /**
   * @param safetyNetFallback optional D6 lines when no enabled field yields a value (staff uses
   *     designation/department/employeeNo; null = student defaults).
   */
  public static ComposeResult compose(
      Iterable<Field> fields,
      Map<String, Object> answers,
      Map<String, Object> values,
      List<Map<String, Object>> safetyNetFallback) {
    Map<String, Object> safeAnswers = answers == null ? Map.of() : answers;
    Map<String, Object> safeValues = values == null ? Map.of() : values;
    List<Field> ordered = IdCardLineOrder.sorted(toList(fields));
    boolean useCustomOrder = IdCardLineOrder.hasAnyOrder(ordered);
    List<Map<String, Object>> lines = new ArrayList<>();

    if (useCustomOrder) {
      boolean classLineEmitted = false;
      for (Field field : ordered) {
        if (!field.on || IdCardLineOrder.isChromeOrSkippedLine(field.key, field.type)) {
          continue;
        }
        if (IdCardLineOrder.isClassKey(field.key)) {
          // One Class line only — classApplied / classGrade / classSection must not stack.
          if (classLineEmitted) {
            continue;
          }
          String[] gradeSection =
              gradeAndSection(safeAnswers, stringOr(safeValues.get("classSection"), ""));
          int before = lines.size();
          addLineIfPresent(
              lines, field.key, field.label, classLine(gradeSection[0], gradeSection[1]));
          if (lines.size() > before) {
            classLineEmitted = true;
          }
          continue;
        }
        addLineIfPresent(
            lines, field.key, field.label, idCardValue(field, safeAnswers, safeValues));
      }
    } else {
      Field classField = null;
      for (Field field : ordered) {
        if (!field.on || !IdCardLineOrder.isClassKey(field.key)) {
          continue;
        }
        if (classField == null
            || "classApplied".equals(field.key)
            || "classSection".equals(field.key)) {
          classField = field;
        }
      }
      if (classField != null) {
        String[] gradeSection =
            gradeAndSection(safeAnswers, stringOr(safeValues.get("classSection"), ""));
        addLineIfPresent(
            lines, classField.key, classField.label, classLine(gradeSection[0], gradeSection[1]));
      }
      for (Field field : ordered) {
        if (!field.on || skipLegacyLine(field)) {
          continue;
        }
        addLineIfPresent(
            lines, field.key, field.label, idCardValue(field, safeAnswers, safeValues));
      }
    }

    boolean anyFilled = !lines.isEmpty();
    if (!anyFilled) {
      // D6 safety net when zero enabled fields yield values (or none enabled).
      List<Map<String, Object>> fallback =
          safetyNetFallback != null && !safetyNetFallback.isEmpty()
              ? safetyNetFallback
              : defaultFallbackLines(safeAnswers, safeValues);
      return new ComposeResult(fitIdCardLines(fallback), true);
    }
    if (useCustomOrder) {
      return new ComposeResult(new ArrayList<>(IdCardLineOrder.capLines(lines)), false);
    }
    return new ComposeResult(fitIdCardLines(lines), false);
  }

  /** IC-CFG-4 — previous hardcoded staff lines used as D6 safety net. */
  public static List<Map<String, Object>> staffSafetyNetLines(Map<String, Object> values) {
    Map<String, Object> v = values == null ? Map.of() : values;
    List<Map<String, Object>> lines = new ArrayList<>();
    lines.add(idLine("designation", "Designation", dashIfBlank(stringOr(v.get("designation"), ""))));
    lines.add(idLine("department", "Department", dashIfBlank(stringOr(v.get("department"), ""))));
    lines.add(idLine("employeeNo", "Employee No", dashIfBlank(stringOr(v.get("employeeNo"), ""))));
    return lines;
  }

  public static Map<String, Object> sampleStaffValues() {
    Map<String, Object> values = new LinkedHashMap<>();
    values.put("fullName", "Anita Rao");
    values.put("name", "Anita Rao");
    values.put("employeeNo", "EMP-1042");
    values.put("designation", "Teacher");
    values.put("department", "Science");
    values.put("mobile", "98765 10042");
    values.put("email", "anita.rao@school.example");
    values.put("employmentType", "Teaching");
    values.put("joiningDate", "01/06/2019");
    return values;
  }

  public static Map<String, Object> sampleStudentValues() {
    Map<String, Object> values = new LinkedHashMap<>();
    values.put("fullName", "Aanya Sharma");
    values.put("name", "Aanya Sharma");
    values.put("admissionNo", "ADM-2025-0142");
    values.put("classApplied", "VIII - A");
    values.put("classSection", "VIII - A");
    values.put("rollNo", "18");
    values.put("penNumber", "PEN-88421");
    values.put("pen", "PEN-88421");
    values.put("apaarId", "APAAR-102938");
    values.put("schoolStudentId", "SF-88421");
    values.put("dob", "12/03/2014");
    values.put("dateOfBirth", "12/03/2014");
    values.put("bloodGroup", "B+");
    values.put("mobile", "98765 43210");
    values.put("mobileNo", "98765 43210");
    values.put("fatherName", "Rohit Sharma");
    return values;
  }

  private static List<Field> toList(Iterable<Field> fields) {
    List<Field> list = new ArrayList<>();
    if (fields != null) {
      for (Field field : fields) {
        if (field != null) {
          list.add(field);
        }
      }
    }
    return list;
  }

  private static boolean skipLegacyLine(Field field) {
    return IdCardLineOrder.isChromeOrSkippedLine(field.key, field.type)
        || IdCardLineOrder.isClassKey(field.key);
  }

  private static List<Map<String, Object>> defaultFallbackLines(
      Map<String, Object> answers, Map<String, Object> values) {
    List<Map<String, Object>> lines = new ArrayList<>();
    String[] gradeSection = gradeAndSection(answers, stringOr(values.get("classSection"), ""));
    String classNoun = stringOr(values.get("classNoun"), "Class");
    lines.add(idLine("classApplied", classNoun, classLine(gradeSection[0], gradeSection[1])));
    lines.add(
        idLine(
            "admissionNo",
            stringOr(values.get("admissionNoNoun"), "Admission No"),
            dashIfBlank(stringOr(values.get("admissionNo"), ""))));
    lines.add(
        idLine(
            "dateOfBirth",
            "Date of birth",
            dashIfBlank(stringOr(values.get("dob"), stringOr(values.get("dateOfBirth"), "")))));
    lines.add(
        idLine("bloodGroup", "Blood group", dashIfBlank(stringOr(values.get("bloodGroup"), ""))));
    lines.add(
        idLine(
            "mobile",
            "Mobile",
            dashIfBlank(stringOr(values.get("mobile"), stringOr(values.get("mobileNo"), "")))));
    String father = guardianName(answers, "Father");
    if (father.isBlank()) {
      father = firstAnswer(answers, "fatherName", "parentName", "guardianName");
    }
    if (father.isBlank()) {
      Map<String, Object> primary = primaryGuardian(answers);
      father = stringOr(primary.get("fullName"), stringOr(primary.get("name"), ""));
    }
    if (father.isBlank()) {
      father =
          stringOr(
              values.get("fatherName"),
              stringOr(values.get("guardianName"), stringOr(values.get("guardianFullName"), "")));
    }
    lines.add(idLine("fatherName", "Father", dashIfBlank(father)));
    return lines;
  }

  /**
   * Keep filled lines only (no empty ― padding). Cap at {@link IdCardLineOrder#MAX_ID_CARD_LINES}.
   */
  private static List<Map<String, Object>> fitIdCardLines(List<Map<String, Object>> lines) {
    List<Map<String, Object>> filled = new ArrayList<>();
    for (Map<String, Object> line : lines) {
      if (present(stringOr(line.get("value"), "")).isEmpty()) {
        continue;
      }
      filled.add(line);
      if (filled.size() >= IdCardLineOrder.MAX_ID_CARD_LINES) {
        break;
      }
    }
    return filled;
  }

  /** Skip enabled fields with no value — do not print label + em-dash on the card. */
  private static void addLineIfPresent(
      List<Map<String, Object>> lines, String key, String label, String value) {
    String presentValue = present(value);
    if (presentValue.isEmpty()) {
      return;
    }
    lines.add(idLine(key, label, presentValue));
  }

  private static Map<String, Object> idLine(String key, String label, String value) {
    Map<String, Object> line = new LinkedHashMap<>();
    line.put("key", key);
    line.put("label", label == null || label.isBlank() ? key : label);
    line.put("value", value == null || value.isBlank() ? "—" : value);
    return line;
  }

  private static String idCardValue(
      Field field, Map<String, Object> answers, Map<String, Object> values) {
    String key = field.key;
    if ("dob".equals(key) || "dateOfBirth".equals(key)) {
      String raw = firstAnswer(answers, "dateOfBirth", "dob", "birthDate");
      if (raw.isBlank()) {
        raw = stringOr(values.get("dateOfBirth"), stringOr(values.get("dob"), ""));
      }
      return dobLabel(raw);
    }
    String type = field.type == null ? "" : field.type.toUpperCase(Locale.ROOT);
    if ("CHECKBOX".equals(type)) {
      String raw = firstAnswer(answers, key);
      if (raw.isBlank()) {
        raw = stringOr(values.get(key), "");
      }
      if (raw.isBlank()) {
        return "—";
      }
      boolean on =
          "true".equalsIgnoreCase(raw) || "yes".equalsIgnoreCase(raw) || "1".equals(raw);
      return on ? "Yes" : "No";
    }
    String raw = present(stringOr(values.get(key), ""));
    if (raw.isEmpty()) {
      raw = firstAnswer(answers, aliasesFor(key));
    }
    if (raw.isEmpty() && "fatherName".equals(key)) {
      raw = guardianName(answers, "Father");
      if (raw.isEmpty()) {
        raw = firstAnswer(answers, "guardianName", "parentName");
      }
    }
    if (raw.isEmpty() && "motherName".equals(key)) {
      raw = guardianName(answers, "Mother");
    }
    if (raw.isEmpty()
        && ("guardianFullName".equals(key)
            || "guardianName".equals(key)
            || "guardianRelation".equals(key)
            || "guardianMobile".equals(key)
            || "guardianEmail".equals(key))) {
      if ("guardianFullName".equals(key) || "guardianName".equals(key)) {
        raw = firstAnswer(answers, "guardianName", "fatherName", "parentName");
        if (raw.isEmpty()) {
          raw = guardianName(answers, "Father");
        }
        if (raw.isEmpty()) {
          Map<String, Object> guardian = primaryGuardian(answers);
          raw = present(stringOr(guardian.get("fullName"), stringOr(guardian.get("name"), "")));
        }
      } else {
        Map<String, Object> guardian = primaryGuardian(answers);
        if ("guardianRelation".equals(key)) {
          raw = present(stringOr(guardian.get("relation"), ""));
        } else if ("guardianMobile".equals(key)) {
          raw = present(stringOr(guardian.get("mobile"), stringOr(guardian.get("mobileNo"), "")));
        } else {
          raw = present(stringOr(guardian.get("email"), ""));
        }
      }
    }
    if (raw.isEmpty() && ("penNumber".equals(key) || "pen".equals(key))) {
      raw = present(stringOr(values.get("pen"), ""));
      if (raw.isEmpty()) {
        raw = present(stringOr(values.get("penNumber"), ""));
      }
    }
    if (raw.isEmpty() && ("mobile".equals(key) || "mobileNo".equals(key))) {
      raw = present(stringOr(values.get("mobileNo"), ""));
      if (raw.isEmpty()) {
        raw = present(stringOr(values.get("mobile"), ""));
      }
    }
    return dashIfBlank(raw);
  }

  private static String[] aliasesFor(String key) {
    return switch (key) {
      case "mobile", "mobileNo" ->
          new String[] {"mobile", "mobileNo", "contactNo", "contactNumber", "phone", "studentMobile"};
      case "bloodGroup" -> new String[] {"bloodGroup", "blood_group", "bloodType"};
      case "penNumber", "pen" -> new String[] {"penNumber", "pen"};
      case "apaarId" -> new String[] {"apaarId", "apaarNumber"};
      case "fatherName" -> new String[] {"fatherName", "parentName", "guardianName"};
      case "motherName" -> new String[] {"motherName"};
      case "guardianFullName", "guardianName" ->
          new String[] {"guardianFullName", "guardianName", "fatherName", "parentName"};
      case "guardianRelation" -> new String[] {"guardianRelation", "relation"};
      case "guardianMobile" -> new String[] {"guardianMobile", "mobile", "mobileNo"};
      case "guardianEmail" -> new String[] {"guardianEmail", "email"};
      case "dob", "dateOfBirth" -> new String[] {"dateOfBirth", "dob", "birthDate"};
      default -> new String[] {key};
    };
  }

  @SuppressWarnings("unchecked")
  private static String guardianName(Map<String, Object> answers, String relation) {
    Object raw = answers.get("guardians");
    if (!(raw instanceof List<?> guardians)) {
      return "";
    }
    for (Object row : guardians) {
      if (!(row instanceof Map<?, ?> guardian)) {
        continue;
      }
      String rel = stringOr(guardian.get("relation"), "");
      if (!relation.equalsIgnoreCase(rel)) {
        continue;
      }
      String name = stringOr(guardian.get("fullName"), "");
      if (name.isBlank()) {
        name = stringOr(guardian.get("name"), "");
      }
      if (!name.isBlank()) {
        return name;
      }
    }
    return "";
  }

  private static String present(String value) {
    if (value == null) {
      return "";
    }
    String trimmed = value.trim();
    return trimmed.isEmpty() || "—".equals(trimmed) ? "" : trimmed;
  }

  private static boolean truthy(Object v) {
    if (v instanceof Boolean b) {
      return b;
    }
    if (v == null) {
      return false;
    }
    String s = String.valueOf(v).trim().toLowerCase(Locale.ROOT);
    return "true".equals(s) || "1".equals(s) || "yes".equals(s);
  }

  private static String stringOr(Object value, String fallback) {
    if (value == null) {
      return fallback;
    }
    String s = String.valueOf(value).trim();
    return s.isEmpty() ? fallback : s;
  }

  private static String firstAnswer(Map<String, Object> answers, String... keys) {
    for (String key : keys) {
      String value = stringOr(answers.get(key), "");
      if (!value.isBlank()) {
        return value;
      }
    }
    return "";
  }

  private static String dashIfBlank(String value) {
    return value == null || value.isBlank() ? "—" : value;
  }

  private static String[] gradeAndSection(Map<String, Object> answers, String fallbackClass) {
    String grade = firstAnswer(answers, "classGrade", "grade", "className");
    String section = firstAnswer(answers, "sectionLetter", "section");
    String combined = firstAnswer(answers, "classSection", "classApplied");
    if (combined.isBlank()) {
      combined = fallbackClass == null ? "" : fallbackClass.trim();
    }
    if (grade.isBlank() && !combined.isBlank()) {
      String[] parts = splitGradeSection(combined);
      grade = parts[0];
      if (section.isBlank()) {
        section = parts[1];
      }
    }
    if (grade.matches("\\d{1,2}") || grade.matches("(?i)[IVX]+")) {
      grade = "Grade " + grade;
    }
    if (section.length() <= 3) {
      section = section.toUpperCase(Locale.ROOT);
    }
    return new String[] {grade, section};
  }

  private static String classLine(String grade, String section) {
    if (grade == null || grade.isBlank()) {
      return "—";
    }
    if (section == null || section.isBlank()) {
      return grade;
    }
    return grade + " - " + section;
  }

  private static String[] splitGradeSection(String raw) {
    String value = raw.trim();
    int paren = value.lastIndexOf('(');
    if (paren > 0 && value.endsWith(")")) {
      String section = value.substring(paren + 1, value.length() - 1).trim();
      if (!section.isBlank() && section.length() <= 3) {
        return new String[] {value.substring(0, paren).trim(), section};
      }
    }
    int spaced = value.lastIndexOf(" - ");
    if (spaced > 0) {
      return new String[] {value.substring(0, spaced).trim(), value.substring(spaced + 3).trim()};
    }
    int dash = Math.max(value.lastIndexOf('-'), value.lastIndexOf('–'));
    if (dash > 0 && value.length() - dash <= 3) {
      return new String[] {value.substring(0, dash).trim(), value.substring(dash + 1).trim()};
    }
    return new String[] {value, ""};
  }

  private static String dobLabel(String raw) {
    if (raw == null || raw.isBlank() || "—".equals(raw.trim())) {
      return "—";
    }
    String value = raw.trim();
    try {
      if (value.matches("\\d{2}/\\d{2}/\\d{4}")) {
        return value;
      }
      if (value.matches("\\d{2}-\\d{2}-\\d{4}")) {
        return LocalDate.parse(value, DateTimeFormatter.ofPattern("dd-MM-yyyy"))
            .format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));
      }
      if (value.length() >= 10 && value.charAt(4) == '-' && value.charAt(7) == '-') {
        return LocalDate.parse(value.substring(0, 10))
            .format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));
      }
    } catch (RuntimeException ignored) {
      return value;
    }
    return value;
  }
}
