package com.sugamflow.school.academic.service;

import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Mode-aware academic ladder. K-12 class steps remain the default.
 * College mode uses semester progression suggestions without touching class tables.
 *
 * <p>Numbered steps share a stable key ({@code class:N}) whether the school labels them
 * Grade, Class, or Standard. Display names for new / suggested rows follow the school's
 * chosen level noun so Grade N and Class N do not collide in UX.
 */
public final class AcademicLadder {

  public record Step(String key, String name, int sequence) {}

  private static final Pattern NUMBERED =
      Pattern.compile("^(?:grade|class|std|standard)\\s+(\\d{1,2})$");

  public static final List<Step> STEPS = k12Steps();

  public static final List<Step> COLLEGE_SEMESTER_STEPS = collegeSemesterSteps(8);

  private AcademicLadder() {}

  /** Steps for the active institution mode. Defaults to K-12. */
  public static List<Step> stepsFor(String institutionMode) {
    if (InstitutionMode.isCollege(institutionMode)) {
      return COLLEGE_SEMESTER_STEPS;
    }
    return STEPS;
  }

  private static List<Step> k12Steps() {
    return List.of(
        step("nursery", "Nursery", 10),
        step("lkg", "LKG", 20),
        step("ukg", "UKG", 30),
        numbered(1),
        numbered(2),
        numbered(3),
        numbered(4),
        numbered(5),
        numbered(6),
        numbered(7),
        numbered(8),
        numbered(9),
        numbered(10),
        numbered(11),
        numbered(12));
  }

  private static List<Step> collegeSemesterSteps(int max) {
    java.util.ArrayList<Step> list = new java.util.ArrayList<>();
    for (int i = 1; i <= max; i++) {
      list.add(step("sem:" + i, "Semester " + i, i * 10));
    }
    return List.copyOf(list);
  }

  /** Stable identity for a class name. Custom names stay distinct from the ladder. */
  public static String key(String raw) {
    if (raw == null) {
      return "";
    }
    String normalized =
        raw.trim().toLowerCase(Locale.ROOT).replaceAll("[._-]+", " ").replaceAll("\\s+", " ");
    if (normalized.isEmpty()) {
      return "";
    }
    if (normalized.equals("nursery") || normalized.equals("pre nursery")) {
      return "nursery";
    }
    if (normalized.equals("lkg") || normalized.equals("lower kindergarten")) {
      return "lkg";
    }
    if (normalized.equals("ukg") || normalized.equals("upper kindergarten")) {
      return "ukg";
    }
    Matcher numbered = NUMBERED.matcher(normalized);
    if (numbered.matches()) {
      return classKey(Integer.parseInt(numbered.group(1)));
    }
    if (normalized.matches("\\d{1,2}")) {
      return classKey(Integer.parseInt(normalized));
    }
    return "custom:" + normalized;
  }

  public static Step find(String key) {
    for (Step step : STEPS) {
      if (step.key().equals(key)) {
        return step;
      }
    }
    return null;
  }

  /**
   * Display name for a ladder step using the school's level noun for numbered rows.
   * Nursery / LKG / UKG keep their fixed names.
   */
  public static String displayName(Step step, String levelNoun) {
    if (step == null) {
      return "";
    }
    if (step.key().startsWith("class:")) {
      int number = Integer.parseInt(step.key().substring("class:".length()));
      return normalizeLevelNoun(levelNoun) + " " + number;
    }
    return step.name();
  }

  /** Grade / Class / Standard — defaults to Class when unset. */
  public static String normalizeLevelNoun(String raw) {
    if (raw == null || raw.isBlank()) {
      return "Class";
    }
    String normalized = raw.trim().toLowerCase(Locale.ROOT).replaceAll("[._-]+", " ").replaceAll("\\s+", " ");
    if (normalized.startsWith("grade")) {
      return "Grade";
    }
    if (normalized.startsWith("standard") || normalized.equals("std")) {
      return "Standard";
    }
    if (normalized.startsWith("class")) {
      return "Class";
    }
    return "Class";
  }

  /**
   * Infer the level noun from existing numbered class names so ensure / catalog
   * stay consistent with rows already saved (avoids Grade 7 + Class 8 drift).
   */
  public static String inferLevelNoun(Iterable<String> names) {
    int grade = 0;
    int clazz = 0;
    int standard = 0;
    if (names != null) {
      for (String name : names) {
        if (name == null || name.isBlank()) {
          continue;
        }
        String key = key(name);
        if (!key.startsWith("class:")) {
          continue;
        }
        String normalized =
            name.trim().toLowerCase(Locale.ROOT).replaceAll("[._-]+", " ").replaceAll("\\s+", " ");
        if (normalized.startsWith("grade")) {
          grade++;
        } else if (normalized.startsWith("standard") || normalized.startsWith("std ")) {
          standard++;
        } else if (normalized.startsWith("class")) {
          clazz++;
        }
      }
    }
    if (grade >= clazz && grade >= standard && grade > 0) {
      return "Grade";
    }
    if (standard >= clazz && standard > 0) {
      return "Standard";
    }
    if (clazz > 0) {
      return "Class";
    }
    return "Class";
  }

  /** Prefer ladder sequence when the name matches a known step. */
  public static int effectiveSequence(String name, int stored) {
    Step step = find(key(name));
    return step != null ? step.sequence() : stored;
  }

  private static Step numbered(int number) {
    return step("class:" + number, "Class " + number, 30 + (number * 10));
  }

  private static String classKey(int number) {
    if (number < 1 || number > 12) {
      return "custom:" + number;
    }
    return "class:" + number;
  }

  private static Step step(String key, String name, int sequence) {
    return new Step(key, name, sequence);
  }
}
