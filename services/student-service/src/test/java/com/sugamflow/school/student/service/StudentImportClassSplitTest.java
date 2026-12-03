package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

class StudentImportClassSplitTest {

  private static Map<String, Object> answers(String key, Object value) {
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put(key, value);
    return answers;
  }

  @Test
  void gradePrefixWithDashSplitsIntoGradeAndSection() {
    Map<String, Object> answers = answers("classApplied", "Grade 2-A");
    StudentRecordService.fillSplitClassFields(answers);
    assertEquals("2", answers.get("classGrade"));
    assertEquals("A", answers.get("sectionLetter"));
  }

  @Test
  void bareClassWithDashAndLowercaseSectionIsUppercased() {
    Map<String, Object> answers = answers("classApplied", "2-b");
    StudentRecordService.fillSplitClassFields(answers);
    assertEquals("2", answers.get("classGrade"));
    assertEquals("B", answers.get("sectionLetter"));
  }

  @Test
  void spaceSeparatorAndRomanNumeralAreAccepted() {
    Map<String, Object> answers = answers("classSection", "VIII C");
    StudentRecordService.fillSplitClassFields(answers);
    assertEquals("VIII", answers.get("classGrade"));
    assertEquals("C", answers.get("sectionLetter"));
  }

  @Test
  void classWithoutSectionFillsOnlyGrade() {
    Map<String, Object> answers = answers("classApplied", "Grade 5");
    StudentRecordService.fillSplitClassFields(answers);
    assertEquals("5", answers.get("classGrade"));
    assertFalse(answers.containsKey("sectionLetter"));
  }

  @Test
  void existingGradeAndSectionAreNeverOverwritten() {
    Map<String, Object> answers = answers("classApplied", "Grade 2-A");
    answers.put("classGrade", "7");
    answers.put("sectionLetter", "D");
    StudentRecordService.fillSplitClassFields(answers);
    assertEquals("7", answers.get("classGrade"));
    assertEquals("D", answers.get("sectionLetter"));
  }

  @Test
  void unparseableOrMissingClassLeavesAnswersUntouched() {
    Map<String, Object> unparseable = answers("classApplied", "Nursery / Wing #3");
    StudentRecordService.fillSplitClassFields(unparseable);
    assertFalse(unparseable.containsKey("classGrade"));
    assertFalse(unparseable.containsKey("sectionLetter"));

    Map<String, Object> missing = new LinkedHashMap<>();
    StudentRecordService.fillSplitClassFields(missing);
    assertFalse(missing.containsKey("classGrade"));
    assertFalse(missing.containsKey("sectionLetter"));
  }
}
