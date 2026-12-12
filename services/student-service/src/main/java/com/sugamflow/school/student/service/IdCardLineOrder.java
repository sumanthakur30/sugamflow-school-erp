package com.sugamflow.school.student.service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/**
 * IC-CFG-2 / D4 — integer {@code idCardOrder} on form field metadata. When any field carries an
 * order, printed lines follow that order (section absorb order is ignored) and are capped at
 * {@link #MAX_ID_CARD_LINES} without fill/blank reshuffle.
 */
public final class IdCardLineOrder {

  public static final int MAX_ID_CARD_LINES = 8;

  private IdCardLineOrder() {}

  public static Integer parseOrder(Object raw) {
    if (raw == null) {
      return null;
    }
    if (raw instanceof Number number) {
      return number.intValue();
    }
    String text = String.valueOf(raw).trim();
    if (text.isEmpty()) {
      return null;
    }
    try {
      return (int) Double.parseDouble(text);
    } catch (NumberFormatException ex) {
      return null;
    }
  }

  /** Lower defined order wins when the same key appears on multiple forms. */
  public static Integer mergeOrder(Integer existing, Integer incoming) {
    if (existing == null) {
      return incoming;
    }
    if (incoming == null) {
      return existing;
    }
    return Math.min(existing, incoming);
  }

  public static boolean hasAnyOrder(Collection<? extends OrderedField> fields) {
    if (fields == null) {
      return false;
    }
    for (OrderedField field : fields) {
      if (field != null && field.idCardOrder() != null) {
        return true;
      }
    }
    return false;
  }

  public static <T extends OrderedField> List<T> sorted(Collection<T> fields) {
    List<T> list = new ArrayList<>();
    if (fields != null) {
      for (T field : fields) {
        if (field != null) {
          list.add(field);
        }
      }
    }
    if (!hasAnyOrder(list)) {
      return list;
    }
    list.sort(
        Comparator.comparing(
                (T f) -> f.idCardOrder() == null ? Integer.MAX_VALUE : f.idCardOrder())
            .thenComparing(f -> f.key() == null ? "" : f.key(), String.CASE_INSENSITIVE_ORDER));
    return list;
  }

  /** Keep relative order; drop anything past the CR80 line cap. */
  public static <T> List<T> capLines(List<T> lines) {
    if (lines == null || lines.isEmpty()) {
      return List.of();
    }
    if (lines.size() <= MAX_ID_CARD_LINES) {
      return List.copyOf(lines);
    }
    return List.copyOf(lines.subList(0, MAX_ID_CARD_LINES));
  }

  public static boolean isClassKey(String key) {
    return "classApplied".equals(key) || "classSection".equals(key) || "classGrade".equals(key);
  }

  /**
   * Collapse dual-named form keys onto one catalog key so preview/PDF never print the same value
   * twice (e.g. {@code dob} + {@code dateOfBirth} → Date of Birth twice).
   */
  public static String canonicalKey(String key) {
    if (key == null || key.isBlank()) {
      return key;
    }
    return switch (key.trim()) {
      case "dob", "birthDate" -> "dateOfBirth";
      case "mobileNo", "contactNo", "contactNumber", "phone", "studentMobile" -> "mobile";
      case "pen" -> "penNumber";
      case "name", "studentName" -> "fullName";
      // Student-master guardianName and parent_master remap share one ID-card line.
      case "guardianName" -> "guardianFullName";
      default -> key.trim();
    };
  }

  /** True when {@code key} is an alias of an already-emitted canonical line key. */
  public static boolean isAliasOf(String key, String canonical) {
    if (key == null || canonical == null) {
      return false;
    }
    return canonicalKey(key).equals(canonicalKey(canonical));
  }

  public static boolean isChromeOrSkippedLine(String key, String type) {
    String k = key == null ? "" : key;
    String t = type == null ? "" : type.toUpperCase(Locale.ROOT);
    return "fullName".equals(k)
        || "name".equals(k)
        || "studentName".equals(k)
        || "photo".equals(k)
        || "studentPhoto".equals(k)
        || "staffPhoto".equals(k)
        || "employeePhoto".equals(k)
        || "section".equals(k)
        || "sectionLetter".equals(k)
        || "IMAGE".equals(t)
        || "FILE".equals(t)
        || "ATTACHMENT".equals(t);
  }

  /** Minimal field view used by the sorter (keeps StudentDocumentService IdField private). */
  public interface OrderedField {
    String key();

    Integer idCardOrder();
  }
}
