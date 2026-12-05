package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.config.StudentProperties;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.StudentDocumentEntity;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.repo.StudentAttachmentRepository;
import com.sugamflow.school.student.persistence.repo.StudentDocumentRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.service.StudentDocumentService.BulkIssuePlan;
import com.sugamflow.school.student.web.StudentDocumentController;
import com.sugamflow.school.student.web.StudentException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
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

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class StudentDocumentBulkIssueTest {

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
  private StudentDocumentController controller;

  @BeforeEach
  void setUp() {
    StudentVaultAccess vault = new StudentVaultAccess(relationshipAccess);
    when(relationshipAccess.resolve(any())).thenReturn(AccessScope.elevated());
    StudentProperties props = new StudentProperties();
    props.getIntegrations().setPublicUiBaseUrl("https://school.example");
    service =
        new StudentDocumentService(
            documents, students, attachments, engines, props, vault, numberSeries);
    controller = new StudentDocumentController(service, null);
    when(documents.save(any(StudentDocumentEntity.class)))
        .thenAnswer(
            inv -> {
              StudentDocumentEntity e = inv.getArgument(0);
              if (e.getId() == null) {
                e.setId(UUID.randomUUID());
              }
              return e;
            });
    when(numberSeries.allocateForDocumentType(anyString())).thenReturn("BNF-2025-26-0001");
    when(engines.renderReport(any(), anyString(), any()))
        .thenReturn(
            Map.of(
                "contentBase64",
                "cGRm",
                "contentType",
                "application/pdf",
                "fileName",
                "bonafide.pdf",
                "byteLength",
                3));
    TenantContext.set(ADMIN);
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void beginBulkIssueRejectsOverCap() {
    List<String> ids = new ArrayList<>();
    for (int i = 0; i < StudentDocumentService.MAX_BULK_ISSUE + 1; i++) {
      ids.add(UUID.randomUUID().toString());
    }
    StudentException ex =
        assertThrows(
            StudentException.class,
            () ->
                service.beginBulkIssue(
                    Map.of("type", "BONAFIDE", "studentIds", ids)));
    assertEquals("VALIDATION", ex.getCode());
    assertTrue(ex.getMessage().contains(String.valueOf(StudentDocumentService.MAX_BULK_ISSUE)));
  }

  @Test
  void beginBulkIssueRequiresManageCertificates() {
    TenantContext.set(TEACHER);
    StudentException ex =
        assertThrows(
            StudentException.class,
            () ->
                service.beginBulkIssue(
                    Map.of(
                        "type",
                        "BONAFIDE",
                        "studentIds",
                        List.of(UUID.randomUUID().toString()))));
    assertEquals("FORBIDDEN", ex.getCode());
  }

  @Test
  void bulkIssueSurfacesPartialFailuresAndKeepsSuccesses() {
    UUID okId = UUID.randomUUID();
    UUID missingId = UUID.randomUUID();
    stubStudent(okId, "ADM-OK", "Riya");
    when(students.findByIdAndOrganizationId(eq(missingId), eq("org-a")))
        .thenReturn(Optional.empty());

    Map<String, Object> result =
        controller
            .bulkIssue(
                Map.of(
                    "type",
                    "BONAFIDE",
                    "studentIds",
                    List.of(okId.toString(), missingId.toString())))
            .data();

    assertEquals(2, result.get("requested"));
    assertEquals(1, result.get("issuedCount"));
    assertEquals(1, result.get("failureCount"));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> issued = (List<Map<String, Object>>) result.get("issued");
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> failures = (List<Map<String, Object>>) result.get("failures");
    assertEquals(1, issued.size());
    assertEquals("BONAFIDE", issued.get(0).get("documentType"));
    assertEquals(missingId.toString(), failures.get(0).get("studentId"));
    assertEquals("NOT_FOUND", failures.get(0).get("code"));
    verify(documents, times(1)).save(any(StudentDocumentEntity.class));
  }

  @Test
  void bulkIssueAtCapIsAllowed() {
    List<String> ids = new ArrayList<>();
    for (int i = 0; i < StudentDocumentService.MAX_BULK_ISSUE; i++) {
      UUID id = UUID.randomUUID();
      ids.add(id.toString());
      stubStudent(id, "ADM-" + i, "Student " + i);
    }
    BulkIssuePlan plan =
        service.beginBulkIssue(Map.of("type", "ID_CARD", "studentIds", ids));
    assertEquals(StudentDocumentService.MAX_BULK_ISSUE, plan.studentIds().size());
    assertEquals("id_card", plan.templateKey());
  }

  @Test
  void teacherWithPermissionCanPlanBulk() {
    TenantContext.set(
        new TenantScope(
            "org-a",
            "main",
            "2025-26",
            "t1",
            "TEACHER",
            Set.of(SchoolPermissions.MANAGE_CERTIFICATES)));
    BulkIssuePlan plan =
        service.beginBulkIssue(
            Map.of(
                "type",
                "CHARACTER_CERTIFICATE",
                "studentIds",
                List.of(UUID.randomUUID().toString())));
    assertEquals("CHARACTER_CERTIFICATE", plan.type());
    verify(numberSeries, never()).allocateForDocumentType(anyString());
  }

  private void stubStudent(UUID id, String admission, String name) {
    StudentRecordEntity student = new StudentRecordEntity();
    student.setId(id);
    student.setOrganizationId("org-a");
    student.setBranchId("main");
    student.setAdmissionNo(admission);
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("fullName", name);
    answers.put("classSection", "Grade 8 - A");
    student.setAnswers(answers);
    when(students.findByIdAndOrganizationId(eq(id), eq("org-a"))).thenReturn(Optional.of(student));
  }
}
