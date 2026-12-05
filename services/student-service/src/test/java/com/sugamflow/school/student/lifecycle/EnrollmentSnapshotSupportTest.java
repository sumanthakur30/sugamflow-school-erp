package com.sugamflow.school.student.lifecycle;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

class EnrollmentSnapshotSupportTest {

  @Test
  void buildSnapshotFieldsCapturesPriorPlacementAndTransition() {
    Map<String, Object> fields =
        EnrollmentSnapshotSupport.buildSnapshotFields(
            "Grade 8-A",
            "2024-25",
            "2025-26",
            "Grade 8-A",
            "Grade 9-A",
            "ACTIVE",
            LifecycleCatalog.EVENT_ROLLOVER,
            "classApplied",
            "Session rollover");

    assertEquals("2024-25", fields.get("academicSessionId"));
    assertEquals("Grade 8", fields.get("classValue"));
    assertEquals("A", fields.get("sectionValue"));
    assertEquals("Grade 8-A", fields.get("classSection"));
    assertEquals("ACTIVE", fields.get("studentStatus"));
    assertEquals(LifecycleCatalog.EVENT_ROLLOVER, fields.get("triggerEvent"));
    assertEquals("2024-25", fields.get("fromSession"));
    assertEquals("2025-26", fields.get("toSession"));
    assertEquals("Grade 8-A", fields.get("fromClass"));
    assertEquals("Grade 9-A", fields.get("toClass"));
    assertEquals("classApplied", fields.get("classFieldKey"));
    assertEquals("Session rollover", fields.get("reason"));
  }

  @Test
  void buildSnapshotFieldsPromoteKeepsSameSession() {
    Map<String, Object> fields =
        EnrollmentSnapshotSupport.buildSnapshotFields(
            "1st-B",
            "2025-26",
            "2025-26",
            "1st-B",
            "2nd-B",
            "ACTIVE",
            LifecycleCatalog.EVENT_PROMOTE,
            "classApplied",
            "Annual promotion");

    assertEquals("2025-26", fields.get("fromSession"));
    assertEquals("2025-26", fields.get("toSession"));
    assertEquals("1st", fields.get("classValue"));
    assertEquals("B", fields.get("sectionValue"));
    assertEquals(LifecycleCatalog.EVENT_PROMOTE, fields.get("triggerEvent"));
  }

  @Test
  void currentAnswersMatchReflectsPostPromoteClass() {
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("classApplied", "2nd-A");
    assertTrue(
        EnrollmentSnapshotSupport.currentAnswersMatch(answers, "classApplied", "2nd-A"));
    assertFalse(
        EnrollmentSnapshotSupport.currentAnswersMatch(answers, "classApplied", "1st-A"));
  }

  @Test
  void snapshotIsIndependentOfMutatedAnswers() {
    // Simulate: snapshot taken from prior class, then answers mutated to target.
    String priorClass = "Nursery";
    Map<String, Object> snapshot =
        EnrollmentSnapshotSupport.buildSnapshotFields(
            priorClass,
            "2025-26",
            "2025-26",
            priorClass,
            "Lkg",
            "ACTIVE",
            LifecycleCatalog.EVENT_PROMOTE,
            "classApplied",
            "Annual");
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("classApplied", "Lkg");

    assertEquals("Nursery", snapshot.get("fromClass"));
    assertEquals("Lkg", snapshot.get("toClass"));
    assertTrue(EnrollmentSnapshotSupport.currentAnswersMatch(answers, "classApplied", "Lkg"));
    assertFalse(
        EnrollmentSnapshotSupport.currentAnswersMatch(
            answers, "classApplied", String.valueOf(snapshot.get("fromClass"))));
  }
}
