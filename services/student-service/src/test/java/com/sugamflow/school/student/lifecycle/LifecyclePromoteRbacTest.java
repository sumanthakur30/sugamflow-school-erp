package com.sugamflow.school.student.lifecycle;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.repo.LifecycleDefinitionRepository;
import com.sugamflow.school.student.persistence.repo.LifecycleEventRepository;
import com.sugamflow.school.student.persistence.repo.MigrationRunRepository;
import com.sugamflow.school.student.persistence.repo.StudentEnrollmentRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.service.LifecycleService;
import com.sugamflow.school.student.service.StudentDocumentService;
import com.sugamflow.school.student.service.StudentRecordService;
import com.sugamflow.school.student.web.StudentException;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

/** SPM-9 / D12 — promote / rollover require MANAGE_STUDENTS; reads stay feature-gated. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class LifecyclePromoteRbacTest {

  @Mock private LifecycleDefinitionRepository definitionRepo;
  @Mock private LifecycleEventRepository eventRepo;
  @Mock private MigrationRunRepository migrationRunRepo;
  @Mock private StudentEnrollmentRepository enrollmentRepo;
  @Mock private StudentRecordRepository studentRepo;
  @Mock private ConfigEngineClient engines;
  @Mock private StudentDocumentService documents;

  private LifecycleService service;

  @BeforeEach
  void setUp() {
    service =
        new LifecycleService(
            definitionRepo,
            eventRepo,
            migrationRunRepo,
            enrollmentRepo,
            studentRepo,
            engines,
            documents);
    when(engines.isFeatureEnabled(any(), eq(StudentRecordService.FEATURE_STUDENT_MASTER)))
        .thenReturn(true);
    when(engines.isFeatureEnabled(any(), eq(LifecycleCatalog.FEATURE_ACADEMIC_LIFECYCLE)))
        .thenReturn(true);
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void promoteDeniedForTeacherWithoutManageStudents() {
    TenantContext.set(
        new TenantScope("ORG-1", "main", "2025-26", "t1", "TEACHER", Set.of()));
    StudentException ex =
        assertThrows(
            StudentException.class,
            () ->
                service.promote(
                    Map.of("studentIds", List.of(UUID.randomUUID().toString()))));
    assertEquals("FORBIDDEN", ex.getCode());
  }

  @Test
  void rolloverDeniedForAccountantWithoutManageStudents() {
    TenantContext.set(
        new TenantScope("ORG-1", "main", "2025-26", "a1", "ACCOUNTANT", Set.of()));
    StudentException ex =
        assertThrows(
            StudentException.class,
            () ->
                service.rollover(
                    Map.of(
                        "studentIds",
                        List.of(UUID.randomUUID().toString()),
                        "targetSessionId",
                        "2026-27")));
    assertEquals("FORBIDDEN", ex.getCode());
  }

  @Test
  void promoteAllowedThroughRbacForReceptionWithPermission() {
    TenantContext.set(
        new TenantScope(
            "ORG-1",
            "main",
            "2025-26",
            "r1",
            "RECEPTION",
            Set.of(SchoolPermissions.MANAGE_STUDENTS)));
    when(definitionRepo.existsByOrganizationIdAndDefinitionType(any(), any())).thenReturn(true);
    // Empty studentIds fails validation after RBAC — proves permission check passed.
    StudentException ex =
        assertThrows(StudentException.class, () -> service.promote(Map.of()));
    assertEquals("VALIDATION", ex.getCode());
  }

  @Test
  void bootstrapReadDoesNotRequireManageStudents() {
    TenantContext.set(
        new TenantScope("ORG-1", "main", "2025-26", "t1", "TEACHER", Set.of()));
    when(engines.getModuleSettings(any(), eq(StudentRecordService.MODULE_STUDENT)))
        .thenReturn(Map.of());
    when(definitionRepo.existsByOrganizationIdAndDefinitionType(any(), any())).thenReturn(true);
    when(definitionRepo.findByOrganizationIdAndDefinitionTypeAndStatusOrderByDefinitionKeyAsc(
            any(), any(), eq("ACTIVE")))
        .thenReturn(List.of());
    Map<String, Object> boot = service.bootstrap();
    assertEquals(true, boot.get("featureEnabled"));
  }
}
