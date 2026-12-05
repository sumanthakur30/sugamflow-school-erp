package com.sugamflow.school.student.idcard;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.config.StudentProperties;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.integration.StaffClient;
import com.sugamflow.school.student.persistence.entity.StudentDocumentEntity;
import com.sugamflow.school.student.persistence.repo.StudentDocumentRepository;
import com.sugamflow.school.student.service.CertificateNumberSeriesService;
import com.sugamflow.school.student.service.StudentDocumentService;
import com.sugamflow.school.student.web.StudentDocumentController;
import com.sugamflow.school.student.web.StudentException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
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
class StaffIdCardServiceTest {

  private static final TenantScope ADMIN =
      new TenantScope("org-a", "main", "2025-26", "admin-a", "ADMIN");

  @Mock private StudentDocumentRepository documents;
  @Mock private StaffClient staffClient;
  @Mock private ConfigEngineClient engines;
  @Mock private CertificateNumberSeriesService numberSeries;
  @Mock private StudentDocumentService studentDocuments;

  private StaffIdCardService service;
  private StudentDocumentController controller;

  @BeforeEach
  void setUp() {
    StudentProperties props = new StudentProperties();
    props.getIntegrations().setPublicUiBaseUrl("https://school.example");
    service = new StaffIdCardService(documents, staffClient, engines, props, numberSeries);
    controller = new StudentDocumentController(studentDocuments, service);
    when(documents.save(any(StudentDocumentEntity.class)))
        .thenAnswer(
            inv -> {
              StudentDocumentEntity e = inv.getArgument(0);
              if (e.getId() == null) {
                e.setId(UUID.randomUUID());
              }
              return e;
            });
    when(numberSeries.allocateForDocumentType(StudentDocumentService.TYPE_ID_CARD))
        .thenReturn("ID-2025-26-0100");
    when(engines.renderReport(any(), anyString(), any()))
        .thenReturn(
            Map.of(
                "contentBase64",
                "cGRm",
                "contentType",
                "application/pdf",
                "fileName",
                "staff_id_card.pdf",
                "byteLength",
                3));
    TenantContext.set(ADMIN);
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void issueStaffIdCardPersistsSubjectStaffAndVerifyMeta() {
    UUID staffId = UUID.randomUUID();
    stubStaff(staffId, "EMP-42", "Anita Rao", "Teacher", "Science", "ACTIVE");

    Map<String, Object> issued = service.issue(staffId, Map.of());

    assertEquals("ID_CARD", issued.get("documentType"));
    assertEquals(StaffIdCardService.SUBJECT_STAFF, issued.get("subjectType"));
    assertEquals(staffId.toString(), issued.get("staffId"));
    assertEquals("EMP-42", issued.get("employeeNo"));
    assertEquals("Anita Rao", issued.get("staffName"));
    assertEquals("ISSUED", issued.get("status"));
    assertNotNull(issued.get("verifyUrl"));
    assertTrue(String.valueOf(issued.get("verifyUrl")).contains("/verify/document/"));

    ArgumentCaptor<StudentDocumentEntity> cap = ArgumentCaptor.forClass(StudentDocumentEntity.class);
    verify(documents).save(cap.capture());
    StudentDocumentEntity saved = cap.getValue();
    assertNull(saved.getStudentId());
    assertEquals(StaffIdCardService.SUBJECT_STAFF, saved.getSubjectType());
    assertEquals(staffId, saved.getSubjectId());
    assertEquals("EMP-42", saved.getAdmissionNo());
    assertEquals(StaffIdCardService.DEFAULT_TEMPLATE, saved.getTemplateKey());
    verify(engines).renderReport(any(), eq("staff_id_card"), any());
    verify(numberSeries).allocateForDocumentType("ID_CARD");
  }

  @Test
  void deletedStaffCannotBeIssued() {
    UUID staffId = UUID.randomUUID();
    stubStaff(staffId, "EMP-X", "Gone", "Teacher", "Science", "DELETED");
    StudentException ex =
        assertThrows(StudentException.class, () -> service.issue(staffId, Map.of()));
    assertEquals("VALIDATION", ex.getCode());
    verify(documents, never()).save(any());
  }

  @Test
  void bulkIssueByStaffGroupResolvesDirectory() {
    UUID a = UUID.randomUUID();
    UUID b = UUID.randomUUID();
    when(staffClient.searchDirectory(any(), eq("TEACHER"), eq("ACTIVE"), any(Integer.class)))
        .thenReturn(List.of(Map.of("id", a.toString()), Map.of("id", b.toString())));
    stubStaff(a, "EMP-A", "A", "Teacher", "Math", "ACTIVE");
    stubStaff(b, "EMP-B", "B", "Teacher", "English", "ACTIVE");

    Map<String, Object> result =
        controller.bulkIssueStaff(Map.of("staffGroup", "TEACHER")).data();

    assertEquals(2, result.get("requested"));
    assertEquals(2, result.get("issuedCount"));
    assertEquals(0, result.get("failureCount"));
    assertEquals(StaffIdCardService.SUBJECT_STAFF, result.get("subjectType"));
    verify(documents, times(2)).save(any(StudentDocumentEntity.class));
  }

  private void stubStaff(
      UUID id, String empNo, String name, String designation, String dept, String status) {
    Map<String, Object> staff = new LinkedHashMap<>();
    staff.put("id", id.toString());
    staff.put("employeeNo", empNo);
    staff.put("fullName", name);
    staff.put("designation", designation);
    staff.put("department", dept);
    staff.put("status", status);
    staff.put(
        "answers",
        Map.of(
            "fullName", name,
            "designation", designation,
            "department", dept,
            "employeeNo", empNo));
    when(staffClient.getStaff(any(), eq(id.toString()))).thenReturn(staff);
  }
}
