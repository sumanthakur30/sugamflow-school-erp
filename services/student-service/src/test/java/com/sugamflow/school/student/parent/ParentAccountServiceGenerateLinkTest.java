package com.sugamflow.school.student.parent;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.AcademicClient;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.integration.StaffClient;
import com.sugamflow.school.student.persistence.entity.AppUserEntity;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.repo.AppUserRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.service.AppUserService;
import com.sugamflow.school.student.service.RelationshipAccessService;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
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

/**
 * SPM-4: after generate (dryRun=false) guardians are stamped so RelationshipAccessService can
 * resolve parent → children.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ParentAccountServiceGenerateLinkTest {

  private static final String ORG = "NAT-01";

  @Mock private StudentRecordRepository students;
  @Mock private AppUserRepository appUsers;
  @Mock private AppUserService appUserService;
  @Mock private ConfigEngineClient engines;
  @Mock private StaffClient staffClient;
  @Mock private AcademicClient academicClient;

  private ParentAccountService service;
  private RelationshipAccessService relationships;

  @BeforeEach
  void setUp() {
    service = new ParentAccountService(students, appUsers, appUserService, engines);
    relationships = new RelationshipAccessService(students, staffClient, academicClient, appUsers);
    TenantContext.set(new TenantScope(ORG, "main", "2025-26", "admin", "ADMIN"));
    when(engines.isFeatureEnabled(any(), eq("FEATURE_STUDENT_MASTER"))).thenReturn(true);
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void generateStampsGuardiansSoParentPortalResolvesChildren() {
    UUID id1 = UUID.randomUUID();
    UUID id2 = UUID.randomUUID();
    StudentRecordEntity a =
        student(id1, "A-1", "Riya", null, "9876543210", "Mr Rao");
    StudentRecordEntity b =
        student(id2, "A-2", "Amit", null, "9876543210", "Mr Rao");

    when(students.findByIdAndOrganizationId(id1, ORG)).thenReturn(Optional.of(a));
    when(students.findByIdAndOrganizationId(id2, ORG)).thenReturn(Optional.of(b));
    when(students.findByOrganizationIdAndAdmissionNoIgnoreCaseAndDeletedAtIsNull(ORG, "A-1"))
        .thenReturn(Optional.of(a));
    when(students.findByOrganizationIdAndAdmissionNoIgnoreCaseAndDeletedAtIsNull(ORG, "A-2"))
        .thenReturn(Optional.of(b));
    when(appUsers.findByOrganizationIdAndUsernameIgnoreCase(ORG, "parent-9876543210"))
        .thenReturn(Optional.empty());
    when(appUserService.save(any()))
        .thenAnswer(
            inv -> {
              Map<String, Object> body = inv.getArgument(0);
              Map<String, Object> saved = new LinkedHashMap<>(body);
              saved.put("id", UUID.randomUUID().toString());
              return saved;
            });
    when(students.save(any())).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> result =
        service.generate(Map.of("studentIds", List.of(id1.toString(), id2.toString()), "dryRun", false));

    assertEquals(false, result.get("dryRun"));
    assertEquals(1, result.get("created"));
    assertEquals(2, result.get("linked"));
    assertNoPasswordFields(result);
    assertTrue(ParentGuardianLinker.isLinked(a.getAnswers(), "parent-9876543210"));
    assertTrue(ParentGuardianLinker.isLinked(b.getAnswers(), "parent-9876543210"));

    when(students.findByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
            anyString(), anyString(), anyString()))
        .thenReturn(List.of(a, b));

    AccessScope scope =
        relationships.resolve(new TenantScope(ORG, "main", "2025-26", "parent-9876543210", "PARENT"));
    assertEquals(2, scope.studentIds().size());
    assertTrue(scope.allowsStudentId(id1.toString()));
    assertTrue(scope.allowsStudentId(id2.toString()));
    assertTrue(scope.allowsAdmissionNo("A-1"));
    assertTrue(scope.allowsAdmissionNo("A-2"));

    @SuppressWarnings("unchecked")
    ArgumentCaptor<Map<String, Object>> userCaptor = ArgumentCaptor.forClass(Map.class);
    verify(appUserService).save(userCaptor.capture());
    assertEquals("PARENT", userCaptor.getValue().get("roleCode"));
    assertEquals("parent-9876543210", userCaptor.getValue().get("username"));
  }

  @Test
  void dryRunDoesNotStampGuardians() {
    UUID id = UUID.randomUUID();
    StudentRecordEntity a = student(id, "B-1", "Neha", null, "9000000001", null);
    when(students.findByIdAndOrganizationId(id, ORG)).thenReturn(Optional.of(a));
    when(students.findByOrganizationIdAndAdmissionNoIgnoreCaseAndDeletedAtIsNull(ORG, "B-1"))
        .thenReturn(Optional.of(a));
    when(appUsers.findByOrganizationIdAndUsernameIgnoreCase(ORG, "parent-9000000001"))
        .thenReturn(Optional.empty());

    Map<String, Object> result =
        service.generate(Map.of("studentIds", List.of(id.toString()), "dryRun", true));

    assertEquals(true, result.get("dryRun"));
    assertEquals(1, result.get("created"));
    assertEquals(1, result.get("linked")); // would link
    assertFalseLinked(a);
  }

  @Test
  void generateNeverReturnsPlaintextPassword() {
    UUID id = UUID.randomUUID();
    StudentRecordEntity a = student(id, "D-1", "Kabir", null, "9222222222", "Kabir Dad");
    when(students.findByIdAndOrganizationId(id, ORG)).thenReturn(Optional.of(a));
    when(students.findByOrganizationIdAndAdmissionNoIgnoreCaseAndDeletedAtIsNull(ORG, "D-1"))
        .thenReturn(Optional.of(a));
    when(appUsers.findByOrganizationIdAndUsernameIgnoreCase(ORG, "parent-9222222222"))
        .thenReturn(Optional.empty());
    when(appUserService.save(any()))
        .thenAnswer(
            inv -> {
              Map<String, Object> body = inv.getArgument(0);
              Map<String, Object> saved = new LinkedHashMap<>(body);
              saved.put("id", UUID.randomUUID().toString());
              return saved;
            });
    when(students.save(any())).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> result =
        service.generate(Map.of("studentIds", List.of(id.toString()), "dryRun", false));

    assertEquals(1, result.get("created"));
    assertNoPasswordFields(result);
    assertTrue(result.containsKey("accounts"));
  }

  @Test
  void existingParentAccountStillGetsStamped() {
    UUID id = UUID.randomUUID();
    StudentRecordEntity a = student(id, "C-1", "Zoya", null, "9111111111", "Zoya Dad");
    AppUserEntity existing = new AppUserEntity();
    existing.setId(UUID.randomUUID());
    existing.setOrganizationId(ORG);
    existing.setRoleCode("PARENT");
    existing.setUsername("parent-9111111111");
    existing.setSubjectRef("C-1");
    existing.setDisplayName("Zoya Dad");
    existing.setCreatedAt(Instant.now());
    existing.setUpdatedAt(Instant.now());

    when(students.findByIdAndOrganizationId(id, ORG)).thenReturn(Optional.of(a));
    when(students.findByOrganizationIdAndAdmissionNoIgnoreCaseAndDeletedAtIsNull(ORG, "C-1"))
        .thenReturn(Optional.of(a));
    when(appUsers.findByOrganizationIdAndUsernameIgnoreCase(ORG, "parent-9111111111"))
        .thenReturn(Optional.of(existing));
    when(students.save(any())).thenAnswer(inv -> inv.getArgument(0));
    when(appUsers.save(any())).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> result =
        service.generate(Map.of("studentIds", List.of(id.toString()), "dryRun", false));

    assertEquals(1, result.get("existing"));
    assertEquals(1, result.get("linked"));
    assertTrue(ParentGuardianLinker.isLinked(a.getAnswers(), "parent-9111111111"));
  }

  private static void assertFalseLinked(StudentRecordEntity student) {
    assertTrue(
        !ParentGuardianLinker.isLinked(student.getAnswers(), "parent-9000000001"),
        "dry-run must not stamp guardians");
  }

  /** SPM-5 / D11: generate must never return plaintext passwords. */
  private static void assertNoPasswordFields(Map<String, Object> payload) {
    assertTrue(!containsSecretKey(payload), "generate response must not include password fields");
  }

  @SuppressWarnings("unchecked")
  private static boolean containsSecretKey(Object value) {
    if (value instanceof Map<?, ?> map) {
      for (Map.Entry<?, ?> entry : map.entrySet()) {
        String key = String.valueOf(entry.getKey()).toLowerCase(Locale.ROOT);
        if (key.contains("password")) {
          return true;
        }
        if (containsSecretKey(entry.getValue())) {
          return true;
        }
      }
      return false;
    }
    if (value instanceof Iterable<?> iterable) {
      for (Object item : iterable) {
        if (containsSecretKey(item)) {
          return true;
        }
      }
    }
    return false;
  }

  private static StudentRecordEntity student(
      UUID id,
      String admissionNo,
      String name,
      String householdId,
      String mobile,
      String guardianName) {
    StudentRecordEntity e = new StudentRecordEntity();
    e.setId(id);
    e.setOrganizationId(ORG);
    e.setBranchId("main");
    e.setAcademicSessionId("2025-26");
    e.setAdmissionNo(admissionNo);
    e.setFormKey("student_master");
    e.setStatus("ACTIVE");
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("fullName", name);
    if (householdId != null) {
      answers.put("householdId", householdId);
    }
    answers.put("fatherMobile", mobile);
    if (guardianName != null) {
      answers.put("fatherName", guardianName);
    }
    Map<String, Object> guardian = new LinkedHashMap<>();
    guardian.put("fullName", guardianName == null ? "Parent" : guardianName);
    guardian.put("relation", "Father");
    guardian.put("mobile", mobile);
    answers.put("guardians", new ArrayList<>(List.of(guardian)));
    e.setAnswers(answers);
    e.setHistory(new ArrayList<>());
    e.setCreatedAt(Instant.now());
    e.setUpdatedAt(Instant.now());
    return e;
  }
}
