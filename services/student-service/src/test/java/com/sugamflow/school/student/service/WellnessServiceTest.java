package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.entity.StudentWellnessRecordEntity;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.persistence.repo.StudentWellnessRecordRepository;
import com.sugamflow.school.student.web.StudentException;
import java.time.Instant;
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
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class WellnessServiceTest {

  @Mock private StudentWellnessRecordRepository wellnessRepository;
  @Mock private StudentRecordRepository studentRepository;
  @Mock private ConfigEngineClient engines;

  @InjectMocks private WellnessService service;

  private final UUID studentId = UUID.randomUUID();
  private final UUID recordId = UUID.randomUUID();

  @BeforeEach
  void setTenant() {
    TenantContext.set(
        new TenantScope(
            "demo-school",
            "main",
            "2025-26",
            "admin",
            "ADMIN",
            Set.of(SchoolPermissions.MANAGE_STUDENTS)));
    when(engines.isFeatureEnabled(any(), eq(WellnessService.FEATURE_STUDENT_MASTER)))
        .thenReturn(true);
  }

  @AfterEach
  void clearTenant() {
    TenantContext.clear();
  }

  @Test
  void deskEmptyWhenNoRecords() {
    when(wellnessRepository.findFiltered(
            eq("demo-school"), eq(null), eq(true), eq(null), eq(true), eq(null), eq(true)))
        .thenReturn(List.of());
    when(wellnessRepository.countByOrganizationIdAndCategoryAndStatus(any(), any(), any()))
        .thenReturn(0L);
    when(wellnessRepository.countByOrganizationIdAndStatus(any(), any())).thenReturn(0L);

    Map<String, Object> desk = service.desk(Map.of());
    assertTrue(((List<?>) desk.get("records")).isEmpty());
    assertEquals(0, ((Map<?, ?>) desk.get("summary")).get("total"));
    assertTrue(desk.containsKey("emptyHint"));
    assertEquals(true, desk.get("canManage"));
  }

  @Test
  void createHealthRecord() {
    StudentRecordEntity student = student("Asha");
    when(studentRepository.findByIdAndOrganizationId(studentId, "demo-school"))
        .thenReturn(Optional.of(student));
    when(wellnessRepository.save(any()))
        .thenAnswer(
            inv -> {
              StudentWellnessRecordEntity e = inv.getArgument(0);
              if (e.getId() == null) {
                e.setId(recordId);
              }
              return e;
            });

    Map<String, Object> dto =
        service.create(
            Map.of(
                "studentId",
                studentId.toString(),
                "category",
                "HEALTH",
                "recordType",
                "INFIRMARY_VISIT",
                "title",
                "Fever check",
                "severity",
                "LOW",
                "occurredAt",
                "2026-03-05"));

    assertEquals("HEALTH", dto.get("category"));
    assertEquals("INFIRMARY_VISIT", dto.get("recordType"));
    assertEquals("Fever check", dto.get("title"));
    assertEquals("OPEN", dto.get("status"));
    assertEquals("LOW", dto.get("severity"));

    ArgumentCaptor<StudentWellnessRecordEntity> captor =
        ArgumentCaptor.forClass(StudentWellnessRecordEntity.class);
    verify(wellnessRepository).save(captor.capture());
    assertEquals(studentId, captor.getValue().getStudentId());
    assertEquals("demo-school", captor.getValue().getOrganizationId());
  }

  @Test
  void createRejectsWrongTypeForCategory() {
    when(studentRepository.findByIdAndOrganizationId(studentId, "demo-school"))
        .thenReturn(Optional.of(student("Asha")));

    StudentException ex =
        assertThrows(
            StudentException.class,
            () ->
                service.create(
                    Map.of(
                        "studentId",
                        studentId.toString(),
                        "category",
                        "HEALTH",
                        "recordType",
                        "INCIDENT",
                        "title",
                        "Bad")));
    assertEquals("VALIDATION", ex.getCode());
  }

  @Test
  void updateStatusRequiresManageStudents() {
    TenantContext.set(
        new TenantScope("demo-school", "main", "2025-26", "teacher", "TEACHER", Set.of()));

    SecurityException ex =
        assertThrows(
            SecurityException.class, () -> service.update(recordId, Map.of("status", "RESOLVED")));
    assertTrue(ex.getMessage().contains("MANAGE_STUDENTS"));
  }

  @Test
  void updateResolvesOpenRecord() {
    StudentWellnessRecordEntity existing = new StudentWellnessRecordEntity();
    existing.setId(recordId);
    existing.setOrganizationId("demo-school");
    existing.setStudentId(studentId);
    existing.setCategory("DISCIPLINE");
    existing.setRecordType("WARNING");
    existing.setStatus("OPEN");
    existing.setTitle("Late to class");
    existing.setOccurredAt(Instant.parse("2026-03-01T10:00:00Z"));
    existing.setCreatedAt(Instant.parse("2026-03-01T10:00:00Z"));
    existing.setUpdatedAt(Instant.parse("2026-03-01T10:00:00Z"));

    when(wellnessRepository.findByIdAndOrganizationId(recordId, "demo-school"))
        .thenReturn(Optional.of(existing));
    when(wellnessRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
    when(studentRepository.findByIdAndOrganizationId(studentId, "demo-school"))
        .thenReturn(Optional.of(student("Ravi")));

    Map<String, Object> dto = service.update(recordId, Map.of("status", "RESOLVED"));
    assertEquals("RESOLVED", dto.get("status"));
    assertEquals("Late to class", dto.get("title"));
  }

  private StudentRecordEntity student(String name) {
    StudentRecordEntity entity = new StudentRecordEntity();
    entity.setId(studentId);
    entity.setOrganizationId("demo-school");
    entity.setBranchId("main");
    entity.setAcademicSessionId("2025-26");
    entity.setFormKey("student_master");
    entity.setStatus("ACTIVE");
    entity.setAdmissionNo("ADM-1");
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("fullName", name);
    answers.put("classSection", "5-A");
    answers.put("bloodGroup", "O+");
    entity.setAnswers(answers);
    return entity;
  }
}
