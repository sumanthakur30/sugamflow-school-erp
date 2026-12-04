package com.sugamflow.school.common.customfield;

import com.sugamflow.school.common.tenant.TenantScope;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Masks sensitive custom field values for roles that are not allowed to see them in full. */
public final class CustomFieldMasker {

  private static final String MASK = "********";

  private CustomFieldMasker() {}

  /** Returns a copy of {@code values} (plain field keys) with sensitive entries masked. */
  public static Map<String, Object> mask(
      List<CustomFieldSpec> specs, Map<String, Object> values, TenantScope scope) {
    Map<String, Object> out = new LinkedHashMap<>(values == null ? Map.of() : values);
    for (CustomFieldSpec spec : specs) {
      if (!spec.sensitive() || !out.containsKey(spec.key())) {
        continue;
      }
      if (CustomFieldValidator.canViewUnmasked(spec, scope)) {
        continue;
      }
      out.put(spec.key(), maskValue(spec, out.get(spec.key())));
    }
    return out;
  }

  /** Same as {@link #mask} but over an entity answers map where keys carry the {@code cf_} prefix. */
  public static Map<String, Object> maskAnswers(
      List<CustomFieldSpec> specs, Map<String, Object> answers, TenantScope scope) {
    Map<String, Object> out = new LinkedHashMap<>(answers == null ? Map.of() : answers);
    for (CustomFieldSpec spec : specs) {
      String key = spec.answerKey();
      if (!spec.sensitive() || !out.containsKey(key)) {
        continue;
      }
      if (CustomFieldValidator.canViewUnmasked(spec, scope)) {
        continue;
      }
      out.put(key, maskValue(spec, out.get(key)));
    }
    return out;
  }

  static Object maskValue(CustomFieldSpec spec, Object value) {
    if (value == null) {
      return null;
    }
    String s = String.valueOf(value);
    if (s.isBlank()) {
      return s;
    }
    if (spec.type().isGovernmentId() && s.length() > 4) {
      return MASK + s.substring(s.length() - 4);
    }
    return MASK;
  }
}
