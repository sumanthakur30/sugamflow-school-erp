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
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.config.StudentProperties;
import com.sugamflow.school.student.idcard.IdCardIssueGuard;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.StudentDocumentEntity;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.repo.StudentAttachmentRepository;
import com.sugamflow.school.student.persistence.repo.StudentDocumentRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.web.StudentDocumentController;
import com.sugamflow.school.student.web.StudentException;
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

/** IC-4: DISABLE_ID_CARD blocks issue + bulk; cleared fees allow issue. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class StudentDocumentIdCardIssueGuardTest {

  private static final TenantScope ADMIN =
      new TenantScope("org-a", "main", "2025-26", "admin-a", "ADMIN");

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
    when(numberSeries.allocateForDocumentType(anyString())).thenReturn("ID-2025-26-0001");
    when(engines.renderReport(any(), anyString(), any()))
        .thenReturn(
            Map.of(
                "contentBase64",
                "cGRm",
                "contentType",
                "application/pdf",
                "fileName",
                "id_card.pdf",
                "byteLength",
                3));
    when(engines.getModuleSettings(any(), anyString())).thenReturn(Map.of());
    when(engines.getForm(any(), anyString())).thenReturn(Map.of());
    TenantContext.set(ADMIN);
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void issueIdCardBlockedByDisableRule() {
    UUID id = UUID.randomUUID();
    stubStudent(id, "ADM-BLOCK", "Blocked Student");
    when(engines.evaluateRules(any(), any()))
        .thenReturn(List.of(IdCardIssueGuard.ACTION_DISABLE_ID_CARD));

    StudentException ex =
        assertThrows(
            StudentException.class,
            () ->
                service.issue(
                    id,
                    Map.of(
                        "type",
                        "ID_CARD",
                        "clearanceOverrides",
                        Map.of(
                            "fees",
                            Map.of("pendingDays", 120, "pendingAmount", 2500, "hasDues", true)))));

    assertEquals(IdCardIssueGuard.ACTION_DISABLE_ID_CARD, ex.getCode());
    assertTrue(ex.getMessage().toLowerCase().contains("cannot issue id card"));
    verify(numberSeries, never()).allocateForDocumentType(anyString());
    verify(engines, never()).renderReport(any(), anyString(), any());
    verify(documents, never()).save(any());
  }

  @Test
  void issueIdCardAllowedWhenRulesClear() {
    UUID id = UUID.randomUUID();
    stubStudent(id, "ADM-OK", "Ok Student");
    when(engines.evaluateRules(any(), any())).thenReturn(List.of());

    Map<String, Object> issued =
        service.issue(
            id,
            Map.of(
                "type",
                "ID_CARD",
                "clearanceOverrides",
                Map.of(
                    "fees", Map.of("pendingDays", 5, "pendingAmount", 0, "hasDues", false))));

    assertEquals("ID_CARD", issued.get("documentType"));
    assertEquals("ISSUED", issued.get("status"));
    verify(numberSeries, times(1)).allocateForDocumentType("ID_CARD");
    verify(engines, times(1)).renderReport(any(), eq("id_card"), any());
    verify(documents, times(1)).save(any(StudentDocumentEntity.class));
  }

  @Test
  void bonafideIssueSkipsIdCardGuard() {
    UUID id = UUID.randomUUID();
    stubStudent(id, "ADM-BNF", "Cert Student");
    when(numberSeries.allocateForDocumentType("BONAFIDE")).thenReturn("BNF-2025-26-0001");

    Map<String, Object> issued = service.issue(id, Map.of("type", "BONAFIDE"));

    assertEquals("BONAFIDE", issued.get("documentType"));
    verify(engines, never()).evaluateRules(any(), any());
    verify(engines, never()).getFeeClearance(any(), any());
  }

  @Test
  void bulkIssueSurfacesDisableIdCardFailureForOverdueOnly() {
    UUID blocked = UUID.randomUUID();
    UUID ok = UUID.randomUUID();
    stubStudent(blocked, "ADM-BLOCK", "Blocked");
    stubStudent(ok, "ADM-OK", "Allowed");
    when(engines.isFeatureEnabled(any(), eq("FEATURE_FEE"))).thenReturn(true);
    when(engines.getFeeClearance(any(), eq("ADM-BLOCK")))
        .thenReturn(Map.of("pendingDays", 120, "pendingAmount", 1000, "hasDues", true));
    when(engines.getFeeClearance(any(), eq("ADM-OK")))
        .thenReturn(Map.of("pendingDays", 5, "pendingAmount", 0, "hasDues", false));
    when(engines.evaluateRules(any(), any()))
        .thenAnswer(
            inv -> {
              @SuppressWarnings("unchecked")
              Map<String, Object> ctx = inv.getArgument(1);
              @SuppressWarnings("unchecked")
              Map<String, Object> fees = (Map<String, Object>) ctx.get("fees");
              Object days = fees == null ? null : fees.get("pendingDays");
              if (days instanceof Number n && n.intValue() > 90) {
                return List.of(IdCardIssueGuard.ACTION_DISABLE_ID_CARD);
              }
              return List.of();
            });

    Map<String, Object> result =
        controller
            .bulkIssue(
                Map.of(
                    "type",
                    "ID_CARD",
                    "studentIds",
                    List.of(blocked.toString(), ok.toString())))
            .data();

    assertEquals(2, result.get("requested"));
    assertEquals(1, result.get("issuedCount"));
    assertEquals(1, result.get("failureCount"));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> failures = (List<Map<String, Object>>) result.get("failures");
    assertEquals(blocked.toString(), failures.get(0).get("studentId"));
    assertEquals(IdCardIssueGuard.ACTION_DISABLE_ID_CARD, failures.get(0).get("code"));
    verify(documents, times(1)).save(any(StudentDocumentEntity.class));
  }

  @Test
  void bulkIssueAllowsWhenFeesClear() {
    UUID a = UUID.randomUUID();
    UUID b = UUID.randomUUID();
    stubStudent(a, "ADM-A", "A");
    stubStudent(b, "ADM-B", "B");
    when(engines.evaluateRules(any(), any())).thenReturn(List.of());

    Map<String, Object> result =
        controller
            .bulkIssue(
                Map.of(
                    "type",
                    "ID_CARD",
                    "studentIds",
                    List.of(a.toString(), b.toString()),
                    "clearanceOverrides",
                    Map.of(
                        "fees", Map.of("pendingDays", 0, "pendingAmount", 0, "hasDues", false))))
            .data();

    assertEquals(2, result.get("issuedCount"));
    assertEquals(0, result.get("failureCount"));
    verify(documents, times(2)).save(any(StudentDocumentEntity.class));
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
