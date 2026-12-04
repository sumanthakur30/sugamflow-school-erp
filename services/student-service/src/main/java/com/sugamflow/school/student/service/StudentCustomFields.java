package com.sugamflow.school.student.service;

import com.sugamflow.school.common.customfield.CustomFieldMasker;
import com.sugamflow.school.common.customfield.CustomFieldSpec;
import com.sugamflow.school.common.customfield.CustomFieldValidator;
import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.web.StudentException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Custom field handling for student answers. Definitions come from form-builder-service; values
 * are stored in {@code answers} under {@code cf_<key>}. Pure functions so they are easy to test.
 */
final class StudentCustomFields {

  private static final String MASK = "********";

  private StudentCustomFields() {}

  static boolean hasCustomValues(Map<String, Object> answers) {
    return answers != null
        && answers.keySet().stream().anyMatch(k -> k.startsWith(CustomFieldSpec.ANSWER_PREFIX));
  }

  /**
   * Validates custom field values arriving on a write and returns the final {@code cf_} entries to
   * store.
   *
   * @param existing current stored answers (empty on create)
   * @param incoming keys are plain field keys
   * @param enforceRequired true when the caller submitted a full custom field set (new wizard)
   * @param definitions null when form-builder could not be reached
   */
  static Map<String, Object> prepareWrite(
      List<CustomFieldSpec> definitions,
      Map<String, Object> existing,
      Map<String, Object> rawIncoming,
      boolean enforceRequired,
      TenantScope scope) {
    Map<String, Object> result = new LinkedHashMap<>();
    Map<String, Object> incoming = new LinkedHashMap<>();
    if (rawIncoming != null) {
      incoming.putAll(rawIncoming);
      incoming.values().removeIf(v -> v instanceof String s && s.startsWith(MASK));
    }
    if (existing != null) {
      existing.forEach(
          (k, v) -> {
            if (k.startsWith(CustomFieldSpec.ANSWER_PREFIX)) {
              result.put(k, v);
            }
          });
    }
    if (incoming.isEmpty()) {
      return result;
    }
    if (definitions == null) {
      throw new StudentException(
          "CUSTOM_FIELDS_UNAVAILABLE",
          "Custom fields could not be checked right now. Please try again in a moment.");
    }

    Map<String, Object> merged = new LinkedHashMap<>();
    result.forEach((k, v) -> merged.put(k.substring(CustomFieldSpec.ANSWER_PREFIX.length()), v));
    merged.putAll(incoming);

    List<CustomFieldSpec> editable =
        definitions.stream()
            .filter(spec -> canWrite(spec, scope, result.containsKey(spec.answerKey())))
            .toList();
    CustomFieldValidator.Result check = CustomFieldValidator.validate(editable, merged, scope);

    Map<String, String> errors = new LinkedHashMap<>(check.errors());
    errors
        .keySet()
        .removeIf(
            key ->
                !incoming.containsKey(key)
                    && !(enforceRequired && isMissingRequired(definitions, key, merged)));
    if (!errors.isEmpty()) {
      throw new StudentException("VALIDATION", String.join("; ", errors.values()));
    }

    for (CustomFieldSpec spec : editable) {
      String key = spec.key();
      if (check.ignored().contains(key) || !incoming.containsKey(key)) {
        continue;
      }
      if (check.accepted().containsKey(key)) {
        result.put(spec.answerKey(), check.accepted().get(key));
      } else {
        result.remove(spec.answerKey());
      }
    }
    return result;
  }

  /**
   * A caller who cannot see a stored sensitive value in full may not overwrite it, but may enter it
   * when the field is still empty (admission desk staff).
   */
  private static boolean canWrite(CustomFieldSpec spec, TenantScope scope, boolean hasStoredValue) {
    return !hasStoredValue || CustomFieldValidator.canViewUnmasked(spec, scope);
  }

  private static boolean isMissingRequired(
      List<CustomFieldSpec> definitions, String key, Map<String, Object> merged) {
    Object value = merged.get(key);
    boolean blank = value == null || String.valueOf(value).isBlank();
    return blank && definitions.stream().anyMatch(s -> s.key().equals(key) && s.required());
  }

  /**
   * Returns a copy of {@code answers} with sensitive custom values masked for this caller. When
   * definitions are unavailable every custom value is masked unless the caller is a config admin.
   */
  static Map<String, Object> maskAnswers(
      List<CustomFieldSpec> definitions, Map<String, Object> answers, TenantScope scope) {
    if (!hasCustomValues(answers)) {
      return answers;
    }
    if (definitions == null) {
      if (SchoolPermissions.canManageInstitutionSettings(scope)) {
        return answers;
      }
      Map<String, Object> out = new LinkedHashMap<>(answers);
      out.replaceAll((k, v) -> k.startsWith(CustomFieldSpec.ANSWER_PREFIX) ? MASK : v);
      return out;
    }
    return CustomFieldMasker.maskAnswers(definitions, answers, scope);
  }

  static Map<String, Object> customValues(Map<String, Object> answers) {
    if (answers == null) {
      return Map.of();
    }
    return answers.entrySet().stream()
        .filter(e -> e.getKey().startsWith(CustomFieldSpec.ANSWER_PREFIX))
        .collect(
            Collectors.toMap(
                e -> e.getKey().substring(CustomFieldSpec.ANSWER_PREFIX.length()),
                Map.Entry::getValue,
                (a, b) -> b,
                LinkedHashMap::new));
  }
}
