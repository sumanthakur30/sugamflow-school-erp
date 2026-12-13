package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeast;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.config.StudentProperties;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.StudentDocumentEntity;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.repo.StudentAttachmentRepository;
import com.sugamflow.school.student.persistence.repo.StudentDocumentRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.web.StudentException;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class StudentDocumentIdCardDashboardTest {

  private static final TenantScope ADMIN =
      new TenantScope("org-a", "main", "2025-26", "admin-a", "ADMIN");
  private static final TenantScope TEACHER =
      new TenantScope("org-a", "main", "2025-26", "t1", "TEACHER");

  @Mock private StudentDocumentRepository documents;
  @Mock private StudentRecordRepository students;
  @Mock private StudentAttachmentRepository attachments;
  @Mock private ConfigEngineClient engines;
  @Mock private RelationshipAccessService relationshipAccess;
  @Mock private CertificateNumberSeriesService numberSeries;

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
            numberSeries);
    when(engines.evaluateRules(any(), anyMap())).thenReturn(List.of());
    when(engines.getModuleSettings(any(), any())).thenReturn(Map.of());
    when(engines.getForm(any(), any())).thenReturn(Map.of());
    when(engines.renderReport(any(), any(), anyMap()))
        .thenReturn(
            Map.of(
                "contentBase64",
                "cGRm",
                "fileName",
                "id-card.pdf",
                "contentType",
                "application/pdf",
                "byteLength",
                3));
    when(numberSeries.allocateForDocumentType(any())).thenReturn("ID-1");
    when(documents.save(any(StudentDocumentEntity.class)))
        .thenAnswer(
            inv -> {
              StudentDocumentEntity e = inv.getArgument(0);
              if (e.getId() == null) {
                e.setId(UUID.randomUUID());
              }
              return e;
            });
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void idCardDashboardReturnsLiveCounts() {
    TenantContext.set(ADMIN);
    when(students.countByOrganizationIdAndStatusAndDeletedAtIsNull("org-a", "ACTIVE"))
        .thenReturn(40L);
    when(documents.countByOrganizationIdAndDocumentTypeAndStatus("org-a", "ID_CARD", "ISSUED"))
        .thenReturn(28L);
    when(documents.countStudentsPendingIdCard("org-a")).thenReturn(12L);
    when(documents.countStudentsReissueRequired("org-a")).thenReturn(3L);

    Map<String, Object> dash = service.idCardDashboard();
    assertEquals(40L, dash.get("totalStudents"));
    assertEquals(28L, dash.get("cardsIssued"));
    assertEquals(12L, dash.get("pendingIssuance"));
    assertEquals(3L, dash.get("reissueRequired"));
    assertEquals("2025-26", dash.get("academicSessionId"));
  }

  @Test
  void idCardDashboardRequiresManageCertificates() {
    TenantContext.set(TEACHER);
    StudentException denied =
        assertThrows(StudentException.class, () -> service.idCardDashboard());
    assertEquals("FORBIDDEN", denied.getCode());
  }

  @Test
  void issuingIdCardRevokesPreviousActiveCard() {
    TenantContext.set(ADMIN);
    UUID studentId = UUID.randomUUID();
    StudentRecordEntity student = new StudentRecordEntity();
    student.setId(studentId);
    student.setOrganizationId("org-a");
    student.setBranchId("main");
    student.setAcademicSessionId("2025-26");
    student.setAdmissionNo("A-1");
    student.setStatus("ACTIVE");
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("fullName", "Ada");
    answers.put("classSection", "Grade 1-A");
    student.setAnswers(answers);
    when(students.findByIdAndOrganizationId(eq(studentId), eq("org-a")))
        .thenReturn(Optional.of(student));

    StudentDocumentEntity prior = new StudentDocumentEntity();
    prior.setId(UUID.randomUUID());
    prior.setOrganizationId("org-a");
    prior.setStudentId(studentId);
    prior.setSubjectType("STUDENT");
    prior.setDocumentType("ID_CARD");
    prior.setStatus("ISSUED");
    prior.setIssuedAt(Instant.parse("2025-01-01T00:00:00Z"));
    when(documents.findByOrganizationIdAndStudentIdAndDocumentTypeAndStatusOrderByIssuedAtDesc(
            eq("org-a"), eq(studentId), eq("ID_CARD"), eq("ISSUED")))
        .thenReturn(List.of(prior));

    Map<String, Object> issued =
        service.issue(
            studentId, Map.of("type", "ID_CARD", "revokeReason", "Superseded by reissue"));
    assertEquals("ISSUED", issued.get("status"));

    ArgumentCaptor<StudentDocumentEntity> saved =
        ArgumentCaptor.forClass(StudentDocumentEntity.class);
    verify(documents, atLeast(2)).save(saved.capture());
    boolean revoked =
        saved.getAllValues().stream()
            .anyMatch(
                e ->
                    "REVOKED".equals(e.getStatus())
                        && "Superseded by reissue".equals(e.getRevokeReason()));
    assertEquals(true, revoked);
  }
}
