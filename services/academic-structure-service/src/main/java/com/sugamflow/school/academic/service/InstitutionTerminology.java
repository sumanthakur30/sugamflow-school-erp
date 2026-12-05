package com.sugamflow.school.academic.service;

import java.util.LinkedHashMap;
import java.util.Map;

/** Mode-aware UI/API label dictionary. Defaults remain K-12. */
public final class InstitutionTerminology {

  private InstitutionTerminology() {}

  public static Map<String, String> labelsFor(String institutionMode) {
    if (InstitutionMode.isCollege(institutionMode)) {
      return collegeLabels();
    }
    return schoolLabels();
  }

  public static Map<String, String> schoolLabels() {
    Map<String, String> m = new LinkedHashMap<>();
    m.put("class", "Class");
    m.put("section", "Section");
    m.put("subject", "Subject");
    m.put("rollNo", "Roll No.");
    m.put("classTeacher", "Class Teacher");
    m.put("parent", "Parent/Guardian");
    m.put("term", "Term");
    m.put("reportCard", "Report Card");
    m.put("transferCertificate", "Transfer Certificate");
    m.put("academicStructure", "Academic Structure");
    return m;
  }

  public static Map<String, String> collegeLabels() {
    Map<String, String> m = new LinkedHashMap<>();
    m.put("class", "Program");
    m.put("section", "Semester");
    m.put("subject", "Course");
    m.put("rollNo", "PRN");
    m.put("classTeacher", "Faculty Mentor");
    m.put("parent", "Guardian/Self");
    m.put("term", "Semester");
    m.put("reportCard", "Grade Sheet / Transcript");
    m.put("transferCertificate", "Migration Certificate");
    m.put("academicStructure", "Departments & Programs");
    m.put("department", "Department");
    m.put("program", "Program");
    m.put("cohort", "Batch / Cohort");
    m.put("course", "Course");
    m.put("credits", "Credits");
    m.put("sgpa", "SGPA");
    m.put("cgpa", "CGPA");
    m.put("backlog", "Backlog / ATKT");
    return m;
  }
}
