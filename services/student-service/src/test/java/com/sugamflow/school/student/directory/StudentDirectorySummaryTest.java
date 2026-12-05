package com.sugamflow.school.student.directory;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.service.RelationshipAccessService;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

/** SPM-9 / D7 — directory summary uses SQL aggregates; never invents fee KPIs. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class StudentDirectorySummaryTest {

  @Mock private StudentRecordRepository repository;
  @Mock private ConfigEngineClient engines;
  @Mock private RelationshipAccessService relationshipAccess;
  @Mock private SensitiveExportAuditService exportAudit;

  private StudentDirectoryService service;

  @BeforeEach
  void setUp() {
    service = new StudentDirectoryService(repository, engines, relationshipAccess, exportAudit);
    TenantContext.set(new TenantScope("ORG-1", "main", "2025-26", "admin", "ADMIN"));
    when(engines.isFeatureEnabled(any(), eq(StudentDirectoryService.FEATURE_STUDENT_MASTER)))
        .thenReturn(true);
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void summaryUsesSqlAggregatesForGenderAndNewAdmissions() {
    when(repository.countByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNull(
            "ORG-1", "main", "2025-26"))
        .thenReturn(10L);
    when(repository.countByOrganizationIdAndBranchIdAndAcademicSessionIdAndStatusAndDeletedAtIsNull(
            eq("ORG-1"), eq("main"), eq("2025-26"), anyString()))
        .thenReturn(0L);
    when(repository.countByOrganizationIdAndBranchIdAndAcademicSessionIdAndStatusAndDeletedAtIsNull(
            "ORG-1", "main", "2025-26", "ACTIVE"))
        .thenReturn(8L);
    when(repository.countBoys(eq("ORG-1"), eq("main"), eq(false), eq("2025-26"), eq(false)))
        .thenReturn(6L);
    when(repository.countGirls(eq("ORG-1"), eq("main"), eq(false), eq("2025-26"), eq(false)))
        .thenReturn(4L);
    when(repository.countCreatedSince(
            eq("ORG-1"), eq("main"), eq(false), eq("2025-26"), eq(false), any(Instant.class)))
        .thenReturn(2L);
    when(repository.countByClassLabel(eq("ORG-1"), eq("main"), eq(false), eq("2025-26"), eq(false)))
        .thenReturn(List.<Object[]>of(new Object[] {"Grade 8-A", 5L}));
    when(repository.countByBranchId(eq("ORG-1"), eq("main"), eq(false), eq("2025-26"), eq(false)))
        .thenReturn(List.<Object[]>of(new Object[] {"main", 10L}));
    when(repository.countByOrganizationIdAndStatusAndDeletedAtIsNull("ORG-1", "ACTIVE"))
        .thenReturn(8L);
    when(repository.countByOrganizationIdAndDeletedAtIsNull("ORG-1")).thenReturn(10L);

    Map<String, Object> summary = service.summary();

    assertEquals(10L, summary.get("total"));
    assertEquals(8L, summary.get("active"));
    assertEquals(6L, summary.get("boys"));
    assertEquals(4L, summary.get("girls"));
    assertEquals(2L, summary.get("newAdmissions"));
    assertEquals(Map.of("Grade 8-A", 5L), summary.get("byClass"));
    assertEquals(Map.of("main", 10L), summary.get("byBranch"));
    assertFalse(summary.containsKey("feePending"));
    assertFalse(summary.containsKey("feeBalance"));
    assertFalse(summary.containsKey("birthdayToday"));

    verify(repository)
        .countBoys(eq("ORG-1"), eq("main"), eq(false), eq("2025-26"), eq(false));
    verify(repository)
        .countGirls(eq("ORG-1"), eq("main"), eq(false), eq("2025-26"), eq(false));
    verify(repository)
        .countCreatedSince(
            eq("ORG-1"), eq("main"), eq(false), eq("2025-26"), eq(false), any(Instant.class));
  }

  @Test
  void unscopedSummaryPassesBlankBranchAndSessionFlags() {
    TenantContext.set(new TenantScope("ORG-1", null, null, "admin", "ADMIN"));
    when(repository.countByOrganizationIdAndDeletedAtIsNull("ORG-1")).thenReturn(3L);
    when(repository.countByOrganizationIdAndStatusAndDeletedAtIsNull(eq("ORG-1"), anyString()))
        .thenReturn(0L);
    when(repository.countBoys(eq("ORG-1"), eq(""), eq(true), eq(""), eq(true))).thenReturn(1L);
    when(repository.countGirls(eq("ORG-1"), eq(""), eq(true), eq(""), eq(true))).thenReturn(2L);
    when(repository.countCreatedSince(
            eq("ORG-1"), eq(""), eq(true), eq(""), eq(true), any(Instant.class)))
        .thenReturn(0L);
    when(repository.countByClassLabel(eq("ORG-1"), eq(""), eq(true), eq(""), eq(true)))
        .thenReturn(List.of());
    when(repository.countByBranchId(eq("ORG-1"), eq(""), eq(true), eq(""), eq(true)))
        .thenReturn(List.of());

    Map<String, Object> summary = service.summary();

    assertEquals(3L, summary.get("total"));
    assertEquals(1L, summary.get("boys"));
    assertEquals(2L, summary.get("girls"));
    assertEquals(0L, summary.get("newAdmissions"));
    verify(repository).countBoys(eq("ORG-1"), eq(""), eq(true), eq(""), eq(true));
  }
}
