package com.sugamflow.school.settings.service;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/**
 * Curated institution terminology keys (D5) and merge/validation helpers. Settings owns the SOT
 * (D7); singular overrides live on {@code institution_profile.payload.terminology}, optional
 * plurals on {@code payload.terminologyPlurals}.
 */
public final class TerminologyRegistry {

  public static final String PAYLOAD_KEY = "terminology";
  public static final String PLURALS_PAYLOAD_KEY = "terminologyPlurals";
  public static final int MAX_LABEL_LENGTH = 64;

  /** Stable v1 keys (~14). Order is the Settings preview strip order. */
  public static final List<String> KEYS =
      List.of(
          "class",
          "section",
          "subject",
          "rollNo",
          "classTeacher",
          "parent",
          "term",
          "reportCard",
          "transferCertificate",
          "academicStructure",
          "staff",
          "exams",
          "student",
          "admissionNo");

  private static final Set<String> KEY_SET = Collections.unmodifiableSet(new LinkedHashSet<>(KEYS));

  private TerminologyRegistry() {}

  public static boolean isKnownKey(String key) {
    return key != null && KEY_SET.contains(key);
  }

  public static Map<String, String> modeDefaults(String institutionMode) {
    return InstitutionProfileService.labelsFor(institutionMode);
  }

  /** Effective singular labels = mode defaults ⊕ sparse tenant overrides (known keys only). */
  public static Map<String, String> effective(String institutionMode, Map<String, String> overrides) {
    Map<String, String> out = new LinkedHashMap<>(modeDefaults(institutionMode));
    if (overrides == null || overrides.isEmpty()) {
      return out;
    }
    for (String key : KEYS) {
      String value = overrides.get(key);
      if (value != null && !value.isBlank()) {
        out.put(key, value.trim());
      }
    }
    return out;
  }

  /** Effective plurals = derived from singular labels ⊕ sparse plural overrides. */
  public static Map<String, String> effectivePlurals(
      Map<String, String> singularLabels, Map<String, String> pluralOverrides) {
    Map<String, String> out = new LinkedHashMap<>();
    if (singularLabels != null) {
      for (Map.Entry<String, String> entry : singularLabels.entrySet()) {
        out.put(entry.getKey(), defaultPlural(entry.getValue()));
      }
    }
    if (pluralOverrides != null) {
      for (String key : KEYS) {
        String value = pluralOverrides.get(key);
        if (value != null && !value.isBlank()) {
          out.put(key, value.trim());
        }
      }
    }
    return out;
  }

  public static String defaultPlural(String singular) {
    if (singular == null || singular.isBlank()) {
      return "";
    }
    String s = singular.trim();
    String lower = s.toLowerCase(Locale.ROOT);
    if (lower.endsWith("ss")
        || lower.endsWith("x")
        || lower.endsWith("z")
        || lower.endsWith("ch")
        || lower.endsWith("sh")) {
      return s + "es";
    }
    if (lower.endsWith("s")) {
      // Already looks plural / invariant (Exams, Tests).
      return s;
    }
    if (lower.endsWith("y")
        && s.length() > 1
        && "aeiou".indexOf(Character.toLowerCase(s.charAt(s.length() - 2))) < 0) {
      return s.substring(0, s.length() - 1) + "ies";
    }
    if (lower.endsWith(".") || lower.contains("/")) {
      // Abbreviations / compound labels stay as-is (Roll No., Parent/Guardian).
      return s;
    }
    return s + "s";
  }

  public static Map<String, String> readOverrides(Map<String, Object> payload) {
    return readLabelMap(payload, PAYLOAD_KEY);
  }

  public static Map<String, String> readPluralOverrides(Map<String, Object> payload) {
    return readLabelMap(payload, PLURALS_PAYLOAD_KEY);
  }

  private static Map<String, String> readLabelMap(Map<String, Object> payload, String payloadKey) {
    if (payload == null) {
      return Map.of();
    }
    Object raw = payload.get(payloadKey);
    if (!(raw instanceof Map<?, ?> map) || map.isEmpty()) {
      return Map.of();
    }
    Map<String, String> out = new LinkedHashMap<>();
    for (Map.Entry<?, ?> entry : map.entrySet()) {
      if (entry.getKey() == null || entry.getValue() == null) {
        continue;
      }
      String key = String.valueOf(entry.getKey()).trim();
      if (!isKnownKey(key)) {
        continue;
      }
      String value = String.valueOf(entry.getValue()).trim();
      if (!value.isEmpty()) {
        out.put(key, value);
      }
    }
    return Collections.unmodifiableMap(out);
  }

  /**
   * Validates and normalizes a client-supplied override map. Unknown keys and oversized labels
   * fail the request. Blank values drop that key (clear one override).
   */
  public static Map<String, String> validateOverrides(Object raw) {
    return validateLabelMap(raw, "terminology overrides");
  }

  public static Map<String, String> validatePlurals(Object raw) {
    return validateLabelMap(raw, "terminology plurals");
  }

  private static Map<String, String> validateLabelMap(Object raw, String what) {
    if (raw == null) {
      return Map.of();
    }
    if (!(raw instanceof Map<?, ?> map)) {
      throw badRequest(what + " must be an object of known keys");
    }
    Map<String, String> out = new LinkedHashMap<>();
    for (Map.Entry<?, ?> entry : map.entrySet()) {
      if (entry.getKey() == null) {
        continue;
      }
      String key = String.valueOf(entry.getKey()).trim();
      if (!isKnownKey(key)) {
        throw badRequest("Unknown terminology key: " + key);
      }
      if (entry.getValue() == null) {
        continue;
      }
      String value = String.valueOf(entry.getValue()).trim();
      if (value.isEmpty()) {
        continue;
      }
      if (value.length() > MAX_LABEL_LENGTH) {
        throw badRequest(
            "Terminology label for '" + key + "' exceeds " + MAX_LABEL_LENGTH + " characters");
      }
      if (value.indexOf('<') >= 0 || value.indexOf('>') >= 0) {
        throw badRequest("Terminology label for '" + key + "' must not contain < or >");
      }
      out.put(key, value);
    }
    return out;
  }

  public static void writeOverrides(Map<String, Object> payload, Map<String, String> overrides) {
    writeLabelMap(payload, PAYLOAD_KEY, overrides);
  }

  public static void writePluralOverrides(Map<String, Object> payload, Map<String, String> plurals) {
    writeLabelMap(payload, PLURALS_PAYLOAD_KEY, plurals);
  }

  private static void writeLabelMap(
      Map<String, Object> payload, String payloadKey, Map<String, String> labels) {
    if (payload == null) {
      throw new IllegalArgumentException("payload is required");
    }
    if (labels == null || labels.isEmpty()) {
      payload.remove(payloadKey);
      return;
    }
    payload.put(payloadKey, new LinkedHashMap<>(labels));
  }

  public static Map<String, Object> detail(
      String institutionMode,
      Map<String, String> overrides,
      Map<String, String> pluralOverrides) {
    String mode = InstitutionProfileService.normalizeMode(institutionMode);
    Map<String, String> defaults = modeDefaults(mode);
    Map<String, String> cleanOverrides = overrides == null ? Map.of() : overrides;
    Map<String, String> cleanPlurals = pluralOverrides == null ? Map.of() : pluralOverrides;
    Map<String, String> labels = effective(mode, cleanOverrides);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("institutionMode", mode);
    out.put("keys", KEYS);
    out.put("defaults", defaults);
    out.put("overrides", cleanOverrides);
    out.put("pluralOverrides", cleanPlurals);
    out.put("labels", labels);
    out.put("plurals", effectivePlurals(labels, cleanPlurals));
    return out;
  }

  /** @deprecated Prefer {@link #detail(String, Map, Map)}. */
  public static Map<String, Object> detail(String institutionMode, Map<String, String> overrides) {
    return detail(institutionMode, overrides, Map.of());
  }

  private static ResponseStatusException badRequest(String message) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
  }

  /** Normalize common aliases toward canonical keys (read-only helper for future UI). */
  public static String canonicalKey(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    String key = raw.trim();
    if (isKnownKey(key)) {
      return key;
    }
    String lower = key.toLowerCase(Locale.ROOT);
    if ("grade".equals(lower) || "standard".equals(lower)) {
      return "class";
    }
    if ("division".equals(lower)) {
      return "section";
    }
    return null;
  }
}
