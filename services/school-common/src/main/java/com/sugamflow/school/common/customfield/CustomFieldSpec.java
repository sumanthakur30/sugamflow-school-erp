package com.sugamflow.school.common.customfield;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Definition of one custom field. Values for a field live in the entity {@code answers} map under
 * {@link #ANSWER_PREFIX} + key, so they never collide with built-in profile keys.
 *
 * @param viewRoles roles allowed to see a sensitive value unmasked (config admins always can)
 * @param editRoles roles allowed to change the value; empty means anyone who can save the record
 * @param visibleWhenKey another custom field key that must match for this field to apply
 * @param visibleWhenValues accepted values of {@code visibleWhenKey}; empty means always visible
 */
public record CustomFieldSpec(
    String key,
    String label,
    CustomFieldType type,
    boolean required,
    List<String> options,
    boolean sensitive,
    boolean requireConsent,
    boolean auditAccess,
    Set<String> viewRoles,
    Set<String> editRoles,
    String visibleWhenKey,
    List<String> visibleWhenValues,
    Double minValue,
    Double maxValue,
    Integer maxLength,
    String pattern,
    String helpText,
    int sortOrder) {

  public static final String ANSWER_PREFIX = "cf_";

  public CustomFieldSpec {
    options = options == null ? List.of() : List.copyOf(options);
    viewRoles = viewRoles == null ? Set.of() : Set.copyOf(viewRoles);
    editRoles = editRoles == null ? Set.of() : Set.copyOf(editRoles);
    visibleWhenValues = visibleWhenValues == null ? List.of() : List.copyOf(visibleWhenValues);
  }

  public String answerKey() {
    return ANSWER_PREFIX + key;
  }

  public boolean hasVisibilityCondition() {
    return visibleWhenKey != null && !visibleWhenKey.isBlank() && !visibleWhenValues.isEmpty();
  }

  public static CustomFieldSpec fromMap(Map<String, Object> m) {
    CustomFieldType type = CustomFieldType.parse(m.get("type")).orElse(CustomFieldType.TEXT);
    boolean sensitive =
        m.containsKey("sensitive") ? bool(m.get("sensitive")) : type.isGovernmentId();
    return new CustomFieldSpec(
        str(m.get("key")),
        str(m.get("label")),
        type,
        bool(m.get("required")),
        strList(m.get("options")),
        sensitive,
        bool(m.get("requireConsent")),
        bool(m.get("auditAccess")),
        roleSet(m.get("viewRoles")),
        roleSet(m.get("editRoles")),
        str(m.get("visibleWhenKey")),
        strList(m.get("visibleWhenValues")),
        num(m.get("minValue")),
        num(m.get("maxValue")),
        num(m.get("maxLength")) == null ? null : num(m.get("maxLength")).intValue(),
        str(m.get("pattern")),
        str(m.get("helpText")),
        num(m.get("sortOrder")) == null ? 0 : num(m.get("sortOrder")).intValue());
  }

  public static List<CustomFieldSpec> fromMaps(List<Map<String, Object>> rows) {
    List<CustomFieldSpec> out = new ArrayList<>();
    if (rows != null) {
      for (Map<String, Object> row : rows) {
        if (row != null) {
          out.add(fromMap(row));
        }
      }
    }
    return out;
  }

  public Map<String, Object> toMap() {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("key", key);
    m.put("label", label);
    m.put("type", type.name());
    m.put("required", required);
    m.put("options", options);
    m.put("sensitive", sensitive);
    m.put("requireConsent", requireConsent);
    m.put("auditAccess", auditAccess);
    m.put("viewRoles", new ArrayList<>(viewRoles));
    m.put("editRoles", new ArrayList<>(editRoles));
    m.put("visibleWhenKey", visibleWhenKey);
    m.put("visibleWhenValues", visibleWhenValues);
    m.put("minValue", minValue);
    m.put("maxValue", maxValue);
    m.put("maxLength", maxLength);
    m.put("pattern", pattern);
    m.put("helpText", helpText);
    m.put("sortOrder", sortOrder);
    return m;
  }

  private static String str(Object o) {
    return o == null ? null : String.valueOf(o).trim();
  }

  private static boolean bool(Object o) {
    if (o instanceof Boolean b) {
      return b;
    }
    return o != null && "true".equalsIgnoreCase(String.valueOf(o).trim());
  }

  private static Double num(Object o) {
    if (o instanceof Number n) {
      return n.doubleValue();
    }
    if (o == null || String.valueOf(o).isBlank()) {
      return null;
    }
    try {
      return Double.parseDouble(String.valueOf(o).trim());
    } catch (NumberFormatException ex) {
      return null;
    }
  }

  private static List<String> strList(Object o) {
    List<String> out = new ArrayList<>();
    if (o instanceof Iterable<?> it) {
      for (Object item : it) {
        if (item != null && !String.valueOf(item).isBlank()) {
          out.add(String.valueOf(item).trim());
        }
      }
    }
    return out;
  }

  private static Set<String> roleSet(Object o) {
    Set<String> out = new LinkedHashSet<>();
    for (String s : strList(o)) {
      out.add(s.toUpperCase(Locale.ROOT).replace(' ', '_').replace('-', '_'));
    }
    return out;
  }
}
