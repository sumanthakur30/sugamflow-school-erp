package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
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
import java.time.Instant;
import java.util.LinkedHashMap;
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
class StudentDocumentTransferPersistTest {

  private static final TenantScope ADMIN =
      new TenantScope("org-a", "main", "2025-26", "admin-a", "ADMIN");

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
    when(relationshipAccess.resolve(ADMIN)).thenReturn(AccessScope.elevated());
    when(numberSeries.allocateForDocumentType(StudentDocumentService.TYPE_TRANSFER))
        .thenReturn("TC-2025-26-0001");
    StudentProperties props = new StudentProperties();
    props.getIntegrations().setPublicUiBaseUrl("https://school.example");
    service =
        new StudentDocumentService(
            documents, students, attachments, engines, props, vault, numberSeries);
    when(documents.save(any(StudentDocumentEntity.class)))
        .thenAnswer(
            inv -> {
              StudentDocumentEntity e = inv.getArgument(0);
              if (e.getId() == null) {
                e.setId(UUID.randomUUID());
              }
              return e;
            });
    TenantContext.set(ADMIN);
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void prepareTransferIssueAllocatesSeriesAndVerifyUrl() {
    StudentDocumentService.TransferIssuePrep prep = service.prepareTransferIssue();
    assertEquals("TC-2025-26-0001", prep.referenceNo());
    assertNotNull(prep.verificationToken());
    assertTrue(prep.verifyUrl().contains("/verify/document/"));
    verify(numberSeries).allocateForDocumentType(StudentDocumentService.TYPE_TRANSFER);
  }

  @Test
  void persistTransferCertificateWritesIssuedRow() {
    StudentRecordEntity student = student("ADM-88");
    StudentDocumentService.TransferIssuePrep prep =
        new StudentDocumentService.TransferIssuePrep(
            "TC-2025-26-0003", "tokentokentoken", "https://school.example/verify/document/tokentokentoken");

    Map<String, Object> rendered = new LinkedHashMap<>();
    rendered.put("contentBase64", "cGRm");
    rendered.put("fileName", "transfer_certificate.pdf");
    rendered.put("contentType", "application/pdf");
    rendered.put("byteLength", 3);

    Map<String, Object> dto =
        service.persistTransferCertificate(
            student,
            "transfer_certificate",
            prep,
            rendered,
            Map.of("leavingDate", "2026-12-01", "reason", "Relocation"));

    assertEquals(StudentDocumentService.TYPE_TRANSFER, dto.get("documentType"));
    assertEquals("TC-2025-26-0003", dto.get("referenceNo"));
    assertEquals("ISSUED", dto.get("status"));
    assertEquals("https://school.example/verify/document/tokentokentoken", dto.get("verifyUrl"));

    ArgumentCaptor<StudentDocumentEntity> captor =
        ArgumentCaptor.forClass(StudentDocumentEntity.class);
    verify(documents).save(captor.capture());
    StudentDocumentEntity saved = captor.getValue();
    assertEquals("tokentokentoken", saved.getVerificationToken());
    assertEquals("cGRm", saved.getContentBase64());
    assertEquals("Relocation", saved.getMeta().get("reason"));
  }

  @Test
  void latestIssuedForAdmissionReturnsPdfPayload() {
    StudentDocumentEntity entity = new StudentDocumentEntity();
    entity.setId(UUID.randomUUID());
    entity.setOrganizationId("org-a");
    entity.setStudentId(UUID.randomUUID());
    entity.setAdmissionNo("ADM-88");
    entity.setDocumentType(StudentDocumentService.TYPE_TRANSFER);
    entity.setTemplateKey("transfer_certificate");
    entity.setReferenceNo("TC-2025-26-0009");
    entity.setVerificationToken("abc");
    entity.setStatus("ISSUED");
    entity.setContentBase64("cGRm");
    entity.setIssuedAt(Instant.parse("2026-12-01T10:00:00Z"));
    entity.setMeta(Map.of("verifyUrl", "https://x/verify/abc", "studentName", "Riya"));

    when(documents
            .findFirstByOrganizationIdAndAdmissionNoAndDocumentTypeAndStatusOrderByIssuedAtDesc(
                eq("org-a"), eq("ADM-88"), eq(StudentDocumentService.TYPE_TRANSFER), eq("ISSUED")))
        .thenReturn(Optional.of(entity));

    Map<String, Object> found =
        service.latestIssuedForAdmission("ADM-88", "transfer_certificate");
    assertNotNull(found);
    assertEquals("cGRm", found.get("contentBase64"));
    assertEquals("student_document", found.get("source"));
    assertEquals("TC-2025-26-0009", found.get("referenceNo"));
    // Live public base wins over stale meta.verifyUrl.
    assertEquals("https://school.example/verify/document/abc", found.get("verifyUrl"));

    assertNull(service.latestIssuedForAdmission("ADM-missing", "transfer_certificate"));
  }

  @Test
  void toDtoRebuildsVerifyUrlFromTokenIgnoringStaleLocalhostMeta() {
    StudentDocumentEntity entity = new StudentDocumentEntity();
    entity.setId(UUID.randomUUID());
    entity.setOrganizationId("org-a");
    entity.setStudentId(UUID.randomUUID());
    entity.setAdmissionNo("ADM-1");
    entity.setDocumentType(StudentDocumentService.TYPE_ID_CARD);
    entity.setTemplateKey("id_card");
    entity.setReferenceNo("ID-1");
    entity.setVerificationToken("b587bf4ad6c44d0991d20a435a32f129");
    entity.setStatus("ISSUED");
    entity.setIssuedAt(Instant.parse("2026-11-12T10:00:00Z"));
    entity.setMeta(
        Map.of(
            "verifyUrl",
            "http://localhost:4300/verify/document/b587bf4ad6c44d0991d20a435a32f129",
            "studentName",
            "Ayush Thakur"));

    when(documents
            .findFirstByOrganizationIdAndAdmissionNoAndDocumentTypeAndStatusOrderByIssuedAtDesc(
                eq("org-a"),
                eq("ADM-1"),
                eq(StudentDocumentService.TYPE_ID_CARD),
                eq("ISSUED")))
        .thenReturn(Optional.of(entity));

    Map<String, Object> found = service.latestIssuedForAdmission("ADM-1", "ID_CARD");
    assertEquals(
        "https://school.example/verify/document/b587bf4ad6c44d0991d20a435a32f129",
        found.get("verifyUrl"));
  }

  private static StudentRecordEntity student(String admission) {
    StudentRecordEntity student = new StudentRecordEntity();
    student.setId(UUID.randomUUID());
    student.setOrganizationId("org-a");
    student.setBranchId("main");
    student.setAcademicSessionId("2025-26");
    student.setAdmissionNo(admission);
    student.setStatus("TRANSFERRED");
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("fullName", "Riya Sharma");
    answers.put("classApplied", "Grade 9 - A");
    student.setAnswers(answers);
    return student;
  }
}
