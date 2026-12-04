package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.StudentAttachmentEntity;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.repo.StudentAttachmentRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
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
class StudentAttachmentSignedUrlTest {

  private static final String ORG = "demo-school";
  private static final Instant NOW = Instant.parse("2026-12-04T05:00:00Z");
  private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x01};

  @Mock private StudentAttachmentRepository attachments;
  @Mock private StudentRecordRepository students;
  @Mock private ConfigEngineClient engines;
  @Mock private RelationshipAccessService relationshipAccess;

  private AttachmentUrlSigner signer;
  private StudentAttachmentService service;

  @BeforeEach
  void setUp() {
    signer = new AttachmentUrlSigner("test-secret", 900, Clock.fixed(NOW, ZoneOffset.UTC));
    when(relationshipAccess.resolve(any())).thenReturn(AccessScope.elevated());
    service =
        new StudentAttachmentService(
            attachments, students, engines, signer, new StudentVaultAccess(relationshipAccess));
  }

  @AfterEach
  void clear() {
    TenantContext.clear();
  }

  private static StudentRecordEntity student(String branch) {
    StudentRecordEntity s = new StudentRecordEntity();
    s.setId(UUID.randomUUID());
    s.setOrganizationId(ORG);
    s.setBranchId(branch);
    return s;
  }

  private static StudentAttachmentEntity attachment(StudentRecordEntity s, String type, String org) {
    StudentAttachmentEntity a = new StudentAttachmentEntity();
    a.setId(UUID.randomUUID());
    a.setOrganizationId(org);
    a.setStudentId(s.getId());
    a.setAttachmentType(type);
    a.setContentType("image/jpeg");
    a.setContentBase64(Base64.getEncoder().encodeToString(JPEG));
    return a;
  }

  @Test
  @SuppressWarnings("unchecked")
  void signsOnlyPhotosInCallersOrgAndCampus() {
    TenantContext.set(new TenantScope(ORG, "main", "2025-26", "teacher1", "TEACHER"));
    StudentRecordEntity main = student("main");
    StudentRecordEntity north = student("north");
    StudentAttachmentEntity photo = attachment(main, "STUDENT_PHOTO", ORG);
    StudentAttachmentEntity aadhaar = attachment(main, "AADHAAR_COPY", ORG);
    StudentAttachmentEntity otherCampus = attachment(north, "STUDENT_PHOTO", ORG);
    StudentAttachmentEntity otherOrg = attachment(main, "STUDENT_PHOTO", "HCP-01");
    when(attachments.findAllById(any())).thenReturn(List.of(photo, aadhaar, otherCampus, otherOrg));
    when(students.findAllById(any())).thenReturn(List.of(main, north));

    Map<String, Object> out =
        service.signedPhotoUrls(
            List.of(
                "/api/student/attachments/" + photo.getId() + "/content",
                aadhaar.getId().toString(),
                otherCampus.getId().toString(),
                otherOrg.getId().toString(),
                "not-a-uuid"));

    Map<String, String> urls = (Map<String, String>) out.get("urls");
    assertEquals(1, urls.size());
    assertTrue(urls.get(photo.getId().toString()).startsWith("/api/student/public/attachments/"));
    assertTrue((Long) out.get("expiresAt") > NOW.getEpochSecond());
  }

  @Test
  void signedContentServesBytesWithoutTenantContext() {
    StudentAttachmentEntity photo = attachment(student("main"), "STUDENT_PHOTO", ORG);
    when(attachments.findByIdAndOrganizationId(photo.getId(), ORG)).thenReturn(Optional.of(photo));
    AttachmentUrlSigner.SignedUrl signed = signer.sign(photo.getId(), ORG);
    String sig = signed.url().substring(signed.url().indexOf("&sig=") + 5);

    var content =
        service.signedPhotoContent(photo.getId(), ORG, signed.expiresAtEpochSeconds(), sig);

    assertTrue(content.isPresent());
    assertArrayEquals(JPEG, content.get().bytes());
    assertTrue(content.get().cacheSeconds() > 0);
  }

  @Test
  void invalidSignatureNeverTouchesStorage() {
    UUID id = UUID.randomUUID();
    assertTrue(service.signedPhotoContent(id, ORG, NOW.getEpochSecond() + 600, "forged").isEmpty());
    verify(attachments, never()).findByIdAndOrganizationId(eq(id), anyString());
  }

  @Test
  void signedLinkNeverServesNonPhotoDocuments() {
    StudentAttachmentEntity doc = attachment(student("main"), "AADHAAR_COPY", ORG);
    when(attachments.findByIdAndOrganizationId(doc.getId(), ORG)).thenReturn(Optional.of(doc));
    AttachmentUrlSigner.SignedUrl signed = signer.sign(doc.getId(), ORG);
    String sig = signed.url().substring(signed.url().indexOf("&sig=") + 5);
    assertTrue(
        service.signedPhotoContent(doc.getId(), ORG, signed.expiresAtEpochSeconds(), sig).isEmpty());
  }
}
