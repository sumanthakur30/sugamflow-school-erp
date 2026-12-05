package com.sugamflow.school.student.idcard;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.student.config.StudentProperties;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.StudentDocumentEntity;
import com.sugamflow.school.student.persistence.repo.StudentAttachmentRepository;
import com.sugamflow.school.student.persistence.repo.StudentDocumentRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.service.CertificateNumberSeriesService;
import com.sugamflow.school.student.service.RelationshipAccessService;
import com.sugamflow.school.student.service.StudentDocumentService;
import com.sugamflow.school.student.service.StudentVaultAccess;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

/** IC-5: public verify token works for STAFF subject rows on the shared spine. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class StaffIdCardVerifyTest {

  @Mock private StudentDocumentRepository documents;
  @Mock private StudentRecordRepository students;
  @Mock private StudentAttachmentRepository attachments;
  @Mock private ConfigEngineClient engines;
  @Mock private RelationshipAccessService relationshipAccess;
  @Mock private CertificateNumberSeriesService numberSeries;

  private StudentDocumentService service;

  @BeforeEach
  void setUp() {
    when(relationshipAccess.resolve(any())).thenReturn(AccessScope.elevated());
    StudentVaultAccess vault = new StudentVaultAccess(relationshipAccess);
    service =
        new StudentDocumentService(
            documents,
            students,
            attachments,
            engines,
            new StudentProperties(),
            vault,
            numberSeries);
  }

  @Test
  void verifyPublicReturnsStaffFieldsForStaffSubject() {
    UUID staffId = UUID.randomUUID();
    StudentDocumentEntity entity = new StudentDocumentEntity();
    entity.setId(UUID.randomUUID());
    entity.setOrganizationId("org-a");
    entity.setBranchId("main");
    entity.setAcademicSessionId("2025-26");
    entity.setStudentId(null);
    entity.setSubjectType("STAFF");
    entity.setSubjectId(staffId);
    entity.setAdmissionNo("EMP-77");
    entity.setDocumentType("ID_CARD");
    entity.setTemplateKey("staff_id_card");
    entity.setReferenceNo("ID-2025-26-0077");
    entity.setVerificationToken("staff-tok-77");
    entity.setStatus("ISSUED");
    entity.setIssuedAt(Instant.parse("2026-09-01T10:00:00Z"));
    Map<String, Object> meta = new LinkedHashMap<>();
    meta.put("subjectType", "STAFF");
    meta.put("studentName", "Meera Joshi");
    meta.put("staffName", "Meera Joshi");
    meta.put("employeeNo", "EMP-77");
    meta.put("designation", "Vice Principal");
    meta.put("classSection", "Vice Principal");
    entity.setMeta(meta);
    when(documents.findByVerificationToken("staff-tok-77")).thenReturn(Optional.of(entity));

    Map<String, Object> out = service.verifyPublic("staff-tok-77");

    assertTrue(Boolean.TRUE.equals(out.get("valid")));
    assertEquals("STAFF", out.get("subjectType"));
    assertEquals("Meera Joshi", out.get("staffName"));
    assertEquals("EMP-77", out.get("employeeNo"));
    assertEquals("EMP-77", out.get("admissionNo"));
    assertEquals("Vice Principal", out.get("designation"));
    assertEquals("ID-2025-26-0077", out.get("referenceNo"));
  }
}
