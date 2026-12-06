package com.sugamflow.school.settings.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class TerminologyRegistryTest {

  @Test
  void curatedKeysStayBounded() {
    assertTrue(TerminologyRegistry.KEYS.size() >= 12);
    assertTrue(TerminologyRegistry.KEYS.size() <= 15);
    assertTrue(TerminologyRegistry.isKnownKey("class"));
    assertFalse(TerminologyRegistry.isKnownKey("randomChromeLabel"));
  }

  @Test
  void effectiveMergesOverridesOverModeDefaults() {
    Map<String, String> effective =
        TerminologyRegistry.effective(
            InstitutionProfileService.SCHOOL_K12, Map.of("class", "Grade", "section", "Division"));
    assertEquals("Grade", effective.get("class"));
    assertEquals("Division", effective.get("section"));
    assertEquals("Subject", effective.get("subject"));
    assertEquals("Student", effective.get("student"));
  }

  @Test
  void collegeDefaultsStillWinWithoutOverrides() {
    Map<String, String> labels =
        TerminologyRegistry.effective(InstitutionProfileService.COLLEGE_HIGHER_ED, Map.of());
    assertEquals("Program", labels.get("class"));
    assertEquals("Course", labels.get("subject"));
  }

  @Test
  void validateRejectsUnknownKeysAndHtml() {
    assertThrows(
        ResponseStatusException.class,
        () -> TerminologyRegistry.validateOverrides(Map.of("notAKey", "Nope")));
    assertThrows(
        ResponseStatusException.class,
        () -> TerminologyRegistry.validateOverrides(Map.of("class", "<b>Grade</b>")));
  }

  @Test
  void validateDropsBlankAndCapsLength() {
    Map<String, String> cleaned =
        TerminologyRegistry.validateOverrides(Map.of("class", "Grade", "section", "  "));
    assertEquals(Map.of("class", "Grade"), cleaned);
    String tooLong = "x".repeat(TerminologyRegistry.MAX_LABEL_LENGTH + 1);
    assertThrows(
        ResponseStatusException.class,
        () -> TerminologyRegistry.validateOverrides(Map.of("class", tooLong)));
  }

  @Test
  void payloadRoundTrip() {
    Map<String, Object> payload = new LinkedHashMap<>();
    TerminologyRegistry.writeOverrides(payload, Map.of("class", "Grade"));
    assertEquals(Map.of("class", "Grade"), TerminologyRegistry.readOverrides(payload));
    TerminologyRegistry.writeOverrides(payload, Map.of());
    assertTrue(TerminologyRegistry.readOverrides(payload).isEmpty());
    assertFalse(payload.containsKey(TerminologyRegistry.PAYLOAD_KEY));
  }

  @Test
  void pluralsMergeOverDerivedDefaults() {
    Map<String, String> labels = Map.of("class", "Grade", "section", "Division");
    Map<String, String> plurals =
        TerminologyRegistry.effectivePlurals(labels, Map.of("class", "Forms"));
    assertEquals("Forms", plurals.get("class"));
    assertEquals("Divisions", plurals.get("section"));
    assertEquals("Classes", TerminologyRegistry.defaultPlural("Class"));
    assertEquals("Exams", TerminologyRegistry.defaultPlural("Exams"));
  }
}
