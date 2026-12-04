package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.config.StudentProperties;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.web.StudentException;
import java.time.Instant;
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
class StudentRecordServiceParentScopeTest {

  private static final String ORG = "NAT-01";

  @Mock private StudentRecordRepository repository;
  @Mock private com.sugamflow.school.student.persistence.repo.StudentFieldAuditRepository fieldAuditRepository;
  @Mock private ConfigEngineClient engines;
  @Mock private RelationshipAccessService relationshipAccess;
  @Mock private com.sugamflow.school.student.integration.DomainSnapshotClient domainSnapshots;

  private StudentRecordService service;
  private StudentRecordEntity mine;
  private StudentRecordEntity classmate;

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
    TenantContext.set(new TenantScope(ORG, "main", "2025-26", "parent-9876543210", "PARENT"));
    when(engines.isFeatureEnabled(any(), eq(StudentRecordService.FEATURE_STUDENT_MASTER)))
        .thenReturn(true);
    mine = student("ADM-1", Map.of("classSection", "8-A", "siblingAdmissionNos", List.of("ADM-1", "ADM-2")));
    classmate = student("ADM-2", Map.of("classSection", "8-A"));
    when(relationshipAccess.resolve(any()))
        .thenReturn(
            AccessScope.of("PARENT", List.of(mine.getId().toString()), List.of("ADM-1"), List.of("8-a")));
    when(repository.findByIdAndOrganizationId(mine.getId(), ORG)).thenReturn(Optional.of(mine));
    when(repository.findByIdAndOrganizationId(classmate.getId(), ORG)).thenReturn(Optional.of(classmate));
    when(repository.findByOrganizationIdAndAdmissionNoIgnoreCaseAndDeletedAtIsNull(ORG, "ADM-1"))
        .thenReturn(Optional.of(mine));
    when(repository.findByOrganizationIdAndAdmissionNoIgnoreCaseAndDeletedAtIsNull(ORG, "ADM-2"))
        .thenReturn(Optional.of(classmate));
  }

  @AfterEach
  void cleanup() {
    TenantContext.clear();
  }

  private static StudentRecordEntity student(String admissionNo, Map<String, Object> answers) {
    StudentRecordEntity e = new StudentRecordEntity();
    e.setId(UUID.randomUUID());
    e.setOrganizationId(ORG);
    e.setBranchId("main");
    e.setAcademicSessionId("2025-26");
    e.setStatus("ACTIVE");
    e.setAdmissionNo(admissionNo);
    e.setAnswers(new java.util.LinkedHashMap<>(answers));
    e.setHistory(List.of());
    e.setCreatedAt(Instant.now());
    e.setUpdatedAt(Instant.now());
    return e;
  }

  @Test
  void parentListExcludesClassmates() {
    when(repository.findByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
            ORG, "main", "2025-26"))
        .thenReturn(List.of(mine, classmate));

    var page = service.list(0, 50);

    assertEquals(1, page.items().size());
    assertEquals("ADM-1", page.items().get(0).get("admissionNo"));
  }

  @Test
  void parentCannotOpenClassmateById() {
    assertThrows(StudentException.class, () -> service.get(classmate.getId()));
    assertEquals("ADM-1", service.get(mine.getId()).get("admissionNo"));
  }

  @Test
  void householdLookupRejectsAnotherFamilysAdmissionNo() {
    assertThrows(StudentException.class, () -> service.listHousehold("ADM-2"));
  }

  @Test
  void householdLookupHidesUnlinkedSiblings() {
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> students =
        (List<Map<String, Object>>) service.listHousehold("ADM-1").get("students");

    assertEquals(1, students.size());
    assertEquals("ADM-1", students.get(0).get("admissionNo"));
  }

  @Test
  void apaarConsentRejectsAnotherFamilysChild() {
    assertThrows(
        StudentException.class,
        () -> service.recordApaarConsent(classmate.getId(), Map.of("apaarConsent", "CONSENTED")));
    verify(repository, never()).save(classmate);
  }
}
