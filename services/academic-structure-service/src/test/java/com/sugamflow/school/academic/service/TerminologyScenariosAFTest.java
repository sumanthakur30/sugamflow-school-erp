package com.sugamflow.school.academic.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.sugamflow.school.academic.integration.DeleteDependencyClient;
import com.sugamflow.school.academic.persistence.entity.AcademicClassEntity;
import com.sugamflow.school.academic.persistence.entity.ClassSectionEntity;
import com.sugamflow.school.academic.persistence.entity.TeachingAssignmentEntity;
import com.sugamflow.school.academic.persistence.repo.AcademicClassRepository;
import com.sugamflow.school.academic.persistence.repo.ClassSectionRepository;
import com.sugamflow.school.academic.persistence.repo.SubjectRepository;
import com.sugamflow.school.academic.persistence.repo.TeachingAssignmentRepository;
import com.sugamflow.school.academic.persistence.repo.TimetableSlotRepository;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/**
 * TERM-6 regression matrix for audit Scenarios A–C (+ tenant class isolation for F). Terminology D/E/F
 * writes live in school-settings {@code InstitutionProfileServiceTest} / {@code TerminologyRegistryTest}.
 */
@ExtendWith(MockitoExtension.class)
class TerminologyScenariosAFTest {

  @Mock private AcademicClassRepository classes;
  @Mock private ClassSectionRepository sections;
  @Mock private SubjectRepository subjects;
  @Mock private TeachingAssignmentRepository assignments;
  @Mock private TimetableSlotRepository timetableSlots;
  @Mock private DeleteDependencyClient deleteDependencies;
  @InjectMocks private AcademicStructureService structure;
  @InjectMocks private TeacherScopeService teacherScope;

  @AfterEach
  void clear() {
    TenantContext.clear();
  }

  @Test
  void scenarioA_fullLadderListClassesReturnsAllActiveInSequence() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    List<AcademicClassEntity> rows = new ArrayList<>();
    rows.add(cls("Nursery", "ACTIVE", 1));
    for (int i = 1; i <= 12; i++) {
      rows.add(cls("Grade " + i, "ACTIVE", i));
    }
    when(classes.findByOrganizationIdAndBranchIdAndAcademicSessionIdOrderBySequenceNoAscNameAsc(
            "NAT-01", "main", "2025-26"))
        .thenReturn(rows);

    List<String> names =
        structure.listClasses().stream().map(row -> String.valueOf(row.get("name"))).toList();
    assertTrue(names.contains("Nursery"));
    for (int i = 1; i <= 12; i++) {
      assertTrue(names.contains("Grade " + i), "missing Grade " + i);
    }
    assertTrue(names.indexOf("Grade 2") < names.indexOf("Grade 10"));
  }

  @Test
  void scenarioB_missingGrade5AbsentEverywhereCatalogSuggestsEnsureCreatesGradeNoun() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    List<AcademicClassEntity> stored = new ArrayList<>();
    stored.add(cls("Grade 1", "ACTIVE", 1));
    stored.add(cls("Grade 4", "ACTIVE", 4));
    stored.add(cls("Grade 6", "ACTIVE", 6));
    when(classes.findByOrganizationIdAndBranchIdAndAcademicSessionIdOrderBySequenceNoAscNameAsc(
            "NAT-01", "main", "2025-26"))
        .thenAnswer(inv -> List.copyOf(stored));
    when(classes.save(any(AcademicClassEntity.class)))
        .thenAnswer(
            inv -> {
              AcademicClassEntity e = inv.getArgument(0);
              stored.removeIf(row -> row.getId() != null && row.getId().equals(e.getId()));
              stored.add(e);
              return e;
            });

    List<String> listed =
        structure.listClasses().stream().map(row -> String.valueOf(row.get("name"))).toList();
    assertFalse(listed.contains("Grade 5"));

    List<String> catalog =
        structure.classCatalog().stream().map(row -> String.valueOf(row.get("name"))).toList();
    assertTrue(catalog.contains("Grade 5"));
    assertTrue(
        structure.classCatalog().stream()
            .anyMatch(
                row ->
                    "Grade 5".equals(String.valueOf(row.get("name")))
                        && Boolean.TRUE.equals(row.get("suggested"))));

    @SuppressWarnings("unchecked")
    Map<String, Object> ensured = structure.ensureLadder(Map.of("keys", List.of("class:5")));
    assertEquals("Grade", ensured.get("levelNoun"));
    assertEquals(1, ensured.get("createdCount"));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> created = (List<Map<String, Object>>) ensured.get("created");
    assertEquals("Grade 5", created.get(0).get("name"));
  }

  @Test
  @SuppressWarnings("unchecked")
  void scenarioC_teacherScopeOnlyAssignedSections() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "teacher_NAT-01", "TEACHER"));
    UUID s8 = UUID.randomUUID();
    UUID s9 = UUID.randomUUID();
    UUID s10 = UUID.randomUUID();
    TeachingAssignmentEntity a = new TeachingAssignmentEntity();
    a.setSectionId(s8);
    when(assignments.findByOrganizationIdAndTeacherUsername(eq("NAT-01"), any()))
        .thenReturn(List.of(a));
    when(sections.findByOrganizationIdOrderByNameAsc("NAT-01"))
        .thenReturn(
            List.of(
                section(s8, "Grade 8-A", "8A", "Grade 8-A", null),
                section(s9, "Grade 9-B", "9B", "Grade 9-B", "teacher_NAT-01"),
                section(s10, "Grade 10-C", "10C", "Grade 10-C", "other")));

    Map<String, Object> out = teacherScope.resolve("teacher_NAT-01");
    Collection<String> labels = (Collection<String>) out.get("studentLabels");
    Set<String> ids = (Set<String>) out.get("sectionIds");
    assertEquals(Set.of("Grade 8-A", "Grade 9-B"), Set.copyOf(labels));
    assertTrue(ids.contains(s8.toString()));
    assertTrue(ids.contains(s9.toString()));
    assertFalse(ids.contains(s10.toString()));
  }

  @Test
  void scenarioF_tenantIsolationClassesDoNotCrossOrgs() {
    TenantContext.set(new TenantScope("SCH-A", "main", "2025-26", "admin_A", "ADMIN"));
    when(classes.findByOrganizationIdAndBranchIdAndAcademicSessionIdOrderBySequenceNoAscNameAsc(
            "SCH-A", "main", "2025-26"))
        .thenReturn(List.of(cls("Grade 7", "ACTIVE", 7)));
    when(classes.findByOrganizationIdAndBranchIdAndAcademicSessionIdOrderBySequenceNoAscNameAsc(
            "SCH-B", "main", "2025-26"))
        .thenReturn(List.of(cls("Grade 1", "ACTIVE", 1)));

    List<String> orgA =
        structure.listClasses().stream().map(row -> String.valueOf(row.get("name"))).toList();
    assertEquals(List.of("Grade 7"), orgA);

    TenantContext.set(new TenantScope("SCH-B", "main", "2025-26", "admin_B", "ADMIN"));
    List<String> orgB =
        structure.listClasses().stream().map(row -> String.valueOf(row.get("name"))).toList();
    assertEquals(List.of("Grade 1"), orgB);
    assertFalse(orgB.contains("Grade 7"));
  }

  private static AcademicClassEntity cls(String name, String status, int sequence) {
    AcademicClassEntity entity = new AcademicClassEntity();
    entity.setId(UUID.randomUUID());
    entity.setName(name);
    entity.setStatus(status);
    entity.setSequenceNo(sequence);
    return entity;
  }

  private static ClassSectionEntity section(
      UUID id, String name, String code, String label, String classTeacher) {
    ClassSectionEntity s = new ClassSectionEntity();
    s.setId(id);
    s.setOrganizationId("NAT-01");
    s.setName(name);
    s.setCode(code);
    s.setStudentLabel(label);
    s.setClassTeacherUsername(classTeacher);
    return s;
  }
}
