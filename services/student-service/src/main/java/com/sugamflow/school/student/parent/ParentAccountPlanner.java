package com.sugamflow.school.student.parent;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeSet;

/**
 * Groups students into households and proposes one parent login per household. Pure logic so the
 * grouping rules can be tested without a database.
 */
public final class ParentAccountPlanner {

  public static final String USERNAME_PREFIX = "parent-";

  private ParentAccountPlanner() {}

  public record StudentInfo(
      String admissionNo,
      String studentName,
      String householdId,
      List<String> contacts,
      String guardianName) {}

  public record Plan(
      String username,
      String displayName,
      String subjectRef,
      String basis,
      List<String> admissionNos) {}

  public static List<Plan> plan(List<StudentInfo> students) {
    Map<String, Draft> byKey = new LinkedHashMap<>();
    for (StudentInfo student : students) {
      if (student == null || isBlank(student.admissionNo())) {
        continue;
      }
      String mobile = firstMobile(student.contacts());
      String basis;
      String key;
      if (!isBlank(student.householdId())) {
        basis = "HOUSEHOLD";
        key = "H:" + student.householdId().trim();
      } else if (mobile != null) {
        basis = "MOBILE";
        key = "M:" + mobile;
      } else {
        basis = "STUDENT";
        key = "S:" + student.admissionNo().trim().toLowerCase(Locale.ROOT);
      }
      Draft draft = byKey.computeIfAbsent(key, k -> new Draft(basis));
      draft.add(student, mobile);
    }

    Map<String, Draft> byUsername = new LinkedHashMap<>();
    for (Draft draft : byKey.values()) {
      String username = draft.username();
      Draft existing = byUsername.get(username);
      if (existing == null) {
        byUsername.put(username, draft);
      } else {
        existing.merge(draft);
      }
    }

    List<Plan> plans = new ArrayList<>();
    for (Map.Entry<String, Draft> entry : byUsername.entrySet()) {
      Draft draft = entry.getValue();
      List<String> admissionNos = new ArrayList<>(draft.admissionNos);
      plans.add(
          new Plan(
              entry.getKey(),
              draft.displayName(),
              String.join(",", admissionNos),
              draft.basis,
              admissionNos));
    }
    return plans;
  }

  /** Last ten digits of an Indian mobile number, or null when the value is not a usable number. */
  public static String normalizeMobile(String raw) {
    if (raw == null) {
      return null;
    }
    String digits = raw.replaceAll("\\D", "");
    if (digits.length() < 10) {
      return null;
    }
    return digits.substring(digits.length() - 10);
  }

  public static String usernameFor(String mobile, String admissionNo) {
    if (mobile != null) {
      return USERNAME_PREFIX + mobile;
    }
    String slug =
        admissionNo == null
            ? "unknown"
            : admissionNo.trim().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-");
    return USERNAME_PREFIX + slug.replaceAll("^-+|-+$", "");
  }

  private static String firstMobile(List<String> contacts) {
    if (contacts == null) {
      return null;
    }
    for (String contact : contacts) {
      String mobile = normalizeMobile(contact);
      if (mobile != null) {
        return mobile;
      }
    }
    return null;
  }

  private static boolean isBlank(String value) {
    return value == null || value.isBlank();
  }

  private static final class Draft {
    private final String basis;
    private final TreeSet<String> admissionNos = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
    private String mobile;
    private String firstAdmissionNo;
    private String guardianName;
    private String firstStudentName;

    Draft(String basis) {
      this.basis = basis;
    }

    void add(StudentInfo student, String studentMobile) {
      admissionNos.add(student.admissionNo().trim());
      if (firstAdmissionNo == null) {
        firstAdmissionNo = student.admissionNo().trim();
        firstStudentName = student.studentName();
      }
      if (mobile == null) {
        mobile = studentMobile;
      }
      if (isBlank(guardianName) && !isBlank(student.guardianName())) {
        guardianName = student.guardianName().trim();
      }
    }

    void merge(Draft other) {
      admissionNos.addAll(other.admissionNos);
      if (mobile == null) {
        mobile = other.mobile;
      }
      if (isBlank(guardianName)) {
        guardianName = other.guardianName;
      }
    }

    String username() {
      return usernameFor(mobile, firstAdmissionNo);
    }

    String displayName() {
      if (!isBlank(guardianName)) {
        return guardianName;
      }
      return "Parent of " + (isBlank(firstStudentName) ? firstAdmissionNo : firstStudentName.trim());
    }
  }
}
