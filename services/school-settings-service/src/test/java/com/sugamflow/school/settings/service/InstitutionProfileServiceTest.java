package com.sugamflow.school.settings.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Map;
import org.junit.jupiter.api.Test;

class InstitutionProfileServiceTest {

  @Test
  void normalizeAndPresetAlias() {
    assertEquals(
        InstitutionProfileService.COLLEGE_HIGHER_ED,
        InstitutionProfileService.normalizeMode("college"));
    assertEquals("college", InstitutionProfileService.presetAlias(InstitutionProfileService.COLLEGE_HIGHER_ED));
    assertEquals("small", InstitutionProfileService.presetAlias(InstitutionProfileService.SCHOOL_K12));
  }

  @Test
  void collegeTerminologySwitchesKeyLabels() {
    Map<String, String> labels =
        InstitutionProfileService.labelsFor(InstitutionProfileService.COLLEGE_HIGHER_ED);
    assertEquals("Program", labels.get("class"));
    assertEquals("Course", labels.get("subject"));
    assertEquals("PRN", labels.get("rollNo"));
    assertEquals("Faculty", labels.get("staff"));
    assertEquals("Results", labels.get("exams"));
  }
}
