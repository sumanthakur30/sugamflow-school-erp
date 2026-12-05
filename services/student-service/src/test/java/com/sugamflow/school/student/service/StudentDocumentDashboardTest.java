package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.config.StudentProperties;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.repo.StudentAttachmentRepository;
import com.sugamflow.school.student.persistence.repo.StudentDocumentRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.web.StudentException;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class StudentDocumentDashboardTest {

  private static final TenantScope ADMIN =
      new TenantScope("org-a", "main", "2025-26", "admin-a", "ADMIN");
  private static final TenantScope TEACHER =
      new TenantScope("org-a", "main", "2025-26", "t1", "TEACHER");
  private static final TenantScope CERT_OFFICER =
      new TenantScope(
          "org-a",
          "main",
          "2025-26",
          "c1",
          "TEACHER",
          Set.of(SchoolPermissions.MANAGE_CERTIFICATES));

  @Mock private StudentDocumentRepository documents;
  @Mock private StudentRecordRepository students;
  @Mock private StudentAttachmentRepository attachments;
  @Mock private ConfigEngineClient engines;
  @Mock private RelationshipAccessService relationshipAccess;

  private StudentDocumentService service;

  @BeforeEach
  void setUp() {
    StudentVaultAccess vault = new StudentVaultAccess(relationshipAccess);
    when(relationshipAccess.resolve(any())).thenReturn(AccessScope.elevated());
    service =
        new StudentDocumentService(
            documents,
            students,
            attachments,
            engines,
            new StudentProperties(),
            vault,
            org.mockito.Mockito.mock(CertificateNumberSeriesService.class));
    when(documents.countByOrganizationIdAndStatus("org-a", "ISSUED")).thenReturn(12L);
    when(documents.countByOrganizationIdAndStatus("org-a", "REVOKED")).thenReturn(3L);
    when(documents.countByOrganizationIdAndStatusGroupByDocumentType("org-a", "ISSUED"))
        .thenReturn(List.<Object[]>of(new Object[] {"BONAFIDE", 7L}, new Object[] {"ID_CARD", 5L}));
    when(documents.findTop200ByOrganizationIdAndStatusOrderByIssuedAtDesc("org-a", "ISSUED"))
        .thenReturn(List.of());
    when(engines.evaluateRules(any(), anyMap())).thenReturn(List.of());
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void dashboardReturnsCountsForAdmin() {
    TenantContext.set(ADMIN);
    Map<String, Object> dash = service.dashboard();
    assertEquals(12L, dash.get("issuedTotal"));
    assertEquals(3L, dash.get("revokedTotal"));
    assertEquals(0, dash.get("expiringCount"));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> byType = (List<Map<String, Object>>) dash.get("issuedByType");
    assertEquals(2, byType.size());
    assertEquals("BONAFIDE", byType.get(0).get("documentType"));
    assertEquals(7L, byType.get(0).get("count"));
  }

  @Test
  void teacherWithoutPermissionCannotOpenRegisterOrDashboard() {
    TenantContext.set(TEACHER);
    StudentException denied =
        assertThrows(StudentException.class, () -> service.dashboard());
    assertEquals("FORBIDDEN", denied.getCode());
    assertThrows(
        StudentException.class,
        () -> service.listRegister(null, null, null, null, null, null, null, 0, 20));
  }

  @Test
  void teacherWithManageCertificatesCanOpenDashboard() {
    TenantContext.set(CERT_OFFICER);
    Map<String, Object> dash = service.dashboard();
    assertEquals(12L, dash.get("issuedTotal"));
    assertTrue(dash.containsKey("expiring"));
  }
}
