package com.sugamflow.school.admission.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

class MeritScoreResolverTest {

  @Test
  void prefersMeritScoreOverride() {
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("percentage", "70");
    answers.put("meritScore", "92.5");
    MeritScoreResolver.ResolvedScore resolved = MeritScoreResolver.resolve(answers);
    assertEquals(new BigDecimal("92.5"), resolved.score());
    assertEquals("meritScore", resolved.sourceKey());
  }

  @Test
  void parsesPercentageWithSymbol() {
    MeritScoreResolver.ResolvedScore resolved =
        MeritScoreResolver.resolve(Map.of("previousPercentage", "87.5%"));
    assertEquals(new BigDecimal("87.5"), resolved.score());
    assertEquals("previousPercentage", resolved.sourceKey());
  }

  @Test
  void returnsNullWhenNoScore() {
    MeritScoreResolver.ResolvedScore resolved =
        MeritScoreResolver.resolve(Map.of("fullName", "Asha", "classApplied", "Nursery"));
    assertNull(resolved.score());
    assertNull(resolved.sourceKey());
  }

  @Test
  void classAndNameHelpers() {
    Map<String, Object> answers =
        Map.of(
            "fullName", "Asha Verma",
            "classApplied", "Grade 1",
            "mobile", "9999900001");
    assertEquals("Grade 1", MeritScoreResolver.classLabel(answers));
    assertEquals("Asha Verma", MeritScoreResolver.applicantName(answers));
    assertEquals("9999900001", MeritScoreResolver.mobile(answers));
  }
}
