package com.sugamflow.school.common.form;

import com.sugamflow.school.common.customfield.CustomFieldSpec;
import com.sugamflow.school.common.customfield.CustomFieldValidator;
import com.sugamflow.school.common.tenant.TenantScope;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Shared form-answer validation for admission / public / future consumers.
 *
 * <p>Beyond mandatory checks: EMAIL / PHONE / NUMBER / DATE (+ DROPDOWN option membership when
 * options are present). Respects additive {@code enabled} flags and show-when predicates.
 * Optional {@code cf_*} answers are validated through {@link CustomFieldValidator} when specs are
 * supplied.
 */
public final class FormAnswerValidator {

  private static final Pattern PHONE = Pattern.compile("^[0-9+()\\-\\s]{7,20}$");
  private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

  private FormAnswerValidator() {}

  public record Result(Map<String, String> errors) {
    public boolean ok() {
      return errors == null || errors.isEmpty();
    }

    public String firstMessage() {
      if (!ok()) {
        return errors.values().iterator().next();
      }
      return "";
    }
  }

  public static Result validate(Map<String, Object> form, Map<String, Object> answers) {
    return validate(form, answers, null, null);
  }

  /**
   * @param customFieldSpecs optional STUDENT (or other) custom-field definitions; when non-empty,
   *     {@code cf_*} answers are validated via {@link CustomFieldValidator}
   */
  public static Result validate(
      Map<String, Object> form,
      Map<String, Object> answers,
      List<CustomFieldSpec> customFieldSpecs,
      TenantScope scope) {
    Map<String, Object> input = answers == null ? Map.of() : answers;
    Map<String, String> errors = new LinkedHashMap<>();

    for (FieldDef field : flattenFields(form)) {
      if (!field.enabled) {
        continue;
      }
      if (!conditionMet(field.visibleWhenKey, field.visibleWhenValues, input)) {
        continue;
      }
      Object value = input.get(field.key);
      String message = validateTyped(field, value);
      if (message != null && !message.isBlank()) {
        errors.putIfAbsent(field.key, message);
      }
    }

    if (customFieldSpecs != null && !customFieldSpecs.isEmpty()) {
      Map<String, Object> cfValues = extractCustomFieldValues(input, customFieldSpecs);
      CustomFieldValidator.Result cf =
          CustomFieldValidator.validate(customFieldSpecs, cfValues, scope);
      if (!cf.ok()) {
        for (Map.Entry<String, String> e : cf.errors().entrySet()) {
          errors.putIfAbsent(CustomFieldSpec.ANSWER_PREFIX + e.getKey(), e.getValue());
        }
      }
    } else {
      // No catalog specs: still apply form-field rules for keys already covered above.
      // Extra cf_* keys without a form field stay unvalidated (additive / hybrid answers).
    }

    return new Result(errors);
  }

  /** Resolve stamped form version from submit body or live form payload (D2). */
  public static Integer resolveFormVersion(Map<String, Object> body, Map<String, Object> form) {
    Integer fromBody = asInteger(body == null ? null : body.get("formVersion"));
    if (fromBody == null && body != null) {
      fromBody = asInteger(body.get("version"));
    }
    if (fromBody != null) {
      return fromBody;
    }
    if (form == null) {
      return null;
    }
    Integer fromForm = asInteger(form.get("formVersion"));
    if (fromForm == null) {
      fromForm = asInteger(form.get("version"));
    }
    return fromForm;
  }

  static String validateTyped(FieldDef field, Object value) {
    String type = field.type;
    String label = field.label;

    if ("CHECKBOX".equals(type)) {
      if (field.mandatory && !isTruthy(value)) {
        return "Mandatory field missing: " + label;
      }
      return null;
    }

    if (isBlank(value)) {
      if (field.mandatory) {
        return "Mandatory field missing: " + label;
      }
      return null;
    }

    String text = stringify(value);
    return switch (type) {
      case "EMAIL" -> EMAIL.matcher(text).matches() ? null : label + " must be a valid email address";
      case "PHONE" -> validatePhone(field.key, label, text);
      case "NUMBER", "CURRENCY" -> validateNumber(field, text, value);
      case "DATE" -> validateDate(label, text);
      case "DROPDOWN", "RADIO" -> validateChoice(field, text);
      case "MULTI_SELECT" -> validateMulti(field, value);
      default -> {
        if ("aadhaar".equals(field.key) || "aadhaarNumber".equals(field.key)) {
          String digits = text.replaceAll("\\D", "");
          if (!digits.isEmpty() && digits.length() != 12) {
            yield "Aadhaar must be exactly 12 digits";
          }
        }
        yield null;
      }
    };
  }

  private static String validatePhone(String key, String label, String text) {
    if (!PHONE.matcher(text).matches()) {
      return label + " must be a valid phone number";
    }
    if (looksLikeMobileKey(key)) {
      String digits = text.replaceAll("\\D", "");
      if (digits.length() < 10) {
        return "Enter a valid 10-digit mobile number";
      }
    }
    return null;
  }

  private static String validateNumber(FieldDef field, String text, Object value) {
    double n;
    try {
      if (value instanceof Number num) {
        n = num.doubleValue();
      } else {
        n = Double.parseDouble(text);
      }
    } catch (NumberFormatException ex) {
      return field.label + " must be a number";
    }
    if (field.minValue != null && n < field.minValue) {
      return field.label + " must be at least " + field.minValue.longValue();
    }
    if (field.maxValue != null && n > field.maxValue) {
      return field.label + " must be at most " + field.maxValue.longValue();
    }
    return null;
  }

  private static String validateDate(String label, String text) {
    try {
      LocalDate.parse(text);
      return null;
    } catch (DateTimeParseException ex) {
      return label + " must be a date (yyyy-MM-dd)";
    }
  }

  private static String validateChoice(FieldDef field, String text) {
    if (field.options.isEmpty()) {
      return null;
    }
    if (!field.options.contains(text)) {
      return field.label + " must be one of the listed options";
    }
    return null;
  }

  private static String validateMulti(FieldDef field, Object value) {
    if (!(value instanceof Iterable<?> it)) {
      return field.label + " must be a list of options";
    }
    if (field.options.isEmpty()) {
      return null;
    }
    for (Object item : it) {
      if (!field.options.contains(String.valueOf(item).trim())) {
        return field.label + " has an option that is not listed";
      }
    }
    return null;
  }

  static boolean conditionMet(
      String visibleWhenKey, List<String> visibleWhenValues, Map<String, Object> answers) {
    if (visibleWhenKey == null || visibleWhenKey.isBlank() || visibleWhenValues.isEmpty()) {
      return true;
    }
    Object current = answers.get(visibleWhenKey);
    if (current == null) {
      return false;
    }
    Set<String> actual = new LinkedHashSet<>();
    if (current instanceof Iterable<?> it) {
      it.forEach(i -> actual.add(comparable(i)));
    } else {
      actual.add(comparable(current));
    }
    return visibleWhenValues.stream().map(FormAnswerValidator::comparable).anyMatch(actual::contains);
  }

  private static String comparable(Object value) {
    String s = String.valueOf(value).trim().toLowerCase(Locale.ROOT);
    return switch (s) {
      case "yes" -> "true";
      case "no" -> "false";
      default -> s;
    };
  }

  private static boolean looksLikeMobileKey(String key) {
    String k = String.valueOf(key == null ? "" : key).toLowerCase(Locale.ROOT);
    return "mobile".equals(k)
        || "guardianmobile".equals(k)
        || k.contains("mobile")
        || k.contains("phone");
  }

  private static Map<String, Object> extractCustomFieldValues(
      Map<String, Object> answers, List<CustomFieldSpec> specs) {
    Map<String, Object> out = new LinkedHashMap<>();
    for (CustomFieldSpec spec : specs) {
      Object prefixed = answers.get(spec.answerKey());
      if (prefixed != null) {
        out.put(spec.key(), prefixed);
        continue;
      }
      Object plain = answers.get(spec.key());
      if (plain != null) {
        out.put(spec.key(), plain);
      }
    }
    return out;
  }

  @SuppressWarnings("unchecked")
  static List<FieldDef> flattenFields(Map<String, Object> form) {
    List<FieldDef> out = new ArrayList<>();
    if (form == null) {
      return out;
    }
    Object sectionsObj = form.get("sections");
    if (!(sectionsObj instanceof List<?> sections)) {
      // Public forms may expose a flat fields array.
      Object fieldsObj = form.get("fields");
      if (fieldsObj instanceof List<?> fields) {
        for (Object fieldObj : fields) {
          FieldDef def = toField(fieldObj);
          if (def != null) {
            out.add(def);
          }
        }
      }
      return out;
    }
    for (Object sectionObj : sections) {
      if (!(sectionObj instanceof Map<?, ?> section)) {
        continue;
      }
      Object fieldsObj = section.get("fields");
      if (!(fieldsObj instanceof List<?> fields)) {
        continue;
      }
      for (Object fieldObj : fields) {
        FieldDef def = toField(fieldObj);
        if (def != null) {
          out.add(def);
        }
      }
    }
    return out;
  }

  @SuppressWarnings("unchecked")
  private static FieldDef toField(Object fieldObj) {
    if (!(fieldObj instanceof Map<?, ?> raw)) {
      return null;
    }
    Map<String, Object> field = (Map<String, Object>) raw;
    String key = String.valueOf(field.getOrDefault("key", "")).trim();
    if (key.isEmpty()) {
      return null;
    }
    Object typeRaw = field.get("type");
    String type =
        String.valueOf(typeRaw == null ? "TEXTBOX" : typeRaw).trim().toUpperCase(Locale.ROOT)
            .replace('-', '_');
    Object labelRaw = field.get("label");
    String label = labelRaw == null || String.valueOf(labelRaw).isBlank() ? key : String.valueOf(labelRaw);
    boolean mandatory =
        Boolean.TRUE.equals(field.get("mandatory")) || Boolean.TRUE.equals(field.get("required"));
    boolean enabled = !Boolean.FALSE.equals(field.get("enabled"));
    List<String> options = stringList(field.get("options"));
    if (options.isEmpty()) {
      options = stringList(field.get("choices"));
    }
    String visibleWhenKey = blankToNull(field.get("visibleWhenKey"));
    List<String> visibleWhenValues = stringList(field.get("visibleWhenValues"));
    Double minValue = asDouble(field.get("minValue"));
    Double maxValue = asDouble(field.get("maxValue"));
    return new FieldDef(
        key, label, type, mandatory, enabled, options, visibleWhenKey, visibleWhenValues, minValue, maxValue);
  }

  private static List<String> stringList(Object raw) {
    if (!(raw instanceof Iterable<?> it)) {
      return List.of();
    }
    List<String> out = new ArrayList<>();
    for (Object item : it) {
      if (item == null) {
        continue;
      }
      String s = String.valueOf(item).trim();
      if (!s.isEmpty()) {
        out.add(s);
      }
    }
    return out;
  }

  private static String blankToNull(Object raw) {
    if (raw == null) {
      return null;
    }
    String s = String.valueOf(raw).trim();
    return s.isEmpty() ? null : s;
  }

  private static Integer asInteger(Object raw) {
    if (raw == null) {
      return null;
    }
    if (raw instanceof Number n) {
      return n.intValue();
    }
    String s = String.valueOf(raw).trim();
    if (s.isEmpty()) {
      return null;
    }
    try {
      return Integer.parseInt(s);
    } catch (NumberFormatException ex) {
      return null;
    }
  }

  private static Double asDouble(Object raw) {
    if (raw == null) {
      return null;
    }
    if (raw instanceof Number n) {
      return n.doubleValue();
    }
    try {
      return Double.parseDouble(String.valueOf(raw).trim());
    } catch (NumberFormatException ex) {
      return null;
    }
  }

  private static boolean isBlank(Object raw) {
    if (raw == null) {
      return true;
    }
    if (raw instanceof Iterable<?> it) {
      return !it.iterator().hasNext();
    }
    return String.valueOf(raw).isBlank();
  }

  private static boolean isTruthy(Object value) {
    if (Boolean.TRUE.equals(value)) {
      return true;
    }
    return "true".equalsIgnoreCase(String.valueOf(value));
  }

  private static String stringify(Object value) {
    if (value instanceof Iterable<?> it) {
      return "";
    }
    return String.valueOf(value).trim();
  }

  record FieldDef(
      String key,
      String label,
      String type,
      boolean mandatory,
      boolean enabled,
      List<String> options,
      String visibleWhenKey,
      List<String> visibleWhenValues,
      Double minValue,
      Double maxValue) {}
}
