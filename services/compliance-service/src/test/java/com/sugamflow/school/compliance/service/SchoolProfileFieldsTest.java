package com.sugamflow.school.compliance.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sugamflow.school.compliance.persistence.entity.SchoolComplianceProfileEntity;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

class SchoolProfileFieldsTest {

  @Test
  void normalizesSchoolMonthsAndDropsInvalid() {
    assertEquals(
        List.of(4, 5, 6),
        ComplianceService.normalizeSchoolMonths(Arrays.asList(4, 5, 6, 4, 99, null)));
  }

  @Test
  void fallsBackToAprMarWhenEmpty() {
    assertEquals(
        SchoolComplianceProfileEntity.defaultSchoolMonths(),
        ComplianceService.normalizeSchoolMonths(List.of()));
    assertEquals(
        SchoolComplianceProfileEntity.defaultSchoolMonths(),
        ComplianceService.normalizeSchoolMonths(null));
  }

  @Test
  void clampsSessionStartMonth() {
    assertEquals(4, ComplianceService.clampMonth(0));
    assertEquals(4, ComplianceService.clampMonth(13));
    assertEquals(7, ComplianceService.clampMonth(7));
  }

  @Test
  void defaultMonthsStartInApril() {
    List<Integer> months = SchoolComplianceProfileEntity.defaultSchoolMonths();
    assertEquals(4, months.get(0));
    assertEquals(12, months.size());
    assertTrue(months.contains(3));
  }
}
