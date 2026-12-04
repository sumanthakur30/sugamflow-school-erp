package com.sugamflow.school.common.customfield;

import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantScope;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.regex.PatternSyntaxException;

/**
 * Server-side validation shared by every service that stores custom field values. Values are keyed
 * by the plain field key; callers translate to and from {@link CustomFieldSpec#ANSWER_PREFIX}.
 */
public final class CustomFieldValidator {

  public static final Pattern KEY_PATTERN = Pattern.compile("^[a-z][a-z0-9_]{1,39}$");
  private static final Pattern PHONE = Pattern.compile("^[0-9+()\\-\\s]{7,20}$");
  private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
  private static final int DEFAULT_TEXT_MAX = 255;
  private static final int DEFAULT_LONG_TEXT_MAX = 2000;

  private CustomFieldValidator() {}

  /**
   * @param accepted normalized values that passed validation and may be stored
   * @param errors field key to message
   * @param ignored keys the caller may not edit or that are hidden by a condition; callers must
   *     keep any stored value for these keys untouched
   */
  public record Result(
      Map<String, Object> accepted, Map<String, String> errors, List<String> ignored) {
    public boolean ok() {
      return errors.isEmpty();
    }
  }

  public static Result validate(
      List<CustomFieldSpec> specs, Map<String, Object> values, TenantScope scope) {
    Map<String, Object> input = values == null ? Map.of() : values;
    Map<String, Object> accepted = new LinkedHashMap<>();
    Map<String, String> errors = new LinkedHashMap<>();
    List<String> ignored = new ArrayList<>();
    for (CustomFieldSpec spec : specs) {
      if (spec.hasVisibilityCondition() && !conditionMet(spec, input)) {
        ignored.add(spec.key());
        continue;
      }
      if (!canEdit(spec, scope)) {
        ignored.add(spec.key());
        continue;
      }
      Object raw = input.get(spec.key());
      if (isBlank(raw)) {
        if (spec.required()) {
          errors.put(spec.key(), spec.label() + " is required");
        }
        continue;
      }
      try {
        accepted.put(spec.key(), normalize(spec, raw));
      } catch (IllegalArgumentException ex) {
        errors.put(spec.key(), ex.getMessage());
      }
    }
    return new Result(accepted, errors, ignored);
  }

  public static boolean canEdit(CustomFieldSpec spec, TenantScope scope) {
    if (spec.editRoles().isEmpty()) {
      return true;
    }
    if (scope == null) {
      return false;
    }
    return SchoolPermissions.canManageInstitutionSettings(scope)
        || spec.editRoles().contains(SchoolPermissions.normalizeRole(scope.roleCode()));
  }

  public static boolean canViewUnmasked(CustomFieldSpec spec, TenantScope scope) {
    if (!spec.sensitive()) {
      return true;
    }
    if (scope == null) {
      return false;
    }
    return SchoolPermissions.canManageInstitutionSettings(scope)
        || spec.viewRoles().contains(SchoolPermissions.normalizeRole(scope.roleCode()));
  }

  static boolean conditionMet(CustomFieldSpec spec, Map<String, Object> values) {
    Object current = values.get(spec.visibleWhenKey());
    if (current == null) {
      return false;
    }
    Set<String> actual = new java.util.LinkedHashSet<>();
    if (current instanceof Iterable<?> it) {
      it.forEach(i -> actual.add(comparable(i)));
    } else {
      actual.add(comparable(current));
    }
    return spec.visibleWhenValues().stream().anyMatch(v -> actual.contains(comparable(v)));
  }

  private static String comparable(Object value) {
    String s = String.valueOf(value).trim().toLowerCase(Locale.ROOT);
    return switch (s) {
      case "yes" -> "true";
      case "no" -> "false";
      default -> s;
    };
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

  private static Object normalize(CustomFieldSpec spec, Object raw) {
    String label = spec.label();
    switch (spec.type()) {
      case TEXT, LONG_TEXT -> {
        String text = String.valueOf(raw).trim();
        int max =
            spec.maxLength() != null
                ? spec.maxLength()
                : spec.type() == CustomFieldType.TEXT ? DEFAULT_TEXT_MAX : DEFAULT_LONG_TEXT_MAX;
        if (text.length() > max) {
          throw new IllegalArgumentException(label + " must be at most " + max + " characters");
        }
        checkPattern(spec, text);
        return text;
      }
      case NUMBER -> {
        double n = parseNumber(label, raw);
        if (n != Math.rint(n)) {
          throw new IllegalArgumentException(label + " must be a whole number");
        }
        checkRange(spec, n);
        return (long) n;
      }
      case DECIMAL -> {
        double n = parseNumber(label, raw);
        checkRange(spec, n);
        return n;
      }
      case DATE -> {
        try {
          return LocalDate.parse(String.valueOf(raw).trim()).toString();
        } catch (DateTimeParseException ex) {
          throw new IllegalArgumentException(label + " must be a date (yyyy-MM-dd)");
        }
      }
      case PHONE -> {
        String phone = String.valueOf(raw).trim();
        if (!PHONE.matcher(phone).matches()) {
          throw new IllegalArgumentException(label + " must be a valid phone number");
        }
        return phone;
      }
      case EMAIL -> {
        String email = String.valueOf(raw).trim();
        if (!EMAIL.matcher(email).matches()) {
          throw new IllegalArgumentException(label + " must be a valid email address");
        }
        return email;
      }
      case DROPDOWN -> {
        String choice = String.valueOf(raw).trim();
        if (!spec.options().contains(choice)) {
          throw new IllegalArgumentException(label + " must be one of the listed options");
        }
        return choice;
      }
      case MULTI_SELECT -> {
        if (!(raw instanceof Iterable<?> it)) {
          throw new IllegalArgumentException(label + " must be a list of options");
        }
        List<String> chosen = new ArrayList<>();
        for (Object item : it) {
          String choice = String.valueOf(item).trim();
          if (!spec.options().contains(choice)) {
            throw new IllegalArgumentException(label + " has an option that is not listed");
          }
          if (!chosen.contains(choice)) {
            chosen.add(choice);
          }
        }
        return chosen;
      }
      case YES_NO -> {
        if (raw instanceof Boolean b) {
          return b;
        }
        String s = String.valueOf(raw).trim().toLowerCase(Locale.ROOT);
        if (s.equals("true") || s.equals("yes")) {
          return true;
        }
        if (s.equals("false") || s.equals("no")) {
          return false;
        }
        throw new IllegalArgumentException(label + " must be Yes or No");
      }
      case AADHAAR -> {
        return digits(label, raw, 12, 12, "a 12 digit Aadhaar number");
      }
      case PEN -> {
        return digits(label, raw, 11, 11, "an 11 digit PEN");
      }
      case APAAR -> {
        return digits(label, raw, 12, 12, "a 12 digit APAAR ID");
      }
      case SAMAGRA_ID -> {
        return digits(label, raw, 8, 9, "an 8 or 9 digit Samagra ID");
      }
      default -> throw new IllegalArgumentException(label + " has an unsupported type");
    }
  }

  private static String digits(String label, Object raw, int min, int max, String what) {
    String d = String.valueOf(raw).replaceAll("[\\s-]", "");
    if (!d.matches("\\d{" + min + "," + max + "}")) {
      throw new IllegalArgumentException(label + " must be " + what);
    }
    return d;
  }

  private static double parseNumber(String label, Object raw) {
    if (raw instanceof Number n) {
      return n.doubleValue();
    }
    try {
      return Double.parseDouble(String.valueOf(raw).trim());
    } catch (NumberFormatException ex) {
      throw new IllegalArgumentException(label + " must be a number");
    }
  }

  private static void checkRange(CustomFieldSpec spec, double n) {
    if (spec.minValue() != null && n < spec.minValue()) {
      throw new IllegalArgumentException(spec.label() + " must be at least " + spec.minValue());
    }
    if (spec.maxValue() != null && n > spec.maxValue()) {
      throw new IllegalArgumentException(spec.label() + " must be at most " + spec.maxValue());
    }
  }

  private static void checkPattern(CustomFieldSpec spec, String text) {
    if (spec.pattern() != null && !spec.pattern().isBlank()) {
      try {
        if (!Pattern.compile(spec.pattern()).matcher(text).matches()) {
          throw new IllegalArgumentException(spec.label() + " does not match the expected format");
        }
      } catch (PatternSyntaxException ex) {
        throw new IllegalArgumentException(spec.label() + " has an invalid format rule");
      }
    }
  }

  /** Checks a definition before it is saved. Returns human readable problems, empty when valid. */
  public static List<String> validateDefinition(CustomFieldSpec spec, Set<String> otherKeys) {
    List<String> problems = new ArrayList<>();
    if (spec.key() == null || !KEY_PATTERN.matcher(spec.key()).matches()) {
      problems.add("Key must be 2-40 characters: lower-case letters, digits and underscores");
    }
    if (spec.label() == null || spec.label().isBlank()) {
      problems.add("Label is required");
    }
    if (spec.type().hasOptions() && spec.options().isEmpty()) {
      problems.add("Add at least one option");
    }
    if (spec.minValue() != null && spec.maxValue() != null && spec.minValue() > spec.maxValue()) {
      problems.add("Minimum cannot be greater than maximum");
    }
    if (spec.pattern() != null && !spec.pattern().isBlank()) {
      try {
        Pattern.compile(spec.pattern());
      } catch (PatternSyntaxException ex) {
        problems.add("Format rule is not a valid pattern");
      }
    }
    if (spec.hasVisibilityCondition()) {
      if (spec.visibleWhenKey().equals(spec.key())) {
        problems.add("A field cannot depend on itself");
      } else if (otherKeys != null && !otherKeys.contains(spec.visibleWhenKey())) {
        problems.add("Show-when field does not exist");
      }
    }
    return problems;
  }
}
