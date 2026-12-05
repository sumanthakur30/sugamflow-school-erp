package com.sugamflow.school.student.idcard;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.web.StudentException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class IdCardIssueGuardTest {

  private static final TenantScope SCOPE =
      new TenantScope("org-a", "main", "2025-26", "admin", "ADMIN");

  @Mock private ConfigEngineClient engines;

  private StudentRecordEntity student;

  @BeforeEach
  void setUp() {
    student = new StudentRecordEntity();
    student.setId(UUID.randomUUID());
    student.setOrganizationId("org-a");
    student.setBranchId("main");
    student.setAdmissionNo("ADM-1001");
    student.setStatus("ACTIVE");
    student.setAnswers(Map.of("fullName", "Priya Nair"));
  }

  @Test
  void blocksWhenRuleReturnsDisableIdCard() {
    when(engines.isFeatureEnabled(SCOPE, "FEATURE_FEE")).thenReturn(true);
    when(engines.getFeeClearance(SCOPE, "ADM-1001"))
        .thenReturn(Map.of("pendingDays", 120, "pendingAmount", 5000, "hasDues", true));
    when(engines.evaluateRules(eq(SCOPE), any()))
        .thenReturn(List.of(IdCardIssueGuard.ACTION_DISABLE_ID_CARD));

    StudentException ex =
        assertThrows(
            StudentException.class,
            () -> IdCardIssueGuard.requireAllowed(SCOPE, engines, student, Map.of()));

    assertEquals(IdCardIssueGuard.ACTION_DISABLE_ID_CARD, ex.getCode());
    assertTrue(ex.getMessage().toLowerCase().contains("cannot issue id card"));
    assertTrue(ex.getMessage().toLowerCase().contains("pending"));
  }

  @Test
  void allowsWhenRuleDoesNotMatch() {
    when(engines.isFeatureEnabled(SCOPE, "FEATURE_FEE")).thenReturn(true);
    when(engines.getFeeClearance(SCOPE, "ADM-1001"))
        .thenReturn(Map.of("pendingDays", 10, "pendingAmount", 0, "hasDues", false));
    when(engines.evaluateRules(eq(SCOPE), any())).thenReturn(List.of());

    IdCardIssueGuard.requireAllowed(SCOPE, engines, student, Map.of());

    Map<String, Object> result = IdCardIssueGuard.evaluate(SCOPE, engines, student, Map.of());
    assertTrue(Boolean.TRUE.equals(result.get("allowed")));
  }

  @Test
  void usesClearanceOverridesWithoutCallingFeeApi() {
    when(engines.evaluateRules(eq(SCOPE), any())).thenReturn(List.of());

    Map<String, Object> body =
        Map.of(
            "clearanceOverrides",
            Map.of("fees", Map.of("pendingDays", 5, "pendingAmount", 0, "hasDues", false)));

    Map<String, Object> result = IdCardIssueGuard.evaluate(SCOPE, engines, student, body);
    assertTrue(Boolean.TRUE.equals(result.get("allowed")));
    verify(engines, never()).getFeeClearance(any(), any());
    verify(engines, never()).isFeatureEnabled(any(), any());

    @SuppressWarnings("unchecked")
    ArgumentCaptor<Map<String, Object>> ctx = ArgumentCaptor.forClass(Map.class);
    verify(engines).evaluateRules(eq(SCOPE), ctx.capture());
    @SuppressWarnings("unchecked")
    Map<String, Object> fees = (Map<String, Object>) ctx.getValue().get("fees");
    assertEquals(5, fees.get("pendingDays"));
  }

  @Test
  void emptyFeesWhenFeeFeatureDisabled() {
    when(engines.isFeatureEnabled(SCOPE, "FEATURE_FEE")).thenReturn(false);
    when(engines.evaluateRules(eq(SCOPE), any())).thenReturn(List.of());

    Map<String, Object> result = IdCardIssueGuard.evaluate(SCOPE, engines, student, Map.of());
    assertTrue(Boolean.TRUE.equals(result.get("allowed")));
    verify(engines, never()).getFeeClearance(any(), any());
    @SuppressWarnings("unchecked")
    Map<String, Object> fees = (Map<String, Object>) result.get("fees");
    assertEquals(0, fees.get("pendingDays"));
    assertFalse(Boolean.TRUE.equals(fees.get("hasDues")));
  }
}
