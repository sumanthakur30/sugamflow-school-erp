package com.sugamflow.school.academic.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Map;
import org.junit.jupiter.api.Test;

class InstitutionModeTerminologyTest {

  @Test
  void normalizesCollegeAliases() {
    assertEquals(InstitutionMode.COLLEGE_HIGHER_ED, InstitutionMode.normalize("college"));
    assertEquals(InstitutionMode.COLLEGE_HIGHER_ED, InstitutionMode.normalize("COLLEGE_HIGHER_ED"));
    assertEquals(InstitutionMode.SCHOOL_K12, InstitutionMode.normalize(null));
    assertTrue(InstitutionMode.isCollege("college"));
    assertFalse(InstitutionMode.isCollege("small"));
  }

  @Test
  void collegeLabelsDifferFromSchool() {
    Map<String, String> school = InstitutionTerminology.labelsFor(InstitutionMode.SCHOOL_K12);
    Map<String, String> college = InstitutionTerminology.labelsFor(InstitutionMode.COLLEGE_HIGHER_ED);
    assertEquals("Class", school.get("class"));
    assertEquals("Program", college.get("class"));
    assertEquals("Roll No.", school.get("rollNo"));
    assertEquals("PRN", college.get("rollNo"));
    assertEquals("Transfer Certificate", school.get("transferCertificate"));
    assertEquals("Migration Certificate", college.get("transferCertificate"));
  }

  @Test
  void ladderIsModeAware() {
    assertEquals(15, AcademicLadder.stepsFor(InstitutionMode.SCHOOL_K12).size());
    assertEquals(8, AcademicLadder.stepsFor(InstitutionMode.COLLEGE_HIGHER_ED).size());
    assertEquals("Semester 1", AcademicLadder.stepsFor("college").get(0).name());
    assertEquals("Nursery", AcademicLadder.stepsFor("school").get(0).name());
  }
}
