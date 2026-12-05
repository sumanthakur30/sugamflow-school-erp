package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.api.PageResult;
import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.config.StudentProperties;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.StudentDocumentEntity;
import com.sugamflow.school.student.persistence.repo.StudentAttachmentRepository;
import com.sugamflow.school.student.persistence.repo.StudentDocumentRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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
class StudentDocumentRegisterTest {

  private static final TenantScope ORG_A =
      new TenantScope("org-a", "main", "2025-26", "admin-a", "ADMIN");
  private static final TenantScope ORG_B =
      new TenantScope("org-b", "main", "2025-26", "admin-b", "ADMIN");

  @Mock private StudentDocumentRepository documents;
  @Mock private StudentRecordRepository students;
  @Mock private StudentAttachmentRepository attachments;
  @Mock private ConfigEngineClient engines;
  @Mock private RelationshipAccessService relationshipAccess;

  private StudentDocumentService service;
  private StudentDocumentEntity orgABonafide;
  private StudentDocumentEntity orgAId;
  private StudentDocumentEntity orgARevoked;
  private StudentDocumentEntity orgBBonafide;

  @BeforeEach
  void setUp() {
    StudentVaultAccess vault = new StudentVaultAccess(relationshipAccess);
    when(relationshipAccess.resolve(ORG_A)).thenReturn(AccessScope.elevated());
    when(relationshipAccess.resolve(ORG_B)).thenReturn(AccessScope.elevated());

    service =
        new StudentDocumentService(
            documents,
            students,
            attachments,
            engines,
            new StudentProperties(),
            vault,
            org.mockito.Mockito.mock(CertificateNumberSeriesService.class));

    orgABonafide =
        doc(
            "org-a",
            StudentDocumentService.TYPE_BONAFIDE,
            "ISSUED",
            "ADM-100",
            "Grade 9 - A",
            "Riya Sharma",
            Instant.parse("2026-11-10T10:00:00Z"));
    orgAId =
        doc(
            "org-a",
            StudentDocumentService.TYPE_ID_CARD,
            "ISSUED",
            "ADM-200",
            "Grade 5 - B",
            "Aman Verma",
            Instant.parse("2026-12-01T08:00:00Z"));
    orgARevoked =
        doc(
            "org-a",
            StudentDocumentService.TYPE_CHARACTER,
            "REVOKED",
            "ADM-100",
            "Grade 9 - A",
            "Riya Sharma",
            Instant.parse("2026-10-01T12:00:00Z"));
    orgBBonafide =
        doc(
            "org-b",
            StudentDocumentService.TYPE_BONAFIDE,
            "ISSUED",
            "ADM-999",
            "Grade 1 - A",
            "Other Org",
            Instant.parse("2026-12-01T09:00:00Z"));

    when(documents.findByOrganizationIdOrderByIssuedAtDesc(anyString()))
        .thenAnswer(
            inv -> {
              String org = inv.getArgument(0);
              return List.of(orgAId, orgABonafide, orgARevoked, orgBBonafide).stream()
                  .filter(d -> org.equals(d.getOrganizationId()))
                  .sorted((a, b) -> b.getIssuedAt().compareTo(a.getIssuedAt()))
                  .toList();
            });
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void listRegister_isolatesTenant() {
    TenantContext.set(ORG_A);
    PageResult<Map<String, Object>> page =
        service.listRegister(null, null, null, null, null, null, null, 0, 50);
    assertEquals(3, page.totalElements());
    assertTrue(
        page.items().stream().noneMatch(row -> "ADM-999".equals(row.get("admissionNo"))));

    TenantContext.set(ORG_B);
    PageResult<Map<String, Object>> other =
        service.listRegister(null, null, null, null, null, null, null, 0, 50);
    assertEquals(1, other.totalElements());
    assertEquals("ADM-999", other.items().get(0).get("admissionNo"));
  }

  @Test
  void listRegister_filtersTypeStatusAdmissionClassAndDate() {
    TenantContext.set(ORG_A);

    PageResult<Map<String, Object>> byType =
        service.listRegister("BONAFIDE", null, null, null, null, null, null, 0, 50);
    assertEquals(1, byType.totalElements());
    assertEquals(StudentDocumentService.TYPE_BONAFIDE, byType.items().get(0).get("documentType"));

    PageResult<Map<String, Object>> revoked =
        service.listRegister(null, "REVOKED", null, null, null, null, null, 0, 50);
    assertEquals(1, revoked.totalElements());
    assertEquals("REVOKED", revoked.items().get(0).get("status"));

    PageResult<Map<String, Object>> byAdmission =
        service.listRegister(null, null, "adm-100", null, null, null, null, 0, 50);
    assertEquals(2, byAdmission.totalElements());

    PageResult<Map<String, Object>> byClass =
        service.listRegister(null, null, null, "grade 5", null, null, null, 0, 50);
    assertEquals(1, byClass.totalElements());
    assertEquals("ADM-200", byClass.items().get(0).get("admissionNo"));

    PageResult<Map<String, Object>> byDate =
        service.listRegister(null, null, null, null, "2026-11-01", "2026-11-30", null, 0, 50);
    assertEquals(1, byDate.totalElements());
    assertEquals(orgABonafide.getId().toString(), byDate.items().get(0).get("id"));
  }

  @Test
  void listRegister_pagesAndOmitsPdfPayload() {
    TenantContext.set(ORG_A);
    PageResult<Map<String, Object>> page =
        service.listRegister(null, null, null, null, null, null, null, 0, 2);
    assertEquals(3, page.totalElements());
    assertEquals(2, page.items().size());
    assertTrue(page.hasNext());
    assertFalse(page.items().get(0).containsKey("contentBase64"));

    PageResult<Map<String, Object>> next =
        service.listRegister(null, null, null, null, null, null, null, 1, 2);
    assertEquals(1, next.items().size());
    assertFalse(next.hasNext());
  }

  private static StudentDocumentEntity doc(
      String org,
      String type,
      String status,
      String admission,
      String classSection,
      String studentName,
      Instant issuedAt) {
    StudentDocumentEntity entity = new StudentDocumentEntity();
    entity.setId(UUID.randomUUID());
    entity.setOrganizationId(org);
    entity.setBranchId("main");
    entity.setAcademicSessionId("2025-26");
    entity.setStudentId(UUID.randomUUID());
    entity.setAdmissionNo(admission);
    entity.setDocumentType(type);
    entity.setTemplateKey(type.toLowerCase());
    entity.setReferenceNo(type + "-REF");
    entity.setVerificationToken(UUID.randomUUID().toString().replace("-", ""));
    entity.setStatus(status);
    entity.setFileName(type + ".pdf");
    entity.setContentType("application/pdf");
    entity.setContentBase64("cGRm");
    entity.setByteLength(3);
    entity.setIssuedBy("admin");
    entity.setIssuedAt(issuedAt);
    Map<String, Object> meta = new LinkedHashMap<>();
    meta.put("studentName", studentName);
    meta.put("classSection", classSection);
    meta.put("verifyUrl", "https://example.test/verify/" + entity.getVerificationToken());
    entity.setMeta(meta);
    return entity;
  }
}
