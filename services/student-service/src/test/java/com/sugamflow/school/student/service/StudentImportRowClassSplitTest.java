package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.config.StudentProperties;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.sheet.StudentSheetCatalog;
import com.sugamflow.school.student.web.StudentException;
import java.time.Instant;
import java.util.ArrayList;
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
class StudentImportRowClassSplitTest {

  private static final String ORG = "demo-school";

  @Mock private StudentRecordRepository repository;
  @Mock private com.sugamflow.school.student.persistence.repo.StudentFieldAuditRepository fieldAuditRepository;
  @Mock private ConfigEngineClient engines;
  @Mock private RelationshipAccessService relationshipAccess;
  @Mock private com.sugamflow.school.student.integration.DomainSnapshotClient domainSnapshots;

  private StudentRecordService service;

  @BeforeEach
  void setUp() {
    service =
        new StudentRecordService(
            repository,
            fieldAuditRepository,
            engines,
            new StudentProperties(),
            relationshipAccess,
            domainSnapshots,
            null);
    when(relationshipAccess.resolve(any())).thenReturn(AccessScope.elevated());
    TenantContext.set(new TenantScope(ORG, "main", "2025-26", "user-1", "SHOP_OWNER"));
    when(engines.isFeatureEnabled(any(), eq(StudentRecordService.FEATURE_STUDENT_MASTER)))
        .thenReturn(true);
    when(engines.getModuleSettings(any(), any())).thenReturn(Map.of());
    when(engines.getForm(any(), any())).thenReturn(form());
    when(repository.save(any(StudentRecordEntity.class))).thenAnswer(call -> call.getArgument(0));
  }

  @AfterEach
  void cleanup() {
    TenantContext.clear();
  }

  private static Map<String, Object> field(String key, String label, boolean mandatory) {
    Map<String, Object> field = new LinkedHashMap<>();
    field.put("key", key);
    field.put("label", label);
    field.put("mandatory", mandatory);
    return field;
  }

  private static Map<String, Object> form() {
    Map<String, Object> section = new LinkedHashMap<>();
    section.put(
        "fields",
        List.of(
            field("fullName", "Full Name", true),
            field("classGrade", "Grade", true),
            field("sectionLetter", "Section", true),
            field("classApplied", "Class", false),
            field("mobile", "Mobile", true)));
    Map<String, Object> form = new LinkedHashMap<>();
    form.put("sections", List.of(section));
    return form;
  }

  private static Map<String, Object> row(String admissionNo, String classValue) {
    Map<String, Object> mapped = new LinkedHashMap<>();
    mapped.put("admissionNo", admissionNo);
    mapped.put("fullName", "Import Test");
    mapped.put("classApplied", classValue);
    mapped.put("mobile", "9000000099");
    return mapped;
  }

  @Test
  void createImportFillsGradeAndSectionFromCombinedClass() {
    Map<String, Object> result =
        service.importRow(row("ADM-IMP-1", "Grade 2-A"), StudentSheetCatalog.MODE_CREATE);

    assertEquals("CREATED", result.get("outcome"));
    ArgumentCaptor<StudentRecordEntity> saved = ArgumentCaptor.forClass(StudentRecordEntity.class);
    verify(repository).save(saved.capture());
    Map<String, Object> answers = saved.getValue().getAnswers();
    assertEquals("2", answers.get("classGrade"));
    assertEquals("A", answers.get("sectionLetter"));
    assertEquals("Grade 2-A", answers.get("classApplied"));
  }

  @Test
  void createImportStillRejectsRowWhenClassCannotBeSplit() {
    StudentException ex =
        assertThrows(
            StudentException.class,
            () ->
                service.importRow(
                    row("ADM-IMP-2", "Nursery / Wing #3"), StudentSheetCatalog.MODE_CREATE));
    assertEquals("Mandatory field missing: Grade", ex.getMessage());
  }

  @Test
  void createImportKeepsExplicitGradeAndSection() {
    Map<String, Object> mapped = row("ADM-IMP-3", "Grade 2-A");
    mapped.put("classGrade", "7");
    mapped.put("sectionLetter", "D");

    service.importRow(mapped, StudentSheetCatalog.MODE_CREATE);

    ArgumentCaptor<StudentRecordEntity> saved = ArgumentCaptor.forClass(StudentRecordEntity.class);
    verify(repository).save(saved.capture());
    assertEquals("7", saved.getValue().getAnswers().get("classGrade"));
    assertEquals("D", saved.getValue().getAnswers().get("sectionLetter"));
  }

  @Test
  void updateImportFillsGradeAndSectionFromCombinedClass() {
    StudentRecordEntity existing = new StudentRecordEntity();
    existing.setId(UUID.randomUUID());
    existing.setOrganizationId(ORG);
    existing.setBranchId("main");
    existing.setAcademicSessionId("2025-26");
    existing.setStatus("ACTIVE");
    existing.setAdmissionNo("ADM-IMP-4");
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("fullName", "Existing Student");
    answers.put("mobile", "9000000011");
    existing.setAnswers(answers);
    existing.setHistory(new ArrayList<>());
    existing.setCreatedAt(Instant.now());
    existing.setUpdatedAt(Instant.now());
    when(repository.findByOrganizationIdAndAdmissionNoIgnoreCaseAndDeletedAtIsNull(
            ORG, "ADM-IMP-4"))
        .thenReturn(Optional.of(existing));

    Map<String, Object> result =
        service.importRow(row("ADM-IMP-4", "Grade 3-B"), StudentSheetCatalog.MODE_UPDATE);

    assertEquals("UPDATED", result.get("outcome"));
    ArgumentCaptor<StudentRecordEntity> saved = ArgumentCaptor.forClass(StudentRecordEntity.class);
    verify(repository).save(saved.capture());
    assertEquals("3", saved.getValue().getAnswers().get("classGrade"));
    assertEquals("B", saved.getValue().getAnswers().get("sectionLetter"));
  }
}
