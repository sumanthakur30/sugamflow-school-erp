package com.sugamflow.school.student.parent;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.repo.AppUserRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.service.AppUserService;
import com.sugamflow.school.student.web.StudentException;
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

/** SPM-9 / D12 — parent generate requires MANAGE_STUDENTS (or config-admin role). */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ParentAccountGenerateRbacTest {

  @Mock private StudentRecordRepository students;
  @Mock private AppUserRepository appUsers;
  @Mock private AppUserService appUserService;
  @Mock private ConfigEngineClient engines;

  private ParentAccountService service;

  @BeforeEach
  void setUp() {
    service = new ParentAccountService(students, appUsers, appUserService, engines);
    when(engines.isFeatureEnabled(any(), eq("FEATURE_STUDENT_MASTER"))).thenReturn(true);
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void teacherWithoutManageStudentsIsForbidden() {
    TenantContext.set(
        new TenantScope("ORG-1", "main", "2025-26", "t1", "TEACHER", Set.of()));
    StudentException ex =
        assertThrows(
            StudentException.class,
            () ->
                service.generate(
                    Map.of("studentIds", java.util.List.of(UUID.randomUUID().toString()), "dryRun", true)));
    assertEquals("FORBIDDEN", ex.getCode());
  }

  @Test
  void receptionWithManageStudentsPassesRbacGate() {
    TenantContext.set(
        new TenantScope(
            "ORG-1",
            "main",
            "2025-26",
            "r1",
            "RECEPTION",
            Set.of(SchoolPermissions.MANAGE_STUDENTS)));
    // Empty selection fails validation after RBAC — proves permission check passed.
    StudentException ex =
        assertThrows(StudentException.class, () -> service.generate(Map.of("dryRun", true)));
    assertEquals("VALIDATION", ex.getCode());
  }

  @Test
  void adminRolePassesWithoutExplicitPermission() {
    TenantContext.set(new TenantScope("ORG-1", "main", "2025-26", "a1", "ADMIN"));
    StudentException ex =
        assertThrows(StudentException.class, () -> service.generate(Map.of("dryRun", true)));
    assertEquals("VALIDATION", ex.getCode());
  }
}
