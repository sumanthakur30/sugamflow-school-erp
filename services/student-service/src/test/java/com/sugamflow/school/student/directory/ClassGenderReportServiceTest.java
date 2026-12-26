package com.sugamflow.school.student.directory;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.web.StudentException;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ClassGenderReportServiceTest {

  @Mock private StudentRecordRepository repository;
  @Mock private ConfigEngineClient engines;
  @Mock private SensitiveExportAuditService exportAudit;

  private ClassGenderReportService service;

  @BeforeEach
  void setUp() {
    service = new ClassGenderReportService(repository, engines, exportAudit);
    TenantContext.set(new TenantScope("ORG-1", "main", "2025-26", "admin", "ADMIN"));
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void rollsSectionLabelsIntoOneClassAndCountsEachStudentOnce() {
    when(engines.isFeatureEnabled(
            org.mockito.ArgumentMatchers.any(), eq(StudentDirectoryService.FEATURE_STUDENT_MASTER)))
        .thenReturn(true);
    when(repository.countGenderByClassLabel("ORG-1", "main", false, "2025-26", false, "", true))
        .thenReturn(
            List.of(
                new Object[] {"Grade 8-A", "Male", 3L},
                new Object[] {"Grade 8-B", "Female", 2L},
                new Object[] {"Grade 8-A", "Girl", 1L},
                new Object[] {"Nursery", "Boy", 4L},
                new Object[] {"", "", 1L},
                new Object[] {"LKG", "Other", 2L}));

    Map<String, Object> report = service.report(Map.of());

    @SuppressWarnings("unchecked")
    List<Map<String, Object>> rows = (List<Map<String, Object>>) report.get("rows");
    assertEquals(List.of("Nursery", "LKG", "Grade 8", "Unassigned"), rows.stream().map(r -> r.get("className")).toList());
    assertEquals(4L, rows.get(0).get("boys"));
    assertEquals(4L, rows.get(0).get("total"));
    assertEquals(2L, rows.get(1).get("unspecified"));
    assertEquals(3L, rows.get(2).get("boys"));
    assertEquals(3L, rows.get(2).get("girls"));
    assertEquals(6L, rows.get(2).get("total"));
    assertEquals(1L, rows.get(3).get("unspecified"));

    @SuppressWarnings("unchecked")
    Map<String, Object> totals = (Map<String, Object>) report.get("totals");
    assertEquals(13L, totals.get("total"));
    assertEquals(7L, totals.get("boys"));
    assertEquals(3L, totals.get("girls"));
    assertEquals(3L, totals.get("unspecified"));
  }

  @Test
  void classFilterKeepsOnlyTheRequestedClass() {
    when(engines.isFeatureEnabled(
            org.mockito.ArgumentMatchers.any(), eq(StudentDirectoryService.FEATURE_STUDENT_MASTER)))
        .thenReturn(true);
    when(repository.countGenderByClassLabel("ORG-1", "main", false, "2025-26", false, "ACTIVE", false))
        .thenReturn(
            List.of(
                new Object[] {"Grade 8-A", "Male", 3L},
                new Object[] {"Nursery", "Female", 2L}));

    Map<String, Object> report = service.report(Map.of("status", "ACTIVE", "className", "Grade 8"));

    @SuppressWarnings("unchecked")
    List<Map<String, Object>> rows = (List<Map<String, Object>>) report.get("rows");
    assertEquals(1, rows.size());
    assertEquals("Grade 8", rows.get(0).get("className"));
    assertEquals(3L, rows.get(0).get("total"));
    assertEquals(List.of("Nursery", "Grade 8"), report.get("classes"));
  }

  @Test
  void refusesTheReportWhenStudentMasterIsOff() {
    when(engines.isFeatureEnabled(
            org.mockito.ArgumentMatchers.any(), eq(StudentDirectoryService.FEATURE_STUDENT_MASTER)))
        .thenReturn(false);

    StudentException ex = assertThrows(StudentException.class, () -> service.report(Map.of()));
    assertEquals("FEATURE_OFF", ex.getCode());
  }
}
