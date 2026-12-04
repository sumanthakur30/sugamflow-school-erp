package com.sugamflow.school.formbuilder.version;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;

/** Pure rules for form versions: lifecycle, layout, scope and payload shape. */
public final class FormVersionRules {

  public static final String DRAFT = "DRAFT";
  public static final String PUBLISHED = "PUBLISHED";
  public static final String ARCHIVED = "ARCHIVED";

  public static final Set<String> LAYOUTS = Set.of("SINGLE", "TABS", "WIZARD_STEPS");

  private FormVersionRules() {}

  public static String normalizeLayout(Object raw) {
    if (raw == null || String.valueOf(raw).isBlank()) {
      return "SINGLE";
    }
    String layout = String.valueOf(raw).trim().toUpperCase(Locale.ROOT);
    if (!LAYOUTS.contains(layout)) {
      throw new FormVersionException(
          HttpStatus.BAD_REQUEST, "INVALID_LAYOUT", "layoutMode must be SINGLE, TABS or WIZARD_STEPS");
    }
    return layout;
  }

  public static String scope(Object raw) {
    if (raw == null) {
      return null;
    }
    String text = String.valueOf(raw).trim();
    return text.isEmpty() ? null : text;
  }

  public static boolean sameScope(String branchA, String sessionA, String branchB, String sessionB) {
    return java.util.Objects.equals(branchA, branchB) && java.util.Objects.equals(sessionA, sessionB);
  }

  public static void requireEditable(String status) {
    if (!DRAFT.equals(status)) {
      throw new FormVersionException(
          HttpStatus.CONFLICT, "NOT_EDITABLE", "Only a DRAFT version can be edited; create a new draft instead");
    }
  }

  public static void requirePublishable(String status) {
    if (!DRAFT.equals(status) && !ARCHIVED.equals(status)) {
      throw new FormVersionException(HttpStatus.CONFLICT, "ALREADY_PUBLISHED", "This version is already published");
    }
  }

  public static int nextVersion(List<Integer> existing) {
    int max = 0;
    for (Integer version : existing) {
      if (version != null && version > max) {
        max = version;
      }
    }
    return max + 1;
  }

  /** Sections must hold uniquely keyed fields; tabbed and wizard layouts need titled sections. */
  @SuppressWarnings("unchecked")
  public static void validatePayload(Map<String, Object> payload, String layoutMode) {
    Map<String, String> problems = new LinkedHashMap<>();
    if (payload == null || !(payload.get("sections") instanceof List<?> sections) || sections.isEmpty()) {
      throw new FormVersionException(
          HttpStatus.BAD_REQUEST, "INVALID_FORM", "A form needs at least one section", Map.of("sections", "required"));
    }
    Set<String> keys = new LinkedHashSet<>();
    int sectionIndex = 0;
    for (Object sectionObj : sections) {
      sectionIndex++;
      if (!(sectionObj instanceof Map<?, ?> section)) {
        problems.put("sections[" + sectionIndex + "]", "must be an object");
        continue;
      }
      Map<String, Object> sectionMap = (Map<String, Object>) section;
      if (!"SINGLE".equals(layoutMode) && isBlank(sectionMap.get("title"))) {
        problems.put("sections[" + sectionIndex + "].title", "required for " + layoutMode);
      }
      Object fields = sectionMap.get("fields");
      if (fields == null) {
        continue;
      }
      if (!(fields instanceof List<?> list)) {
        problems.put("sections[" + sectionIndex + "].fields", "must be a list");
        continue;
      }
      for (Object fieldObj : list) {
        if (!(fieldObj instanceof Map<?, ?> field) || isBlank(field.get("key"))) {
          problems.put("sections[" + sectionIndex + "].fields", "every field needs a key");
          continue;
        }
        String key = String.valueOf(field.get("key")).trim();
        if (!keys.add(key)) {
          problems.put("field:" + key, "duplicate field key");
        }
      }
    }
    if (!problems.isEmpty()) {
      throw new FormVersionException(HttpStatus.BAD_REQUEST, "INVALID_FORM", "Form definition is not valid", problems);
    }
  }

  /** Flat list of {key, label, type, required} for import templates, in form order. */
  @SuppressWarnings("unchecked")
  public static List<Map<String, String>> templateColumns(Map<String, Object> payload) {
    List<Map<String, String>> out = new ArrayList<>();
    if (payload == null || !(payload.get("sections") instanceof List<?> sections)) {
      return out;
    }
    for (Object sectionObj : sections) {
      if (!(sectionObj instanceof Map<?, ?> section) || !(section.get("fields") instanceof List<?> fields)) {
        continue;
      }
      for (Object fieldObj : fields) {
        if (!(fieldObj instanceof Map<?, ?> raw)) {
          continue;
        }
        Map<String, Object> field = (Map<String, Object>) raw;
        if (isBlank(field.get("key"))) {
          continue;
        }
        String type = text(field.get("type"));
        if ("ATTACHMENT".equals(type) || "IMAGE".equals(type) || "SIGNATURE".equals(type)) {
          continue;
        }
        Map<String, String> column = new LinkedHashMap<>();
        column.put("key", text(field.get("key")));
        column.put("label", isBlank(field.get("label")) ? text(field.get("key")) : text(field.get("label")));
        column.put("type", type);
        boolean required = Boolean.TRUE.equals(field.get("mandatory")) || Boolean.TRUE.equals(field.get("required"));
        column.put("required", String.valueOf(required));
        out.add(column);
      }
    }
    return out;
  }

  private static boolean isBlank(Object value) {
    return value == null || String.valueOf(value).isBlank();
  }

  private static String text(Object value) {
    return value == null ? "" : String.valueOf(value).trim();
  }
}
