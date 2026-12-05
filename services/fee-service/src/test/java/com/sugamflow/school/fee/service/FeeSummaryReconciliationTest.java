package com.sugamflow.school.fee.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.fee.persistence.repo.ExpenseRecordRepository;
import com.sugamflow.school.fee.persistence.repo.FeeCollectionRepository;
import com.sugamflow.school.fee.persistence.repo.FinanceTransactionRepository;
import com.sugamflow.school.fee.persistence.repo.IncomeRecordRepository;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * /admin/dashboard reads income-expense KPIs; /admin/finance reads the summary. They must agree for
 * the same academicSessionId (FF-1). All-sessions (blank session) stays an explicit filter only.
 */
class FeeSummaryReconciliationTest {

  private FeeCollectionRepository feeRepo;
  private IncomeExpenseReportService service;

  @BeforeEach
  void setUp() {
    feeRepo = mock(FeeCollectionRepository.class);
    service =
        new IncomeExpenseReportService(
            feeRepo,
            mock(ExpenseRecordRepository.class),
            mock(ExpenseService.class),
            mock(IncomeRecordRepository.class),
            mock(IncomeService.class),
            mock(FinanceTransactionRepository.class));
    TenantContext.set(new TenantScope("SCH-A", "main", "2025-26", "owner", "SHOP OWNER"));

    // All sessions ≈ older inflated sample; current session matches demo-school dues (7×5,000).
    when(feeRepo.sumPendingAmount(any(), anyBoolean(), any(), anyBoolean(), any()))
        .thenAnswer(
            inv -> {
              boolean sessionBlank = inv.getArgument(3);
              return sessionBlank ? 184_340.0 : 35_000.0;
            });
    when(feeRepo.sumOverdueAmount(any(), anyBoolean(), any(), anyBoolean(), any()))
        .thenReturn(20_000.0);
    when(feeRepo.sumApprovedAmount(
            any(), any(), any(), anyBoolean(), any(), anyBoolean(), any(), anyBoolean(), any(),
            anyBoolean(), any(), anyBoolean(), any()))
        .thenReturn(86_500.0);
    when(feeRepo.sumByPaymentMode(any(), any(), any(), anyBoolean(), any(), anyBoolean(), any()))
        .thenReturn(
            List.of(new Object[] {"CASH", 16_500.0}, new Object[] {"UPI", 70_000.0}));
    when(feeRepo.topPending(any(), anyBoolean(), any(), anyBoolean(), any(), anyInt()))
        .thenReturn(List.of());
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  @SuppressWarnings("unchecked")
  void dashboardKpisAndFinanceSummaryShowTheSameFeeFiguresWhenBothOmitSession() {
    Map<String, Object> dashboard =
        (Map<String, Object>)
            service.report(Map.of("preset", "THIS_MONTH", "branchIds", "main")).get("kpis");
    Map<String, Object> finance = service.feeSummary(Map.of("branchIds", "main"));

    assertEquals(184_340.0, finance.get("pendingFees"));
    assertEquals(dashboard.get("pendingFees"), finance.get("pendingFees"));
    assertEquals(dashboard.get("overdueFees"), finance.get("overdueFees"));
    assertEquals(dashboard.get("collectedToday"), finance.get("collectedToday"));
    assertEquals(dashboard.get("collectedThisMonth"), finance.get("collectedThisMonth"));
    assertEquals(dashboard.get("collectedThisYear"), finance.get("totalCollected"));

    double cash = (double) finance.get("cashAmount");
    double online = (double) finance.get("onlineAmount");
    double other = (double) finance.get("otherAmount");
    assertEquals((double) finance.get("totalCollected"), cash + online + other);
  }

  @Test
  @SuppressWarnings("unchecked")
  void currentSessionPendingMatchesIncomeExpenseAndUsesSessionFilter() {
    Map<String, String> scoped =
        Map.of("branchIds", "main", "academicSessionId", "2025-26", "preset", "THIS_MONTH");
    Map<String, Object> dashboard =
        (Map<String, Object>) service.report(scoped).get("kpis");
    Map<String, Object> finance = service.feeSummary(scoped);

    assertEquals(35_000.0, finance.get("pendingFees"));
    assertEquals(dashboard.get("pendingFees"), finance.get("pendingFees"));
    assertEquals("2025-26", finance.get("academicSessionId"));
    // 86_500 / (86_500 + 35_000) ≈ 71% — Overview progress for current session.
    assertEquals(71, finance.get("progress"));

    verify(feeRepo, atLeastOnce())
        .sumPendingAmount(any(), anyBoolean(), any(), eq(false), eq("2025-26"));
  }
}
