package com.sugamflow.school.exam.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class CbcsGpaRulesTest {

  @Test
  void computesTenPointSgpaAndCgpa() {
    Map<String, Object> sgpa =
        CbcsGpaRules.computeSgpa(
            List.of(
                Map.of("courseCode", "CS101", "credits", 4, "percentage", 92),
                Map.of("courseCode", "MA101", "credits", 3, "percentage", 78)),
            CbcsGpaRules.SCALE_TEN);
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> courses = (List<Map<String, Object>>) sgpa.get("courses");
    assertEquals(new BigDecimal("10.00"), courses.get(0).get("gradePoint"));
    assertEquals("O", courses.get(0).get("letterGrade"));
    assertEquals(0, new BigDecimal("7").compareTo((BigDecimal) sgpa.get("earnedCredits")));
    assertTrue(((BigDecimal) sgpa.get("sgpa")).compareTo(new BigDecimal("8")) > 0);

    Map<String, Object> cgpa =
        CbcsGpaRules.computeCgpa(new BigDecimal("20"), new BigDecimal("160"), sgpa);
    assertEquals(0, new BigDecimal("27").compareTo((BigDecimal) cgpa.get("cumulativeCredits")));
    assertTrue(cgpa.get("cgpa") != null);
  }

  @Test
  void attendanceEligibilityUsesSeventyFivePercent() {
    assertTrue(CbcsGpaRules.examEligible(new BigDecimal("75")));
    assertTrue(CbcsGpaRules.examEligible(new BigDecimal("90")));
    assertFalse(CbcsGpaRules.examEligible(new BigDecimal("74.9")));
    assertFalse(CbcsGpaRules.examEligible(null));
  }

  @Test
  void combinedInternalEndSemWeightage() {
    BigDecimal pct =
        CbcsGpaRules.combinedPercentage(
            new BigDecimal("80"), new BigDecimal("70"), new BigDecimal("40"), new BigDecimal("60"));
    assertEquals(new BigDecimal("74.00"), pct);
  }

  @Test
  void failedCourseHasZeroGradePoint() {
    assertEquals(new BigDecimal("0.00"), CbcsGpaRules.gradePointFromPercentage(new BigDecimal("20"), "TEN_POINT"));
    assertEquals("F", CbcsGpaRules.letterGrade(new BigDecimal("20")));
    assertFalse(CbcsGpaRules.isPass(BigDecimal.ZERO));
  }
}
