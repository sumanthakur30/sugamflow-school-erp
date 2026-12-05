package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.AcademicClient;
import com.sugamflow.school.student.integration.StaffClient;
import com.sugamflow.school.student.persistence.entity.AppUserEntity;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.repo.AppUserRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class RelationshipAccessServiceTest {

  @Mock private StudentRecordRepository repository;
  @Mock private StaffClient staffClient;
  @Mock private AcademicClient academicClient;
  @Mock private AppUserRepository appUsers;
  @InjectMocks private RelationshipAccessService service;

  private static StudentRecordEntity student(
      String admissionNo, String classApplied, List<Map<String, Object>> guardians) {
    StudentRecordEntity e = new StudentRecordEntity();
    e.setId(UUID.randomUUID());
    e.setOrganizationId("NAT-01");
    e.setBranchId("main");
    e.setAcademicSessionId("2025-26");
    e.setAdmissionNo(admissionNo);
    e.setAnswers(
        Map.of(
            "fullName", "Child",
            "classApplied", classApplied,
            "guardians", guardians));
    e.setHistory(List.of());
    e.setCreatedAt(Instant.now());
    e.setUpdatedAt(Instant.now());
    return e;
  }

  @Test
  void elevatedRolesAreUnrestricted() {
    AccessScope scope =
        service.resolve(new TenantScope("NAT-01", "main", "2025-26", "owner", "SHOP_OWNER"));
    assertFalse(scope.restricted());
  }

  @Test
  void parentSeesOnlyLinkedChildren() {
    StudentRecordEntity mine =
        student(
            "ADM-1",
            "8-A",
            List.of(Map.of("fullName", "Dad", "userId", "parent_NAT-01", "relation", "Father")));
    StudentRecordEntity other =
        student(
            "ADM-2",
            "8-A",
            List.of(Map.of("fullName", "Other", "userId", "someone_else", "relation", "Mother")));
    when(repository.findByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
            any(), any(), any()))
        .thenReturn(List.of(mine, other));

    AccessScope scope =
        service.resolve(new TenantScope("NAT-01", "main", "2025-26", "parent_NAT-01", "PARENT"));

    assertTrue(scope.restricted());
    assertEquals(1, scope.studentIds().size());
    assertTrue(scope.allowsStudentId(mine.getId().toString()));
    assertFalse(scope.allowsStudentId(other.getId().toString()));
    assertTrue(scope.allowsAdmissionNo("ADM-1"));
    assertFalse(scope.allowsAdmissionNo("ADM-2"));
  }

  /** SPM-4: generate stamps username/userId/authUsername — portal must resolve all three. */
  @Test
  void parentSeesChildrenAfterGenerateIdentityStamp() {
    StudentRecordEntity linked =
        student(
            "ADM-10",
            "5-B",
            List.of(
                Map.of(
                    "fullName",
                    "Mr Rao",
                    "relation",
                    "Father",
                    "userId",
                    "parent-9876543210",
                    "username",
                    "parent-9876543210",
                    "authUsername",
                    "parent-9876543210")));
    StudentRecordEntity unlinked =
        student(
            "ADM-11",
            "5-B",
            List.of(Map.of("fullName", "Other", "relation", "Mother", "mobile", "9000000000")));
    when(repository.findByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
            any(), any(), any()))
        .thenReturn(List.of(linked, unlinked));

    AccessScope byUsername =
        service.resolve(new TenantScope("NAT-01", "main", "2025-26", "parent-9876543210", "PARENT"));
    assertEquals(1, byUsername.studentIds().size());
    assertTrue(byUsername.allowsStudentId(linked.getId().toString()));
    assertFalse(byUsername.allowsStudentId(unlinked.getId().toString()));

    AccessScope orgSuffixed =
        service.resolve(
            new TenantScope("NAT-01", "main", "2025-26", "parent-9876543210_NAT-01", "PARENT"));
    assertEquals(1, orgSuffixed.studentIds().size());
    assertTrue(orgSuffixed.allowsAdmissionNo("ADM-10"));
  }

  @Test
  void parentWithoutLinksGetsEmptyScope() {
    when(repository.findByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
            any(), any(), any()))
        .thenReturn(List.of());
    AccessScope scope =
        service.resolve(new TenantScope("NAT-01", "main", "2025-26", "orphan_parent", "PARENT"));
    assertTrue(scope.restricted());
    assertTrue(scope.studentIds().isEmpty());
  }

  @Test
  void teacherSeesAssignedClassOnly() {
    StudentRecordEntity inClass =
        student("ADM-1", "Grade 8-A", List.of());
    StudentRecordEntity outClass =
        student("ADM-2", "Grade 9-B", List.of());
    when(repository.findByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
            any(), any(), any()))
        .thenReturn(List.of(inClass, outClass));
    when(academicClient.teacherClassLabels(any(), anyString())).thenReturn(Set.of());
    when(staffClient.listStaff(any(), anyInt()))
        .thenReturn(
            List.of(
                Map.of(
                    "answers",
                    Map.of(
                        "authUsername", "teacher_NAT-01",
                        "assignedClassSections", "Grade 8-A, Grade 8-B"))));

    AccessScope scope =
        service.resolve(new TenantScope("NAT-01", "main", "2025-26", "teacher_NAT-01", "TEACHER"));

    assertTrue(scope.allowsStudentId(inClass.getId().toString()));
    assertFalse(scope.allowsStudentId(outClass.getId().toString()));
    assertTrue(scope.allowsClassSection("Grade 8-A"));
  }

  @Test
  void teacherSeesAcademicStructureLabels() {
    StudentRecordEntity inClass = student("ADM-1", "8-A", List.of());
    StudentRecordEntity outClass = student("ADM-2", "9-B", List.of());
    when(repository.findByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
            any(), any(), any()))
        .thenReturn(List.of(inClass, outClass));
    when(academicClient.teacherClassLabels(any(), anyString())).thenReturn(Set.of("8-A"));
    when(staffClient.listStaff(any(), anyInt())).thenReturn(List.of());

    AccessScope scope =
        service.resolve(new TenantScope("NAT-01", "main", "2025-26", "teacher_NAT-01", "TEACHER"));

    assertTrue(scope.allowsStudentId(inClass.getId().toString()));
    assertFalse(scope.allowsStudentId(outClass.getId().toString()));
  }

  @Test
  void identityMatchesOnlyOnFullNormalizedIdentity() {
    assertFalse(RelationshipAccessService.identityMatches("ravi_kumar", "ravi_sharma"));
    assertFalse(RelationshipAccessService.identityMatches("ravi_sharma", "ravi_kumar"));
    assertTrue(RelationshipAccessService.identityMatches("ravi_kumar", "ravi_kumar"));
    assertTrue(RelationshipAccessService.identityMatches(" Ravi_Kumar ", "ravi_kumar"));
    assertTrue(RelationshipAccessService.identityMatches("parent-9876543210", "parent-9876543210"));
    assertFalse(RelationshipAccessService.identityMatches("parent-9876543210", "parent-9876543211"));
  }

  @Test
  void identityDoesNotMatchAfterStrippingTheLastUnderscoreSegment() {
    assertFalse(RelationshipAccessService.identityMatches("parent", "parent_NAT-01"));
    assertFalse(RelationshipAccessService.identityMatches("parent_NAT-01", "parent"));
    assertFalse(RelationshipAccessService.identityMatches("ravi_a", "ravi_b"));
    assertFalse(RelationshipAccessService.identityMatches("other", "parent_NAT-01"));
  }

  @Test
  void blankOrMissingIdentitiesNeverMatch() {
    assertFalse(RelationshipAccessService.identityMatches(null, "ravi_kumar"));
    assertFalse(RelationshipAccessService.identityMatches("ravi_kumar", null));
    assertFalse(RelationshipAccessService.identityMatches("", ""));
    assertFalse(RelationshipAccessService.identityMatches("  ", "  "));
  }

  @Test
  void guardianMatchesUsesFullIdentityOnUserIdAuthUsernameAndUsername() {
    Map<String, Object> answers =
        Map.of(
            "guardians",
            List.of(
                Map.of("userId", "ravi_kumar"),
                Map.of("authUsername", "parent-9876543210"),
                Map.of("username", "Meena_Rao")));
    assertTrue(RelationshipAccessService.guardianMatches(answers, "ravi_kumar"));
    assertTrue(RelationshipAccessService.guardianMatches(answers, "parent-9876543210"));
    assertTrue(RelationshipAccessService.guardianMatches(answers, "meena_rao"));
    assertFalse(RelationshipAccessService.guardianMatches(answers, "ravi_sharma"));
    assertFalse(RelationshipAccessService.guardianMatches(answers, "meena_iyer"));
  }

  @Test
  void parentLoginSharingASuffixDoesNotSeeAnotherFamilysChild() {
    StudentRecordEntity kumar =
        student(
            "ADM-1",
            "8-A",
            List.of(Map.of("fullName", "Ravi Kumar", "userId", "ravi_kumar", "relation", "Father")));
    StudentRecordEntity mobile =
        student(
            "ADM-2",
            "8-A",
            List.of(
                Map.of(
                    "fullName", "Mobile Parent", "authUsername", "parent-9876543210", "relation", "Mother")));
    when(repository.findByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
            any(), any(), any()))
        .thenReturn(List.of(kumar, mobile));

    AccessScope sharma =
        service.resolve(new TenantScope("NAT-01", "main", "2025-26", "ravi_sharma", "PARENT"));
    assertTrue(sharma.restricted());
    assertTrue(sharma.studentIds().isEmpty());

    AccessScope exact =
        service.resolve(new TenantScope("NAT-01", "main", "2025-26", "ravi_kumar", "PARENT"));
    assertTrue(exact.allowsAdmissionNo("ADM-1"));
    assertFalse(exact.allowsAdmissionNo("ADM-2"));

    AccessScope generated =
        service.resolve(
            new TenantScope("NAT-01", "main", "2025-26", "parent-9876543210", "PARENT"));
    assertTrue(generated.allowsAdmissionNo("ADM-2"));
    assertFalse(generated.allowsAdmissionNo("ADM-1"));
  }

  private static AppUserEntity appUser(String username, String role, String subjectRef) {
    AppUserEntity u = new AppUserEntity();
    u.setId(UUID.randomUUID());
    u.setOrganizationId("NAT-01");
    u.setUsername(username);
    u.setRoleCode(role);
    u.setSubjectRef(subjectRef);
    return u;
  }

  private StudentRecordEntity linkedStudent(String admissionNo, String classApplied) {
    StudentRecordEntity e = student(admissionNo, classApplied, List.of());
    when(repository.findByOrganizationIdAndAdmissionNoIgnoreCaseAndDeletedAtIsNull("NAT-01", admissionNo))
        .thenReturn(Optional.of(e));
    return e;
  }

  private static TenantScope studentToken(String userId) {
    return new TenantScope("NAT-01", "main", "2025-26", userId, "STUDENT");
  }

  @Test
  void studentSeesOnlyTheRecordLinkedToTheirLogin() {
    StudentRecordEntity own = linkedStudent("ADM-1", "8-A");
    when(appUsers.findByOrganizationIdAndUsernameIgnoreCase("NAT-01", "ADM-1"))
        .thenReturn(Optional.of(appUser("ADM-1", "STUDENT", "ADM-1")));

    AccessScope scope = service.resolve(studentToken("ADM-1"));

    assertTrue(scope.restricted());
    assertEquals("STUDENT", scope.persona());
    assertEquals(Set.of(own.getId().toString()), scope.studentIds());
    assertTrue(scope.allowsAdmissionNo("ADM-1"));
    assertTrue(scope.allowsStudentId(own.getId().toString()));
    assertFalse(scope.allowsAdmissionNo("ADM-2"));
    assertFalse(scope.allowsStudentId(UUID.randomUUID().toString()));
  }

  @Test
  void studentTokenCarriesTheOrganizationScopedUsername() {
    linkedStudent("ADM-1", "8-A");
    when(appUsers.findByOrganizationIdAndUsernameIgnoreCase("NAT-01", "ADM-1"))
        .thenReturn(Optional.of(appUser("ADM-1", "STUDENT", "ADM-1")));

    AccessScope scope = service.resolve(studentToken("ADM-1_NAT-01"));

    assertTrue(scope.allowsAdmissionNo("ADM-1"));
    assertEquals(1, scope.studentIds().size());
  }

  @Test
  void studentWithAnotherStudentsUsernameStaysBlockedFromTheFirstStudent() {
    linkedStudent("ADM-1", "8-A");
    linkedStudent("ADM-2", "8-A");
    when(appUsers.findByOrganizationIdAndUsernameIgnoreCase("NAT-01", "ADM-2"))
        .thenReturn(Optional.of(appUser("ADM-2", "STUDENT", "ADM-2")));

    AccessScope scope = service.resolve(studentToken("ADM-2_NAT-01"));

    assertTrue(scope.allowsAdmissionNo("ADM-2"));
    assertFalse(scope.allowsAdmissionNo("ADM-1"));
  }

  @Test
  void studentLoginWithoutADirectoryRowGetsAnEmptyScope() {
    AccessScope scope = service.resolve(studentToken("ADM-1_NAT-01"));
    assertTrue(scope.restricted());
    assertTrue(scope.studentIds().isEmpty());
    assertTrue(scope.admissionNos().isEmpty());
  }

  @Test
  void onlyTheCallersOwnOrganizationSuffixIsRemoved() {
    linkedStudent("ADM-1", "8-A");
    when(appUsers.findByOrganizationIdAndUsernameIgnoreCase("NAT-01", "ADM-1"))
        .thenReturn(Optional.of(appUser("ADM-1", "STUDENT", "ADM-1")));

    assertTrue(service.resolve(studentToken("ADM-1_OTHER-ORG")).studentIds().isEmpty());
    assertTrue(service.resolve(studentToken("ADM-1_x")).studentIds().isEmpty());
    assertTrue(service.resolve(studentToken("_NAT-01")).studentIds().isEmpty());
  }

  @Test
  void directoryRowsOfOtherRolesDoNotLinkAStudentLogin() {
    linkedStudent("ADM-1", "8-A");
    when(appUsers.findByOrganizationIdAndUsernameIgnoreCase("NAT-01", "shared"))
        .thenReturn(Optional.of(appUser("shared", "PARENT", "ADM-1")));

    assertTrue(service.resolve(studentToken("shared")).studentIds().isEmpty());
  }

  @Test
  void ambiguousOrMissingSubjectRefFailsClosed() {
    linkedStudent("ADM-1", "8-A");
    linkedStudent("ADM-2", "8-A");
    for (String ref : new String[] {null, "", "  ", "ADM-1,ADM-2", "ADM-1;ADM-2", "ADM-1 ADM-2", "ADM-1|ADM-2"}) {
      when(appUsers.findByOrganizationIdAndUsernameIgnoreCase("NAT-01", "kid"))
          .thenReturn(Optional.of(appUser("kid", "STUDENT", ref)));
      assertTrue(service.resolve(studentToken("kid")).studentIds().isEmpty(), String.valueOf(ref));
    }
  }

  @Test
  void unknownAdmissionNoInTheDirectoryRowFailsClosed() {
    when(appUsers.findByOrganizationIdAndUsernameIgnoreCase("NAT-01", "kid"))
        .thenReturn(Optional.of(appUser("kid", "STUDENT", "ADM-404")));
    when(repository.findByOrganizationIdAndAdmissionNoIgnoreCaseAndDeletedAtIsNull("NAT-01", "ADM-404"))
        .thenReturn(Optional.empty());

    assertTrue(service.resolve(studentToken("kid")).studentIds().isEmpty());
  }

  @Test
  void blankStudentIdentityGetsAnEmptyScope() {
    assertTrue(service.resolve(studentToken(null)).studentIds().isEmpty());
    assertTrue(service.resolve(studentToken("  ")).studentIds().isEmpty());
  }

  @Test
  void parentScopeIgnoresTheStudentDirectory() {
    StudentRecordEntity mine =
        student(
            "ADM-1",
            "8-A",
            List.of(Map.of("fullName", "Dad", "userId", "parent_NAT-01", "relation", "Father")));
    when(repository.findByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
            any(), any(), any()))
        .thenReturn(List.of(mine));

    AccessScope scope =
        service.resolve(new TenantScope("NAT-01", "main", "2025-26", "parent_NAT-01", "PARENT"));

    assertEquals("PARENT", scope.persona());
    assertTrue(scope.allowsAdmissionNo("ADM-1"));
    org.mockito.Mockito.verifyNoInteractions(appUsers);
  }

  private void givenOrgStudents(StudentRecordEntity... students) {
    when(repository.findByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
            any(), any(), any()))
        .thenReturn(List.of(students));
  }

  private static TenantScope parentToken(String userId) {
    return new TenantScope("NAT-01", "main", "2025-26", userId, "PARENT");
  }

  @Test
  void bareStoredGuardianLoginMatchesTheOrgScopedToken() {
    StudentRecordEntity mine =
        student("ADM-1", "8-A", List.of(Map.of("fullName", "Dad", "userId", "ravi_kumar")));
    StudentRecordEntity other =
        student("ADM-2", "8-A", List.of(Map.of("fullName", "Other", "userId", "ravi_sharma")));
    givenOrgStudents(mine, other);

    AccessScope scope = service.resolve(parentToken("ravi_kumar_NAT-01"));

    assertEquals(Set.of(mine.getId().toString()), scope.studentIds());
    assertTrue(scope.allowsAdmissionNo("ADM-1"));
    assertFalse(scope.allowsAdmissionNo("ADM-2"));
  }

  @Test
  void bareStoredAuthUsernameAndUsernameAlsoMatchTheOrgScopedToken() {
    StudentRecordEntity byAuth =
        student("ADM-1", "8-A", List.of(Map.of("fullName", "A", "authUsername", "meena")));
    StudentRecordEntity byUsername =
        student("ADM-2", "8-A", List.of(Map.of("fullName", "B", "username", "meena")));
    givenOrgStudents(byAuth, byUsername);

    AccessScope scope = service.resolve(parentToken("Meena_nat-01"));

    assertTrue(scope.allowsAdmissionNo("ADM-1"));
    assertTrue(scope.allowsAdmissionNo("ADM-2"));
  }

  @Test
  void aDifferentOrgSuffixNeverMatchesAGuardian() {
    StudentRecordEntity mine =
        student("ADM-1", "8-A", List.of(Map.of("fullName", "Dad", "userId", "ravi_kumar")));
    givenOrgStudents(mine);

    assertTrue(service.resolve(parentToken("ravi_kumar_OTHER-ORG")).studentIds().isEmpty());
    assertTrue(service.resolve(parentToken("ravi_kumar_x")).studentIds().isEmpty());
    assertTrue(service.resolve(parentToken("ravi_kumar_NAT-02")).studentIds().isEmpty());
    assertTrue(service.resolve(parentToken("_NAT-01")).studentIds().isEmpty());
  }

  @Test
  void ravisWithTheSameSuffixStayApartWithAndWithoutTheOrgSuffix() {
    StudentRecordEntity kumar =
        student("ADM-1", "8-A", List.of(Map.of("fullName", "Dad", "userId", "ravi_kumar")));
    givenOrgStudents(kumar);

    assertTrue(service.resolve(parentToken("ravi_sharma")).studentIds().isEmpty());
    assertTrue(service.resolve(parentToken("ravi_sharma_NAT-01")).studentIds().isEmpty());
    assertTrue(service.resolve(parentToken("ravi_NAT-01")).studentIds().isEmpty());
    assertTrue(service.resolve(parentToken("ravi_kumar")).allowsAdmissionNo("ADM-1"));
  }

  @Test
  void generatedParentMobileLoginsKeepMatchingBareAndScoped() {
    StudentRecordEntity mobile =
        student(
            "ADM-2",
            "8-A",
            List.of(Map.of("fullName", "Mobile Parent", "authUsername", "parent-9876543210")));
    givenOrgStudents(mobile);

    assertTrue(service.resolve(parentToken("parent-9876543210")).allowsAdmissionNo("ADM-2"));
    assertTrue(service.resolve(parentToken("parent-9876543210_NAT-01")).allowsAdmissionNo("ADM-2"));
    assertTrue(service.resolve(parentToken("parent-9876543211")).studentIds().isEmpty());
    assertTrue(service.resolve(parentToken("parent-9876543211_NAT-01")).studentIds().isEmpty());
    assertTrue(service.resolve(parentToken("parent-9876543210_OTHER-ORG")).studentIds().isEmpty());
  }

  @Test
  void loginCandidatesStripOnlyTheCallersOwnOrgSuffix() {
    assertEquals(
        List.of("ravi_kumar_NAT-01", "ravi_kumar"),
        RelationshipAccessService.loginCandidates("NAT-01", "ravi_kumar_NAT-01"));
    assertEquals(
        List.of("ravi_kumar"), RelationshipAccessService.loginCandidates("NAT-01", "ravi_kumar"));
    assertEquals(
        List.of("ravi_kumar_NAT-02"),
        RelationshipAccessService.loginCandidates("NAT-01", "ravi_kumar_NAT-02"));
    assertEquals(
        List.of("ravi_kumar_NAT-01"),
        RelationshipAccessService.loginCandidates(null, "ravi_kumar_NAT-01"));
    assertTrue(RelationshipAccessService.loginCandidates("NAT-01", "  ").isEmpty());
  }

  @Test
  void identityMatchesStaysExactForStaffLookups() {
    assertFalse(RelationshipAccessService.identityMatches("ravi_kumar", "ravi_kumar_NAT-01"));
    assertFalse(RelationshipAccessService.identityMatches("ravi_kumar_NAT-01", "ravi_kumar"));
  }

  private AccessScope resolveTeacher(String org, String tokenUser, String storedAuthUsername) {
    StudentRecordEntity inClass = student("ADM-1", "Grade 8-A", List.of());
    StudentRecordEntity outClass = student("ADM-2", "Grade 9-B", List.of());
    when(repository.findByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
            any(), any(), any()))
        .thenReturn(List.of(inClass, outClass));
    when(academicClient.teacherClassLabels(any(), anyString())).thenReturn(Set.of());
    when(staffClient.listStaff(any(), anyInt()))
        .thenReturn(
            List.of(
                Map.of(
                    "answers",
                    Map.of(
                        "authUsername", storedAuthUsername,
                        "assignedClassSections", "Grade 8-A"))));
    return service.resolve(new TenantScope(org, "main", "2025-26", tokenUser, "TEACHER"));
  }

  @Test
  void staffBareUsernameMatchesTokenUserWithOwnOrgSuffix() {
    AccessScope scope = resolveTeacher("NAT-01", "teacher_NAT-01", "teacher");
    assertTrue(scope.allowsClassSection("Grade 8-A"));
    assertFalse(scope.allowsClassSection("Grade 9-B"));

    AccessScope mixedCase = resolveTeacher("NAT-01", "Teacher_nat-01", " TEACHER ");
    assertTrue(mixedCase.allowsClassSection("Grade 8-A"));
  }

  @Test
  void staffBareUsernameDoesNotMatchTokenUserWithAnotherOrgSuffix() {
    AccessScope scope = resolveTeacher("NAT-01", "teacher_NAT-02", "teacher");
    assertFalse(scope.allowsClassSection("Grade 8-A"));
    assertTrue(scope.studentIds().isEmpty());
  }

  @Test
  void staffLookupDoesNotStripNonOrgSuffixes() {
    AccessScope scope = resolveTeacher("NAT-01", "ravi_sharma", "ravi_kumar");
    assertFalse(scope.allowsClassSection("Grade 8-A"));
    AccessScope bareToken = resolveTeacher("NAT-01", "teacher", "teacher_NAT-01");
    assertFalse(bareToken.allowsClassSection("Grade 8-A"));
  }

  @Test
  void staffIdentityMatchesKeepsExactCasesUnchanged() {
    assertTrue(RelationshipAccessService.staffIdentityMatches("teacher_NAT-01", null, "NAT-01", "teacher_NAT-01"));
    assertTrue(RelationshipAccessService.staffIdentityMatches(null, " Teacher ", "NAT-01", "teacher"));
    assertTrue(RelationshipAccessService.staffIdentityMatches("teacher", null, "NAT-01", "teacher_NAT-01"));
    assertTrue(RelationshipAccessService.staffIdentityMatches(null, "teacher", "NAT-01", "teacher_NAT-01"));
    assertFalse(RelationshipAccessService.staffIdentityMatches("teacher", null, "NAT-01", "teacher_NAT-02"));
    assertFalse(RelationshipAccessService.staffIdentityMatches("teacher", null, null, "teacher_NAT-01"));
    assertFalse(RelationshipAccessService.staffIdentityMatches("ravi_a", null, "NAT-01", "ravi_b"));
    assertFalse(RelationshipAccessService.staffIdentityMatches(null, null, "NAT-01", "teacher"));
    assertFalse(RelationshipAccessService.staffIdentityMatches("", "  ", "NAT-01", "teacher"));
  }
}
