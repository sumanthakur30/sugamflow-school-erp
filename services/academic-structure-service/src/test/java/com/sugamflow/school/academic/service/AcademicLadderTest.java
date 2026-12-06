package com.sugamflow.school.academic.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import org.junit.jupiter.api.Test;

class AcademicLadderTest {

  @Test
  void gradeAndClassShareNumberedKey() {
    assertEquals("class:7", AcademicLadder.key("Grade 7"));
    assertEquals("class:7", AcademicLadder.key("Class 7"));
    assertEquals("class:7", AcademicLadder.key("Std 7"));
    assertEquals("class:7", AcademicLadder.key("Standard 7"));
  }

  @Test
  void displayNameUsesLevelNounForNumberedSteps() {
    AcademicLadder.Step grade7 = AcademicLadder.find("class:7");
    assertEquals("Grade 7", AcademicLadder.displayName(grade7, "Grade"));
    assertEquals("Class 7", AcademicLadder.displayName(grade7, "Class"));
    assertEquals("Standard 7", AcademicLadder.displayName(grade7, "Standard"));
    assertEquals("Nursery", AcademicLadder.displayName(AcademicLadder.find("nursery"), "Grade"));
  }

  @Test
  void inferLevelNounPrefersExistingGradeRows() {
    assertEquals("Grade", AcademicLadder.inferLevelNoun(List.of("Grade 1", "Grade 7", "Nursery")));
    assertEquals("Class", AcademicLadder.inferLevelNoun(List.of("Class 1", "Class 2")));
    assertEquals("Standard", AcademicLadder.inferLevelNoun(List.of("Standard 5")));
    assertEquals("Class", AcademicLadder.inferLevelNoun(List.of("Nursery", "LKG")));
  }

  @Test
  void effectiveSequenceUsesLadderOrder() {
    assertEquals(100, AcademicLadder.effectiveSequence("Grade 7", 1));
    assertEquals(10, AcademicLadder.effectiveSequence("Nursery", 99));
    assertEquals(3, AcademicLadder.effectiveSequence("IB PYP 3", 3));
  }
}
