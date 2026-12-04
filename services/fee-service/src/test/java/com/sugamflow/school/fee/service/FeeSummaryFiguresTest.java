package com.sugamflow.school.fee.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class FeeSummaryFiguresTest {

  private static Map<String, Object> pending(String id, double due) {
    return Map.of("id", id, "studentName", "S-" + id, "dueAmount", due);
  }

  private static FeeSummaryFigures.Inputs inputs(
      double total, List<FeeSummaryFigures.ModeAmount> modes, List<Map<String, Object>> rows) {
    return new FeeSummaryFigures.Inputs(total, 0, 0, 0, 184_340, 12_000, rows.size(), modes, rows);
  }

  @Test
  void cashOnlineAndOtherAddUpToCollected() {
    Map<String, Object> out =
        FeeSummaryFigures.build(
            inputs(
                86_500,
                List.of(
                    new FeeSummaryFigures.ModeAmount("Cash", 16_500),
                    new FeeSummaryFigures.ModeAmount("UPI", 40_000),
                    new FeeSummaryFigures.ModeAmount("Net Banking", 20_000),
                    new FeeSummaryFigures.ModeAmount("Cheque", 10_000)),
                List.of()));

    double cash = (double) out.get("cashAmount");
    double online = (double) out.get("onlineAmount");
    double other = (double) out.get("otherAmount");
    assertEquals(16_500, cash);
    assertEquals(60_000, online);
    assertEquals(10_000, other);
    assertEquals(86_500, cash + online + other);
    assertEquals(86_500.0, out.get("totalCollected"));
  }

  @Test
  void unlabelledModesFallIntoOtherSoTotalsStillReconcile() {
    Map<String, Object> out =
        FeeSummaryFigures.build(
            inputs(
                50_000,
                List.of(
                    new FeeSummaryFigures.ModeAmount(null, 5_000),
                    new FeeSummaryFigures.ModeAmount("CASH", 45_000)),
                List.of()));

    assertEquals(45_000.0, out.get("cashAmount"));
    assertEquals(0.0, out.get("onlineAmount"));
    assertEquals(5_000.0, out.get("otherAmount"));
  }

  @Test
  void pendingBalancesSkipZeroRowsAndKeepLargestFive() {
    List<Map<String, Object>> rows = new ArrayList<>();
    rows.add(pending("zero", 0));
    rows.add(pending("neg", -50));
    for (int i = 1; i <= 7; i++) {
      rows.add(pending("r" + i, i * 1_000));
    }

    @SuppressWarnings("unchecked")
    List<Map<String, Object>> top =
        (List<Map<String, Object>>) FeeSummaryFigures.build(inputs(0, List.of(), rows)).get("topPending");

    assertEquals(FeeSummaryFigures.TOP_PENDING_LIMIT, top.size());
    assertEquals("r7", top.get(0).get("id"));
    assertTrue(top.stream().allMatch(r -> ((Number) r.get("dueAmount")).doubleValue() > 0));
  }

  @Test
  void monthDeltaIsNullWithoutAComparableLastMonth() {
    assertNull(FeeSummaryFigures.monthDelta(0, 0));
    assertNull(FeeSummaryFigures.monthDelta(5_000, 0));
    assertEquals(-100, FeeSummaryFigures.monthDelta(0, 10_000));
    assertEquals(50, FeeSummaryFigures.monthDelta(15_000, 10_000));
  }

  @Test
  void progressUsesCollectedAgainstCollectedPlusPending() {
    Map<String, Object> out = FeeSummaryFigures.build(inputs(15_660, List.of(), List.of()));
    assertEquals(8, out.get("progress"));
    assertEquals(184_340.0, out.get("pendingFees"));
  }

  @Test
  void previousMonthToDateCoversSameDays() {
    IncomeExpenseReportService.ReportWindow dec4 =
        IncomeExpenseReportService.previousMonthToDate(LocalDate.of(2026, 12, 4));
    assertEquals(LocalDate.of(2026, 11, 1), dec4.fromInclusive().toLocalDate());
    assertEquals(LocalDate.of(2026, 11, 5), dec4.toExclusive().toLocalDate());

    IncomeExpenseReportService.ReportWindow mar31 =
        IncomeExpenseReportService.previousMonthToDate(LocalDate.of(2026, 3, 31));
    assertEquals(LocalDate.of(2026, 2, 1), mar31.fromInclusive().toLocalDate());
    assertEquals(LocalDate.of(2026, 3, 1), mar31.toExclusive().toLocalDate());
  }
}
