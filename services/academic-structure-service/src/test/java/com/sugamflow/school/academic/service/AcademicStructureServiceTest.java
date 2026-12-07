package com.sugamflow.school.academic.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.academic.integration.DeleteDependencyClient;
import com.sugamflow.school.academic.persistence.entity.AcademicClassEntity;
import com.sugamflow.school.academic.persistence.entity.ClassSectionEntity;
import com.sugamflow.school.academic.persistence.repo.AcademicClassRepository;
import com.sugamflow.school.academic.persistence.repo.ClassSectionRepository;
import com.sugamflow.school.academic.persistence.repo.SubjectRepository;
import com.sugamflow.school.academic.persistence.repo.TeachingAssignmentRepository;
import com.sugamflow.school.academic.persistence.repo.TimetableSlotRepository;
import com.sugamflow.school.academic.web.AcademicException;
import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class AcademicStructureServiceTest {

  @Mock private AcademicClassRepository classes;
  @Mock private ClassSectionRepository sections;
  @Mock private SubjectRepository subjects;
  @Mock private TeachingAssignmentRepository assignments;
  @Mock private TimetableSlotRepository timetableSlots;
  @Mock private DeleteDependencyClient deleteDependencies;
  @InjectMocks private AcademicStructureService service;

  @AfterEach
  void clear() {
    TenantContext.clear();
  }

  @Test
  void anotherSchoolCannotUpdateThisClass() {
    TenantContext.set(new TenantScope("SCH-B", "main", "2025-26", "admin_SCH-B", "ADMIN"));
    UUID id = UUID.randomUUID();
    when(classes.findByIdAndOrganizationId(id, "SCH-B")).thenReturn(java.util.Optional.empty());
    AcademicException error =
        assertThrows(AcademicException.class, () -> service.updateClass(id, Map.of("name", "Class 1")));
    assertEquals("Class not found", error.getMessage());
  }

  @Test
  void parentCannotCreateClass() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "parent_NAT-01", "PARENT"));
    assertThrows(
        SecurityException.class, () -> service.createClass(Map.of("name", "Grade 1")));
  }

  @Test
  void staffCanCreateClass() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    when(classes.save(any(AcademicClassEntity.class))).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> created = service.createClass(Map.of("name", "Grade 1", "sequenceNo", 1));
    assertEquals("Grade 1", created.get("name"));
    assertEquals(1, created.get("sequenceNo"));
  }

  @Test
  void manageAdmissionsAloneCannotCreateClass() {
    TenantContext.set(
        new TenantScope(
            "NAT-01",
            "main",
            "2025-26",
            "reception_NAT-01",
            "RECEPTION",
            Set.of(SchoolPermissions.MANAGE_ADMISSIONS)));
    assertThrows(
        SecurityException.class, () -> service.createClass(Map.of("name", "Grade 2")));
  }

  @Test
  void manageAcademicStructurePermissionCanCreateClass() {
    TenantContext.set(
        new TenantScope(
            "NAT-01",
            "main",
            "2025-26",
            "staff_NAT-01",
            "STAFF",
            Set.of(SchoolPermissions.MANAGE_ACADEMIC_STRUCTURE)));
    when(classes.save(any(AcademicClassEntity.class))).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> created = service.createClass(Map.of("name", "Nursery"));
    assertEquals("Nursery", created.get("name"));
  }

  @Test
  void catalogKeepsSchoolNameAndHidesInactiveStep() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    AcademicClassEntity grade7 = cls("Grade 7", "ACTIVE", 7);
    AcademicClassEntity nursery = cls("Nursery", "INACTIVE", 1);
    when(classes.findByOrganizationIdAndBranchIdAndAcademicSessionIdOrderBySequenceNoAscNameAsc(
            "NAT-01", "main", "2025-26"))
        .thenReturn(List.of(nursery, grade7));

    List<String> names =
        service.classCatalog().stream().map(row -> String.valueOf(row.get("name"))).toList();

    assertFalse(names.contains("Nursery"));
    assertTrue(names.contains("Grade 7"));
    assertFalse(names.contains("Class 7"));
    assertTrue(names.indexOf("LKG") < names.indexOf("Grade 7"));
    // Existing Grade rows drive suggested noun (D2) — not Class N beside Grade 7.
    assertTrue(names.contains("Grade 12"));
    assertFalse(names.contains("Class 12"));
  }

  @Test
  void duplicateClassNameIsRejected() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    when(classes.findByOrganizationIdAndBranchIdAndAcademicSessionIdOrderBySequenceNoAscNameAsc(
            "NAT-01", "main", "2025-26"))
        .thenReturn(List.of(cls("Grade 7", "ACTIVE", 7)));

    AcademicException error =
        assertThrows(AcademicException.class, () -> service.createClass(Map.of("name", "Class 7")));
    assertEquals("Class already exists: Grade 7", error.getMessage());
  }

  @Test
  void listClassesOrdersByLadderSequenceNotAlpha() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    when(classes.findByOrganizationIdAndBranchIdAndAcademicSessionIdOrderBySequenceNoAscNameAsc(
            "NAT-01", "main", "2025-26"))
        .thenReturn(
            List.of(
                cls("Grade 10", "ACTIVE", 10),
                cls("Grade 2", "ACTIVE", 2),
                cls("Grade 1", "INACTIVE", 1)));

    List<String> names =
        service.listClasses().stream().map(row -> String.valueOf(row.get("name"))).toList();

    assertEquals(List.of("Grade 1", "Grade 2", "Grade 10"), names);
  }

  @Test
  void ensureLadderCreatesMissingStepsWithInferredGradeNoun() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    List<AcademicClassEntity> stored = new ArrayList<>();
    stored.add(cls("Grade 1", "ACTIVE", 1));
    stored.add(cls("Grade 7", "ACTIVE", 7));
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

    @SuppressWarnings("unchecked")
    Map<String, Object> result =
        service.ensureLadder(Map.of("keys", List.of("class:2", "class:6")));

    assertEquals("Grade", result.get("levelNoun"));
    assertEquals(2, result.get("createdCount"));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> created = (List<Map<String, Object>>) result.get("created");
    assertEquals("Grade 2", created.get(0).get("name"));
    assertEquals("Grade 6", created.get(1).get("name"));
    assertEquals(50, created.get(0).get("sequenceNo"));
    assertEquals(90, created.get(1).get("sequenceNo"));
  }

  @Test
  void ensureLadderSkipsExistingAndDoesNotForceFullLadderWhenKeysEmptyStillOffersMissing() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    List<AcademicClassEntity> stored = new ArrayList<>();
    // Full numbered ladder already present — ensure should create only nursery/lkg/ukg gaps.
    for (int i = 1; i <= 12; i++) {
      stored.add(cls("Grade " + i, "ACTIVE", i));
    }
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

    Map<String, Object> result = service.ensureLadder(Map.of());
    assertEquals("Grade", result.get("levelNoun"));
    assertEquals(3, result.get("createdCount")); // Nursery, LKG, UKG
  }

  @Test
  void updateClassCanSoftDeactivateAndReactivate() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    UUID id = UUID.randomUUID();
    AcademicClassEntity entity = cls("Grade 5", "ACTIVE", 5);
    entity.setId(id);
    when(classes.findByIdAndOrganizationId(id, "NAT-01")).thenReturn(Optional.of(entity));
    when(classes.save(any(AcademicClassEntity.class))).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> inactivated = service.updateClass(id, Map.of("status", "INACTIVE"));
    assertEquals("INACTIVE", inactivated.get("status"));
    assertEquals("INACTIVE", entity.getStatus());

    Map<String, Object> activated = service.updateClass(id, Map.of("status", "ACTIVE"));
    assertEquals("ACTIVE", activated.get("status"));
    assertEquals("ACTIVE", entity.getStatus());
  }

  @Test
  void updateSectionCanSoftDeactivateAndReactivate() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    UUID classId = UUID.randomUUID();
    UUID sectionId = UUID.randomUUID();
    ClassSectionEntity entity = section(classId, "A", "ACTIVE");
    entity.setId(sectionId);
    entity.setStudentLabel("Grade 5-A");
    when(sections.findByIdAndOrganizationId(sectionId, "NAT-01")).thenReturn(Optional.of(entity));
    when(sections.save(any(ClassSectionEntity.class))).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> inactivated = service.updateSection(sectionId, Map.of("status", "INACTIVE"));
    assertEquals("INACTIVE", inactivated.get("status"));
    assertEquals("INACTIVE", entity.getStatus());

    Map<String, Object> activated = service.updateSection(sectionId, Map.of("status", "ACTIVE"));
    assertEquals("ACTIVE", activated.get("status"));
    assertEquals("ACTIVE", entity.getStatus());
  }

  @Test
  void listSectionsIncludesInactiveForDeskManagement() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    UUID classId = UUID.randomUUID();
    ClassSectionEntity active = section(classId, "A", "ACTIVE");
    ClassSectionEntity inactive = section(classId, "B", "INACTIVE");
    when(sections.findByOrganizationIdAndClassIdOrderByNameAsc("NAT-01", classId))
        .thenReturn(List.of(active, inactive));

    List<String> statuses =
        service.listSections(classId).stream()
            .map(row -> String.valueOf(row.get("status")))
            .toList();

    assertEquals(List.of("ACTIVE", "INACTIVE"), statuses);
  }

  @Test
  void manageAdmissionsAloneCannotUpdateClassStatus() {
    TenantContext.set(
        new TenantScope(
            "NAT-01",
            "main",
            "2025-26",
            "reception_NAT-01",
            "RECEPTION",
            Set.of(SchoolPermissions.MANAGE_ADMISSIONS)));
    UUID id = UUID.randomUUID();
    assertThrows(
        SecurityException.class, () -> service.updateClass(id, Map.of("status", "INACTIVE")));
  }

  @Test
  void deleteClassRefusesWhenSectionsRemain() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    UUID id = UUID.randomUUID();
    AcademicClassEntity entity = cls("Grade 5", "ACTIVE", 5);
    entity.setId(id);
    when(classes.findByIdAndOrganizationId(id, "NAT-01")).thenReturn(Optional.of(entity));
    when(sections.findByOrganizationIdAndClassIdOrderByNameAsc("NAT-01", id))
        .thenReturn(List.of(section(id, "A", "ACTIVE")));

    AcademicException error = assertThrows(AcademicException.class, () -> service.deleteClass(id));
    assertEquals(AcademicDeleteMessages.CLASS_HAS_SECTIONS, error.getMessage());
    verify(classes, never()).delete(any());
  }

  @Test
  void deleteClassRefusesWhenEnrolledStudentsRemain() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    UUID id = UUID.randomUUID();
    AcademicClassEntity entity = cls("Grade 5", "ACTIVE", 5);
    entity.setId(id);
    when(classes.findByIdAndOrganizationId(id, "NAT-01")).thenReturn(Optional.of(entity));
    when(sections.findByOrganizationIdAndClassIdOrderByNameAsc("NAT-01", id)).thenReturn(List.of());
    when(deleteDependencies.hasEnrolledStudents(any(), any())).thenReturn(true);

    AcademicException error = assertThrows(AcademicException.class, () -> service.deleteClass(id));
    assertEquals(AcademicDeleteMessages.CLASS_HAS_STUDENTS, error.getMessage());
    verify(classes, never()).delete(any());
  }

  @Test
  void deleteClassSucceedsWhenEmpty() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    UUID id = UUID.randomUUID();
    AcademicClassEntity entity = cls("Grade 5", "ACTIVE", 5);
    entity.setId(id);
    when(classes.findByIdAndOrganizationId(id, "NAT-01")).thenReturn(Optional.of(entity));
    when(sections.findByOrganizationIdAndClassIdOrderByNameAsc("NAT-01", id)).thenReturn(List.of());
    when(deleteDependencies.hasEnrolledStudents(any(), any())).thenReturn(false);

    service.deleteClass(id);
    verify(classes).delete(entity);
  }

  @Test
  void deleteSectionRefusesWhenTimetableSlotsExist() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    UUID classId = UUID.randomUUID();
    UUID sectionId = UUID.randomUUID();
    ClassSectionEntity entity = section(classId, "A", "ACTIVE");
    entity.setId(sectionId);
    entity.setStudentLabel("Grade 5-A");
    when(sections.findByIdAndOrganizationId(sectionId, "NAT-01")).thenReturn(Optional.of(entity));
    when(timetableSlots.existsByOrganizationIdAndSectionId("NAT-01", sectionId)).thenReturn(true);

    AcademicException error =
        assertThrows(AcademicException.class, () -> service.deleteSection(sectionId));
    assertEquals(AcademicDeleteMessages.SECTION_HAS_TIMETABLE, error.getMessage());
    verify(sections, never()).delete(any());
  }

  @Test
  void deleteSectionRefusesWhenAttendanceReferenced() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    UUID classId = UUID.randomUUID();
    UUID sectionId = UUID.randomUUID();
    ClassSectionEntity entity = section(classId, "A", "ACTIVE");
    entity.setId(sectionId);
    when(sections.findByIdAndOrganizationId(sectionId, "NAT-01")).thenReturn(Optional.of(entity));
    when(timetableSlots.existsByOrganizationIdAndSectionId("NAT-01", sectionId)).thenReturn(false);
    when(deleteDependencies.hasAttendanceSessions(any(), eq(sectionId))).thenReturn(true);

    AcademicException error =
        assertThrows(AcademicException.class, () -> service.deleteSection(sectionId));
    assertEquals(AcademicDeleteMessages.SECTION_HAS_ATTENDANCE, error.getMessage());
    verify(sections, never()).delete(any());
  }

  @Test
  void deleteSectionRefusesWhenExamDefinitionsExist() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    UUID classId = UUID.randomUUID();
    UUID sectionId = UUID.randomUUID();
    ClassSectionEntity entity = section(classId, "A", "ACTIVE");
    entity.setId(sectionId);
    when(sections.findByIdAndOrganizationId(sectionId, "NAT-01")).thenReturn(Optional.of(entity));
    when(timetableSlots.existsByOrganizationIdAndSectionId("NAT-01", sectionId)).thenReturn(false);
    when(deleteDependencies.hasAttendanceSessions(any(), eq(sectionId))).thenReturn(false);
    when(deleteDependencies.hasExamDefinitions(any(), eq(sectionId))).thenReturn(true);

    AcademicException error =
        assertThrows(AcademicException.class, () -> service.deleteSection(sectionId));
    assertEquals(AcademicDeleteMessages.SECTION_HAS_EXAMS, error.getMessage());
    verify(sections, never()).delete(any());
  }

  @Test
  void deleteSectionRefusesWhenEnrolledStudentsRemain() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    UUID classId = UUID.randomUUID();
    UUID sectionId = UUID.randomUUID();
    ClassSectionEntity entity = section(classId, "A", "ACTIVE");
    entity.setId(sectionId);
    entity.setStudentLabel("Grade 5-A");
    AcademicClassEntity parent = cls("Grade 5", "ACTIVE", 5);
    parent.setId(classId);
    when(sections.findByIdAndOrganizationId(sectionId, "NAT-01")).thenReturn(Optional.of(entity));
    when(timetableSlots.existsByOrganizationIdAndSectionId("NAT-01", sectionId)).thenReturn(false);
    when(deleteDependencies.hasAttendanceSessions(any(), eq(sectionId))).thenReturn(false);
    when(deleteDependencies.hasExamDefinitions(any(), eq(sectionId))).thenReturn(false);
    when(classes.findByIdAndOrganizationId(classId, "NAT-01")).thenReturn(Optional.of(parent));
    when(deleteDependencies.hasEnrolledStudents(any(), any())).thenReturn(true);

    AcademicException error =
        assertThrows(AcademicException.class, () -> service.deleteSection(sectionId));
    assertEquals(AcademicDeleteMessages.SECTION_HAS_STUDENTS, error.getMessage());
    verify(sections, never()).delete(any());
  }

  @Test
  void deleteSectionSucceedsWhenNoDependents() {
    TenantContext.set(new TenantScope("NAT-01", "main", "2025-26", "admin_NAT-01", "ADMIN"));
    UUID classId = UUID.randomUUID();
    UUID sectionId = UUID.randomUUID();
    ClassSectionEntity entity = section(classId, "A", "ACTIVE");
    entity.setId(sectionId);
    entity.setStudentLabel("Grade 5-A");
    AcademicClassEntity parent = cls("Grade 5", "ACTIVE", 5);
    parent.setId(classId);
    when(sections.findByIdAndOrganizationId(sectionId, "NAT-01")).thenReturn(Optional.of(entity));
    when(timetableSlots.existsByOrganizationIdAndSectionId("NAT-01", sectionId)).thenReturn(false);
    when(deleteDependencies.hasAttendanceSessions(any(), eq(sectionId))).thenReturn(false);
    when(deleteDependencies.hasExamDefinitions(any(), eq(sectionId))).thenReturn(false);
    when(classes.findByIdAndOrganizationId(classId, "NAT-01")).thenReturn(Optional.of(parent));
    when(deleteDependencies.hasEnrolledStudents(any(), any())).thenReturn(false);
    when(assignments.findByOrganizationIdAndSectionId("NAT-01", sectionId)).thenReturn(List.of());

    service.deleteSection(sectionId);
    verify(sections).delete(entity);
  }

  private static AcademicClassEntity cls(String name, String status, int sequence) {
    AcademicClassEntity entity = new AcademicClassEntity();
    entity.setId(UUID.randomUUID());
    entity.setName(name);
    entity.setStatus(status);
    entity.setSequenceNo(sequence);
    return entity;
  }

  private static ClassSectionEntity section(UUID classId, String name, String status) {
    ClassSectionEntity entity = new ClassSectionEntity();
    entity.setId(UUID.randomUUID());
    entity.setClassId(classId);
    entity.setName(name);
    entity.setStatus(status);
    return entity;
  }
}
