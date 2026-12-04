package com.sugamflow.school.fee.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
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

/** /admin/dashboard reads income-expense KPIs; /admin/finance reads the summary. They must agree. */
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
    TenantContext.set(new TenantScope("SCH-A", "main", "2026-27", "owner", "SHOP OWNER"));

    when(feeRepo.sumPendingAmount(any(), anyBoolean(), any(), anyBoolean(), any()))
        .thenReturn(184_340.0);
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
  void dashboardKpisAndFinanceSummaryShowTheSameFeeFigures() {
    Map<String, Object> dashboard =
        (Map<String, Object>)
            service.report(Map.of("preset", "THIS_MONTH", "branchIds", "main")).get("kpis");
    Map<String, Object> finance = service.feeSummary(Map.of("branchIds", "main"));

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
}
