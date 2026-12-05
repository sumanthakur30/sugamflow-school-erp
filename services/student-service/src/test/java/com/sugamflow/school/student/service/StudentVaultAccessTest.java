package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.config.StudentProperties;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.StudentAttachmentEntity;
import com.sugamflow.school.student.persistence.entity.StudentDocumentEntity;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.repo.StudentAttachmentRepository;
import com.sugamflow.school.student.persistence.repo.StudentDocumentRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.web.StudentException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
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
class StudentVaultAccessTest {

  private static final String ORG = "NAT-01";
  private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x01};
  private static final byte[] PDF = {'%', 'P', 'D', 'F'};

  @Mock private StudentAttachmentRepository attachments;
  @Mock private StudentDocumentRepository documents;
  @Mock private StudentRecordRepository students;
  @Mock private ConfigEngineClient engines;
  @Mock private RelationshipAccessService relationshipAccess;

  private StudentAttachmentService attachmentService;
  private StudentDocumentService documentService;
  private StudentRecordEntity mine;
  private StudentRecordEntity classmate;
  private StudentAttachmentEntity myPhoto;
  private StudentAttachmentEntity myAadhaar;
  private StudentAttachmentEntity classmatePhoto;
  private StudentAttachmentEntity classmateAadhaar;
  private StudentDocumentEntity myBonafide;
  private StudentDocumentEntity classmateBonafide;

  @BeforeEach
  void setUp() {
    StudentVaultAccess vault = new StudentVaultAccess(relationshipAccess);
    AttachmentUrlSigner signer =
        new AttachmentUrlSigner(
            "test-secret", 900, Clock.fixed(Instant.parse("2026-12-04T05:00:00Z"), ZoneOffset.UTC));
    attachmentService = new StudentAttachmentService(attachments, students, engines, signer, vault);
    documentService =
        new StudentDocumentService(
            documents,
            students,
            attachments,
            engines,
            new StudentProperties(),
            vault,
            org.mockito.Mockito.mock(CertificateNumberSeriesService.class));

    mine = student("ADM-1");
    classmate = student("ADM-2");
    when(students.findByIdAndOrganizationId(mine.getId(), ORG)).thenReturn(Optional.of(mine));
    when(students.findByIdAndOrganizationId(classmate.getId(), ORG))
        .thenReturn(Optional.of(classmate));
    when(students.findAllById(any())).thenReturn(List.of(mine, classmate));

    myPhoto = attachment(mine, "STUDENT_PHOTO");
    myAadhaar = attachment(mine, "AADHAAR_COPY");
    classmatePhoto = attachment(classmate, "STUDENT_PHOTO");
    classmateAadhaar = attachment(classmate, "AADHAAR_COPY");
    for (StudentAttachmentEntity a : List.of(myPhoto, myAadhaar, classmatePhoto, classmateAadhaar)) {
      when(attachments.findByIdAndOrganizationId(a.getId(), ORG)).thenReturn(Optional.of(a));
    }
    when(attachments.findAllById(any()))
        .thenReturn(List.of(myPhoto, myAadhaar, classmatePhoto, classmateAadhaar));
    when(attachments.findByOrganizationIdAndStudentIdOrderByCreatedAtDesc(ORG, mine.getId()))
        .thenReturn(List.of(myPhoto, myAadhaar));
    when(attachments.findByOrganizationIdAndStudentIdOrderByCreatedAtDesc(ORG, classmate.getId()))
        .thenReturn(List.of(classmatePhoto, classmateAadhaar));

    myBonafide = document(mine);
    classmateBonafide = document(classmate);
    when(documents.findByIdAndOrganizationId(myBonafide.getId(), ORG))
        .thenReturn(Optional.of(myBonafide));
    when(documents.findByIdAndOrganizationId(classmateBonafide.getId(), ORG))
        .thenReturn(Optional.of(classmateBonafide));
    when(documents.findByOrganizationIdAndStudentIdOrderByIssuedAtDesc(ORG, mine.getId()))
        .thenReturn(List.of(myBonafide));
    when(documents.findByOrganizationIdAndStudentIdOrderByIssuedAtDesc(ORG, classmate.getId()))
        .thenReturn(List.of(classmateBonafide));
    when(documents.findTop200ByOrganizationIdAndStatusOrderByIssuedAtDesc(ORG, "ISSUED"))
        .thenReturn(List.of(myBonafide, classmateBonafide));
    when(engines.evaluateRules(any(), any())).thenReturn(List.of("NOTIFY_DOCUMENT"));
  }

  @AfterEach
  void clear() {
    TenantContext.clear();
  }

  private void actAs(String role, AccessScope access) {
    TenantContext.set(new TenantScope(ORG, "main", "2025-26", role + "-user", role));
    when(relationshipAccess.resolve(any())).thenReturn(access);
  }

  private void actAsParentOfMine() {
    actAs(
        "PARENT",
        AccessScope.of(
            "PARENT", List.of(mine.getId().toString()), List.of("ADM-1"), List.of("8-a")));
  }

  private static StudentRecordEntity student(String admissionNo) {
    StudentRecordEntity s = new StudentRecordEntity();
    s.setId(UUID.randomUUID());
    s.setOrganizationId(ORG);
    s.setBranchId("main");
    s.setAdmissionNo(admissionNo);
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("classSection", "8-A");
    s.setAnswers(answers);
    return s;
  }

  private static StudentAttachmentEntity attachment(StudentRecordEntity s, String type) {
    StudentAttachmentEntity a = new StudentAttachmentEntity();
    a.setId(UUID.randomUUID());
    a.setOrganizationId(ORG);
    a.setStudentId(s.getId());
    a.setAdmissionNo(s.getAdmissionNo());
    a.setAttachmentType(type);
    a.setContentType("image/jpeg");
    a.setContentBase64(Base64.getEncoder().encodeToString(JPEG));
    return a;
  }

  private static StudentDocumentEntity document(StudentRecordEntity s) {
    StudentDocumentEntity d = new StudentDocumentEntity();
    d.setId(UUID.randomUUID());
    d.setOrganizationId(ORG);
    d.setStudentId(s.getId());
    d.setAdmissionNo(s.getAdmissionNo());
    d.setDocumentType("BONAFIDE");
    d.setStatus("ISSUED");
    d.setContentBase64(Base64.getEncoder().encodeToString(PDF));
    d.setIssuedAt(Instant.parse("2026-12-01T00:00:00Z"));
    Map<String, Object> meta = new LinkedHashMap<>();
    meta.put("expiresAt", "2026-12-20");
    d.setMeta(meta);
    return d;
  }

  @Test
  void parentReadsOwnChildsAttachmentsAndDocuments() {
    actAsParentOfMine();

    assertEquals(2, attachmentService.listForStudent(mine.getId()).size());
    assertArrayEquals(JPEG, attachmentService.contentBytes(myPhoto.getId()));
    assertArrayEquals(JPEG, attachmentService.contentBytes(myAadhaar.getId()));
    assertEquals(myAadhaar.getId(), attachmentService.require(myAadhaar.getId()).getId());
    assertEquals(1, documentService.listForStudent(mine.getId()).size());
    assertArrayEquals(PDF, documentService.pdfBytes(myBonafide.getId()));
  }

  @Test
  void parentCannotListOrFetchAnotherChildsAttachmentsById() {
    actAsParentOfMine();

    assertThrows(
        StudentException.class, () -> attachmentService.listForStudent(classmate.getId()));
    assertThrows(
        StudentException.class, () -> attachmentService.contentBytes(classmatePhoto.getId()));
    assertThrows(
        StudentException.class, () -> attachmentService.contentBytes(classmateAadhaar.getId()));
    assertThrows(
        StudentException.class, () -> attachmentService.require(classmateAadhaar.getId()));
  }

  @Test
  void parentCannotListOrDownloadAnotherChildsDocuments() {
    actAsParentOfMine();

    assertThrows(StudentException.class, () -> documentService.listForStudent(classmate.getId()));
    assertThrows(
        StudentException.class, () -> documentService.pdfBytes(classmateBonafide.getId()));
  }

  @SuppressWarnings("unchecked")
  @Test
  void signedPhotoUrlsSkipOtherChildrenForParent() {
    actAsParentOfMine();

    Map<String, Object> out =
        attachmentService.signedPhotoUrls(
            List.of(
                myPhoto.getId().toString(),
                classmatePhoto.getId().toString(),
                classmateAadhaar.getId().toString()));

    Map<String, String> urls = (Map<String, String>) out.get("urls");
    assertEquals(1, urls.size());
    assertTrue(urls.containsKey(myPhoto.getId().toString()));
  }

  @Test
  void expiringDocumentsAreLimitedToParentsChild() {
    actAsParentOfMine();

    List<Map<String, Object>> rows = documentService.expiring();

    assertEquals(1, rows.size());
    assertEquals("ADM-1", rows.get(0).get("admissionNo"));
  }

  @Test
  void teacherSeesPhotosButNeverKycOrIssuedDocuments() {
    actAs(
        "TEACHER",
        AccessScope.of(
            "TEACHER",
            List.of(),
            List.of(),
            List.of("8-a")));
    List<Map<String, Object>> visible = attachmentService.listForStudent(mine.getId());

    assertEquals(1, visible.size());
    assertEquals("STUDENT_PHOTO", visible.get(0).get("attachmentType"));
    assertThrows(
        StudentException.class, () -> attachmentService.contentBytes(myAadhaar.getId()));
    assertArrayEquals(JPEG, attachmentService.contentBytes(myPhoto.getId()));
    assertThrows(StudentException.class, () -> documentService.listForStudent(mine.getId()));
    assertThrows(StudentException.class, () -> documentService.pdfBytes(myBonafide.getId()));
    assertTrue(documentService.expiring().isEmpty());
  }

  @Test
  void studentPersonaAndUnlinkedParentAreDeniedEverything() {
    actAs("STUDENT", AccessScope.empty("STUDENT"));
    assertThrows(StudentException.class, () -> attachmentService.listForStudent(mine.getId()));
    assertThrows(
        StudentException.class, () -> attachmentService.contentBytes(myPhoto.getId()));
    assertThrows(StudentException.class, () -> documentService.pdfBytes(myBonafide.getId()));

    actAs("PARENT", AccessScope.empty("PARENT"));
    assertThrows(StudentException.class, () -> attachmentService.listForStudent(mine.getId()));
    assertThrows(StudentException.class, () -> documentService.listForStudent(mine.getId()));
    assertTrue(documentService.expiring().isEmpty());
  }

  @Test
  void campusStaffKeepFullAccess() {
    actAs("ACCOUNTANT", AccessScope.elevated());

    assertEquals(2, attachmentService.listForStudent(classmate.getId()).size());
    assertArrayEquals(JPEG, attachmentService.contentBytes(classmateAadhaar.getId()));
    assertEquals(1, documentService.listForStudent(classmate.getId()).size());
    assertArrayEquals(PDF, documentService.pdfBytes(classmateBonafide.getId()));
    assertEquals(2, documentService.expiring().size());
  }
}
