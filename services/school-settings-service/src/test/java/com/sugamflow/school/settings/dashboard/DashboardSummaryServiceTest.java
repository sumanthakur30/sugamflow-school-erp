package com.sugamflow.school.settings.dashboard;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.service.SettingsConfigService;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class DashboardSummaryServiceTest {

  private DashboardSummaryClient client;
  private SettingsConfigService config;
  private DashboardSummaryService service;

  @BeforeEach
  void setUp() {
    client = mock(DashboardSummaryClient.class);
    config = mock(SettingsConfigService.class);
    service = new DashboardSummaryService(client, config);
    when(config.getRoleDashboard(any(), any()))
        .thenAnswer(inv -> RoleDashboardDefaults.forRole(inv.getArgument(1)));
    when(client.students(any())).thenReturn(Map.of("active", 120, "inactive", 4, "total", 124));
    when(client.staff(any())).thenReturn(Map.of("active", 18, "inactive", 1, "total", 19));
    when(client.fees(any()))
        .thenReturn(
            Map.of(
                "collectedToday", 2500,
                "collectedThisMonth", 86000,
                "totalCollected", 250000,
                "pendingFees", 12000,
                "overdueFees", 3000,
                "pendingCount", 7,
                "cashAmount", 1000,
                "onlineAmount", 1500));
    when(client.admissions(any())).thenReturn(Map.of("total", 9, "inProgress", 5, "totalElements", 5));
    when(client.leads(any())).thenReturn(Map.of("total", 11, "counts", Map.of("NEW", 3)));
    when(client.attendance(any()))
        .thenReturn(Map.of("markedSections", 6, "totalSections", 8, "presentPercent", 94, "recordCount", 210));
    when(client.feeExceptions(any())).thenReturn(List.of());
    when(client.attendanceExceptions(any())).thenReturn(List.of());
    when(client.expiringDocuments(any())).thenReturn(List.of());
  }

  @Test
  void cachesByOrgBranchSessionRoleAndUser() {
    TenantScope principal =
        new TenantScope("demo-school", "main", "2025-26", "u1", "PRINCIPAL", Set.of());
    Map<String, Object> first = service.summary(principal, "PRINCIPAL", false);
    Map<String, Object> second = service.summary(principal, "PRINCIPAL", false);

    assertFalse(Boolean.TRUE.equals(first.get("cached")));
    assertTrue(Boolean.TRUE.equals(second.get("cached")));
    verify(client, times(1)).students(any());
    assertEquals(120, ((Map<?, ?>) first.get("kpis")).get("activeStudents"));
    assertEquals(
        DashboardSummaryService.cacheKey(principal, "PRINCIPAL"), second.get("cacheKey"));
  }

  @Test
  void isolatesCacheAcrossTenantOrRole() {
    TenantScope a = new TenantScope("demo-school", "main", "2025-26", "u1", "PRINCIPAL", Set.of());
    TenantScope b = new TenantScope("other-school", "main", "2025-26", "u1", "PRINCIPAL", Set.of());
    TenantScope c = new TenantScope("demo-school", "main", "2025-26", "u1", "ACCOUNTANT", Set.of());

    service.summary(a, "PRINCIPAL", false);
    service.summary(b, "PRINCIPAL", false);
    service.summary(c, "ACCOUNTANT", false);

    assertNotEquals(
        DashboardSummaryService.cacheKey(a, "PRINCIPAL"),
        DashboardSummaryService.cacheKey(b, "PRINCIPAL"));
    assertNotEquals(
        DashboardSummaryService.cacheKey(a, "PRINCIPAL"),
        DashboardSummaryService.cacheKey(c, "ACCOUNTANT"));
    verify(client, times(2)).students(any());
    verify(client, times(1)).fees(eq(c));
  }

  @Test
  void feeSummaryReconcilesIntoFinanceKpis() {
    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "acct", "ACCOUNTANT", Set.of());
    Map<String, Object> body = service.summary(scope, "ACCOUNTANT", true);
    @SuppressWarnings("unchecked")
    Map<String, Object> finance = (Map<String, Object>) body.get("finance");
    @SuppressWarnings("unchecked")
    Map<String, Object> kpis = (Map<String, Object>) finance.get("kpis");
    assertEquals(86000, kpis.get("feeIncome"));
    assertEquals(12000, kpis.get("pendingFees"));
    assertEquals(2500, ((Map<?, ?>) body.get("kpis")).get("collectedToday"));
  }

  @Test
  void teacherDoesNotCallFeeSummary() {
    when(client.teacherScope(any())).thenReturn(Map.of("sectionIds", List.of("s1", "s2")));
    when(client.accessScope(any())).thenReturn(Map.of("studentCount", 41));
    when(client.mySlots(any())).thenReturn(List.of(Map.of("subjectName", "Math")));
    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "t1", "TEACHER", Set.of());
    Map<String, Object> body = service.summary(scope, "TEACHER", true);
    verify(client, times(0)).fees(any());
    assertEquals(2, ((Map<?, ?>) body.get("kpis")).get("assignedSections"));
  }

  @Test
  void ownerListsUnavailableSourcesHonestlyWithoutInventingKpis() {
    when(client.students(any())).thenReturn(null);
    when(client.staff(any())).thenReturn(null);
    when(client.fees(any())).thenReturn(null);
    when(client.admissions(any())).thenReturn(null);
    when(client.leads(any())).thenReturn(null);
    when(client.attendance(any())).thenReturn(null);

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "owner1", "OWNER", Set.of());
    Map<String, Object> body = service.summary(scope, "OWNER", true);

    @SuppressWarnings("unchecked")
    List<String> unavailable = (List<String>) body.get("unavailableSources");
    assertEquals(
        Set.of("students", "staff", "fees", "admissions", "leads", "attendance"),
        Set.copyOf(unavailable));
    assertEquals(null, ((Map<?, ?>) body.get("kpis")).get("activeStudents"));
    assertEquals(null, ((Map<?, ?>) body.get("kpis")).get("pendingFees"));
    assertEquals(null, body.get("students"));
    assertEquals(null, body.get("finance"));
  }

  @Test
  void ownerKeepsPartialSourcesAndMarksOnlyFailures() {
    when(client.students(any())).thenReturn(Map.of("active", 49, "inactive", 2, "total", 51));
    when(client.staff(any())).thenReturn(null);
    when(client.fees(any()))
        .thenReturn(Map.of("pendingFees", 12000, "collectedToday", 500, "overdueFees", 0));
    when(client.admissions(any())).thenReturn(Map.of("inProgress", 3, "total", 3));
    when(client.leads(any())).thenReturn(null);
    when(client.attendance(any()))
        .thenReturn(Map.of("presentPercent", 91, "markedSections", 4, "totalSections", 5));

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "owner1", "OWNER", Set.of());
    Map<String, Object> body = service.summary(scope, "OWNER", true);

    @SuppressWarnings("unchecked")
    List<String> unavailable = (List<String>) body.get("unavailableSources");
    assertEquals(Set.of("staff", "leads"), Set.copyOf(unavailable));
    assertEquals(49, ((Map<?, ?>) body.get("kpis")).get("activeStudents"));
    assertEquals(12000, ((Map<?, ?>) body.get("kpis")).get("pendingFees"));
    assertEquals(null, body.get("staff"));
  }
}
