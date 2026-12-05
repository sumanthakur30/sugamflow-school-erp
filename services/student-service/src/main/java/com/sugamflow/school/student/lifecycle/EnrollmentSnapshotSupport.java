package com.sugamflow.school.student.lifecycle;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Pure helpers for SPM-8 academic enrollment snapshots. Captures prior placement fields before
 * promote/rollover mutates the student record. No Spring / DB dependencies.
 */
public final class EnrollmentSnapshotSupport {

  private EnrollmentSnapshotSupport() {}

  /**
   * Build an immutable snapshot payload for the placement being left.
   *
   * @param classSectionRaw raw answers class field (e.g. {@code Grade 8-A})
   * @param fromSession session before mutation
   * @param toSession session after mutation (same as from for promote-only)
   * @param fromClass class before mutation
   * @param toClass class after mutation
   * @param studentStatus status at snapshot time
   * @param triggerEvent PROMOTE or ROLLOVER
   * @param classFieldKey configured class field key
   * @param reason operator reason
   */
  public static Map<String, Object> buildSnapshotFields(
      String classSectionRaw,
      String fromSession,
      String toSession,
      String fromClass,
      String toClass,
      String studentStatus,
      String triggerEvent,
      String classFieldKey,
      String reason) {
    String raw = blankToEmpty(classSectionRaw);
    String[] split = MigrationRunSupport.splitClassSection(raw.isEmpty() ? fromClass : raw);
    Map<String, Object> fields = new LinkedHashMap<>();
    fields.put("academicSessionId", blankToEmpty(fromSession));
    fields.put("classValue", split[0]);
    fields.put("sectionValue", split[1]);
    fields.put("classSection", raw.isEmpty() ? blankToEmpty(fromClass) : raw);
    fields.put("studentStatus", blankToEmpty(studentStatus));
    fields.put("triggerEvent", blankToEmpty(triggerEvent));
    fields.put("fromSession", blankToEmpty(fromSession));
    fields.put("toSession", blankToEmpty(toSession));
    fields.put("fromClass", blankToEmpty(fromClass));
    fields.put("toClass", blankToEmpty(toClass));
    fields.put("classFieldKey", blankToEmpty(classFieldKey));
    fields.put("reason", blankToEmpty(reason));
    return fields;
  }

  /**
   * Assert that current answers still reflect the post-mutation placement (used by unit tests /
   * callers that verify promote did not lose the new class).
   */
  public static boolean currentAnswersMatch(
      Map<String, Object> answers, String classFieldKey, String expectedClass) {
    if (answers == null || classFieldKey == null || classFieldKey.isBlank()) {
      return false;
    }
    Object raw = answers.get(classFieldKey);
    String actual = raw == null ? "" : String.valueOf(raw).trim();
    String expected = expectedClass == null ? "" : expectedClass.trim();
    return actual.equals(expected);
  }

  private static String blankToEmpty(String value) {
    if (value == null) {
      return "";
    }
    String t = value.trim();
    return "null".equalsIgnoreCase(t) ? "" : t;
  }
}
