package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.sugamflow.school.student.persistence.entity.SequenceRuleEntity;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class SequenceNumberFormatTest {

  @Test
  void previewUsesPrefixYearBranchAndZeroPad() {
    SequenceRuleEntity rule = admissionLikeRule();
    rule.setPrefix("HCP");
    rule.setSeparator("/");
    rule.setYearDigits(2);
    rule.setIncludeBranch(false);
    rule.setZeroPadWidth(4);

    assertEquals("HCP/26/", SequenceNumberFormat.stem(rule, "MAIN", LocalDate.of(2026, 11, 3)));
    assertEquals(
        "HCP/26/0042",
        SequenceNumberFormat.preview(rule, "MAIN", 42, LocalDate.of(2026, 11, 3)));
  }

  @Test
  void defaultAdmissionRuleMatchesLegacyAdmPattern() {
    SequenceRuleEntity rule = SequenceNumberFormat.defaultRule(SequenceKey.ADMISSION);
    assertEquals(
        "ADM-2026-MAIN-0012",
        SequenceNumberFormat.format(rule, "main", 12, LocalDate.of(2026, 1, 1)));
  }

  @Test
  void sequenceGrowsPastPadWidth() {
    SequenceRuleEntity rule = SequenceNumberFormat.defaultRule(SequenceKey.ROLL);
    rule.setPrefix("ROLL");
    rule.setZeroPadWidth(4);
    assertEquals(
        "ROLL-2026-MAIN-10000",
        SequenceNumberFormat.format(rule, "MAIN", 10000, LocalDate.of(2026, 1, 1)));
  }

  @Test
  void builtInKeysHaveDistinctDefaultPrefixes() {
    assertEquals("ENQ", SequenceNumberFormat.defaultRule(SequenceKey.ENQUIRY).getPrefix());
    assertEquals("REG", SequenceNumberFormat.defaultRule(SequenceKey.REGISTRATION).getPrefix());
    assertEquals("ADM", SequenceNumberFormat.defaultRule(SequenceKey.ADMISSION).getPrefix());
    assertEquals("SR", SequenceNumberFormat.defaultRule(SequenceKey.SR).getPrefix());
    assertEquals("ROLL", SequenceNumberFormat.defaultRule(SequenceKey.ROLL).getPrefix());
    assertEquals("RCP", SequenceNumberFormat.defaultRule(SequenceKey.RECEIPT).getPrefix());
  }

  private static SequenceRuleEntity admissionLikeRule() {
    SequenceRuleEntity rule = new SequenceRuleEntity();
    rule.setPrefix("ADM");
    rule.setSeparator("-");
    rule.setYearDigits(4);
    rule.setIncludeBranch(true);
    rule.setZeroPadWidth(4);
    return rule;
  }
}