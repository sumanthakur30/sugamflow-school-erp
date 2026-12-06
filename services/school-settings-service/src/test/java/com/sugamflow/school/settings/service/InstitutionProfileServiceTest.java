package com.sugamflow.school.settings.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.persistence.entity.InstitutionProfileEntity;
import com.sugamflow.school.settings.persistence.repo.InstitutionProfileRepository;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class InstitutionProfileServiceTest {

  @Mock private InstitutionProfileRepository repo;
  @InjectMocks private InstitutionProfileService service;

  @AfterEach
  void clear() {
    TenantContext.clear();
  }

  @Test
  void normalizeAndPresetAlias() {
    assertEquals(
        InstitutionProfileService.COLLEGE_HIGHER_ED,
        InstitutionProfileService.normalizeMode("college"));
    assertEquals("college", InstitutionProfileService.presetAlias(InstitutionProfileService.COLLEGE_HIGHER_ED));
    assertEquals("small", InstitutionProfileService.presetAlias(InstitutionProfileService.SCHOOL_K12));
  }

  @Test
  void collegeTerminologySwitchesKeyLabels() {
    Map<String, String> labels =
        InstitutionProfileService.labelsFor(InstitutionProfileService.COLLEGE_HIGHER_ED);
    assertEquals("Program", labels.get("class"));
    assertEquals("Course", labels.get("subject"));
    assertEquals("PRN", labels.get("rollNo"));
    assertEquals("Faculty", labels.get("staff"));
    assertEquals("Results", labels.get("exams"));
    assertEquals("Student", labels.get("student"));
  }

  /** Scenario E — college mode nouns; K-12 class tables remain a separate academic concern. */
  @Test
  void scenarioE_collegeModeLabelsProgramSemesterCourse() {
    Map<String, String> labels =
        InstitutionProfileService.labelsFor(InstitutionProfileService.COLLEGE_HIGHER_ED);
    assertEquals("Program", labels.get("class"));
    assertEquals("Semester", labels.get("section"));
    assertEquals("Course", labels.get("subject"));
    Map<String, String> school =
        InstitutionProfileService.labelsFor(InstitutionProfileService.SCHOOL_K12);
    assertEquals("Class", school.get("class"));
    assertEquals("Section", school.get("section"));
  }

  /** Scenario D — overrides update chrome; reset restores mode defaults; API keys unchanged. */
  @Test
  void scenarioD_terminologyOverridesClassAndSectionThenReset() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    InstitutionProfileEntity entity = entity("NAT-01", "main");
    when(repo.findByOrganizationIdAndBranchId("NAT-01", "main")).thenReturn(Optional.of(entity));
    when(repo.save(any(InstitutionProfileEntity.class))).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> detail =
        service.saveTerminology(
            Map.of("overrides", Map.of("class", "Grade", "section", "Division")));
    assertEquals("Grade", ((Map<?, ?>) detail.get("labels")).get("class"));
    assertEquals("Division", ((Map<?, ?>) detail.get("labels")).get("section"));
    assertEquals("Subject", ((Map<?, ?>) detail.get("labels")).get("subject"));

    Map<String, Object> reset = service.saveTerminology(Map.of("reset", true));
    assertTrue(((Map<?, ?>) reset.get("overrides")).isEmpty());
    assertEquals("Class", ((Map<?, ?>) reset.get("labels")).get("class"));
    assertEquals("Section", ((Map<?, ?>) reset.get("labels")).get("section"));
  }

  /** Scenario F — org A terminology never leaks to org B; teacher cannot PUT. */
  @Test
  void scenarioF_tenantIsolationAndNonAdminCannotPutTerminology() {
    TenantContext.set(new TenantScope("ORG-A", "main", "2025-26", "admin_A", "ADMIN"));
    InstitutionProfileEntity orgA = entity("ORG-A", "main");
    orgA.setPayload(
        new LinkedHashMap<>(
            Map.of("preset", "small", "terminology", Map.of("class", "Grade"))));
    when(repo.findByOrganizationIdAndBranchId("ORG-A", "main")).thenReturn(Optional.of(orgA));
    assertEquals("Grade", service.terminology().get("class"));

    TenantContext.set(new TenantScope("ORG-B", "main", "2025-26", "admin_B", "ADMIN"));
    InstitutionProfileEntity orgB = entity("ORG-B", "main");
    when(repo.findByOrganizationIdAndBranchId("ORG-B", "main")).thenReturn(Optional.of(orgB));
    assertEquals("Class", service.terminology().get("class"));

    TenantContext.set(new TenantScope("ORG-B", "main", "2025-26", "teacher_B", "TEACHER"));
    assertThrows(
        SecurityException.class,
        () -> service.saveTerminology(Map.of("overrides", Map.of("class", "Grade"))));
  }

  @Test
  void terminologyGetMergesPersistedOverrides() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    InstitutionProfileEntity entity = entity("NAT-01", "main");
    entity.setPayload(
        new LinkedHashMap<>(
            Map.of(
                "preset",
                "small",
                "terminology",
                Map.of("class", "Grade", "section", "Division"))));
    when(repo.findByOrganizationIdAndBranchId("NAT-01", "main")).thenReturn(Optional.of(entity));

    Map<String, String> labels = service.terminology();
    assertEquals("Grade", labels.get("class"));
    assertEquals("Division", labels.get("section"));
    assertEquals("Subject", labels.get("subject"));
  }

  @Test
  void saveTerminologyPersistsAndSurvivesReload() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    InstitutionProfileEntity entity = entity("NAT-01", "main");
    when(repo.findByOrganizationIdAndBranchId("NAT-01", "main")).thenReturn(Optional.of(entity));
    when(repo.save(any(InstitutionProfileEntity.class))).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> detail =
        service.saveTerminology(
            Map.of(
                "overrides", Map.of("class", "Grade"),
                "plurals", Map.of("class", "Grades")));
    assertEquals("Grade", ((Map<?, ?>) detail.get("labels")).get("class"));
    assertEquals("Grade", ((Map<?, ?>) detail.get("overrides")).get("class"));
    assertEquals("Grades", ((Map<?, ?>) detail.get("plurals")).get("class"));

    Map<String, String> again = service.terminology();
    assertEquals("Grade", again.get("class"));
  }

  @Test
  void resetClearsOverridesBackToModeDefaults() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    InstitutionProfileEntity entity = entity("NAT-01", "main");
    entity.setPayload(
        new LinkedHashMap<>(
            Map.of("preset", "small", "terminology", Map.of("class", "Grade"))));
    when(repo.findByOrganizationIdAndBranchId("NAT-01", "main")).thenReturn(Optional.of(entity));
    when(repo.save(any(InstitutionProfileEntity.class))).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> detail = service.saveTerminology(Map.of("reset", true));
    assertTrue(((Map<?, ?>) detail.get("overrides")).isEmpty());
    assertEquals("Class", ((Map<?, ?>) detail.get("labels")).get("class"));
  }

  @Test
  void teacherCannotWriteTerminology() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "teacher_1", "TEACHER"));
    assertThrows(
        SecurityException.class,
        () -> service.saveTerminology(Map.of("overrides", Map.of("class", "Grade"))));
  }

  @Test
  void permissionHolderCanWriteTerminology() {
    TenantContext.set(
        new TenantScope(
            "NAT-01",
            "main",
            "2025-26",
            "acct_1",
            "ACCOUNTANT",
            Set.of("MANAGE_INSTITUTION_SETTINGS")));
    InstitutionProfileEntity entity = entity("NAT-01", "main");
    when(repo.findByOrganizationIdAndBranchId("NAT-01", "main")).thenReturn(Optional.of(entity));
    when(repo.save(any(InstitutionProfileEntity.class))).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> detail =
        service.saveTerminology(Map.of("overrides", Map.of("class", "Grade")));
    assertEquals("Grade", ((Map<?, ?>) detail.get("labels")).get("class"));
  }

  @Test
  void profileSavePreservesTerminologyUnlessReset() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    InstitutionProfileEntity entity = entity("NAT-01", "main");
    entity.setPayload(
        new LinkedHashMap<>(
            Map.of("preset", "small", "terminology", Map.of("class", "Grade"))));
    when(repo.findByOrganizationIdAndBranchId("NAT-01", "main")).thenReturn(Optional.of(entity));
    when(repo.save(any(InstitutionProfileEntity.class))).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> saved =
        service.save(Map.of("payload", Map.of("brandingColor", "#123456"), "gradingMode", "PERCENTAGE_BANDS"));
    @SuppressWarnings("unchecked")
    Map<String, String> overrides = (Map<String, String>) saved.get("terminologyOverrides");
    assertEquals("Grade", overrides.get("class"));
  }

  private static InstitutionProfileEntity entity(String org, String branch) {
    InstitutionProfileEntity entity = new InstitutionProfileEntity();
    entity.setOrganizationId(org);
    entity.setBranchId(branch);
    entity.setInstitutionMode(InstitutionProfileService.SCHOOL_K12);
    entity.setGradingMode("PERCENTAGE_BANDS");
    entity.setTermModel("TWO_TERM");
    entity.setPayload(new LinkedHashMap<>(Map.of("preset", "small")));
    return entity;
  }
}
