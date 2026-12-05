package com.sugamflow.school.attendance.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.attendance.integration.AcademicClient;
import com.sugamflow.school.attendance.integration.ConfigEngineClient;
import com.sugamflow.school.attendance.persistence.entity.BiometricEnrollmentEntity;
import com.sugamflow.school.attendance.persistence.repo.AttendanceSessionRepository;
import com.sugamflow.school.attendance.persistence.repo.BiometricEnrollmentRepository;
import com.sugamflow.school.attendance.persistence.repo.BiometricRuleRepository;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class AutoAbsentSkipRulesTest {

  @Mock private ConfigEngineClient engines;
  @Mock private AcademicClient academic;
  @Mock private AttendanceRosterService roster;
  @Mock private StaffAttendanceService staffAttendance;
  @Mock private BiometricRuleRepository rules;
  @Mock private BiometricEnrollmentRepository enrollments;
  @Mock private AttendanceSessionRepository sessions;
  @InjectMocks private AutoAbsentService service;

  @AfterEach
  void clear() {
    TenantContext.clear();
  }

  @Test
  void skipsStudentsAlreadyMarkedAndMarksUnmarkedOnly() {
    TenantContext.set(new TenantScope("demo", "main", "2025-26", "admin", "ADMIN"));
    // 00:00 is always at-or-before "now" after midnight in Asia/Kolkata.
    when(engines.getModuleSettings(any(), eq("attendance")))
        .thenReturn(
            Map.of(
                "settings",
                Map.of(
                    "enableAttendanceRules",
                    true,
                    "autoAbsentStudentAfter",
                    "00:00",
                    "autoAbsentStaffAfter",
                    "")));
    UUID sectionId = UUID.randomUUID();
    when(academic.listSections(any()))
        .thenReturn(List.of(Map.of("id", sectionId.toString(), "name", "A")));
    when(roster.roster(eq(sectionId), any(), eq(null)))
        .thenReturn(
            Map.of(
                "session",
                Map.of("status", "DRAFT"),
                "students",
                List.of(
                    Map.of(
                        "studentId",
                        UUID.randomUUID().toString(),
                        "admissionNo",
                        "ADM-1",
                        "studentName",
                        "Asha",
                        "markStatus",
                        "PRESENT"),
                    Map.of(
                        "studentId",
                        UUID.randomUUID().toString(),
                        "admissionNo",
                        "ADM-2",
                        "studentName",
                        "Ravi"))));
    when(roster.bulkMark(any())).thenReturn(Map.of("markCount", 1));

    Map<String, Object> out = service.runForCurrentTenant();
    assertEquals(1, out.get("studentsMarked"));
    verify(roster).bulkMark(any());
  }

  @Test
  void skipsStaffWhenAlreadyMarkedForDay() {
    TenantContext.set(new TenantScope("demo", "main", "2025-26", "admin", "ADMIN"));
    when(engines.getModuleSettings(any(), eq("attendance")))
        .thenReturn(
            Map.of(
                "settings",
                Map.of(
                    "enableAttendanceRules",
                    true,
                    "autoAbsentStudentAfter",
                    "23:59",
                    "autoAbsentStaffAfter",
                    "00:00")));
    String today = LocalDate.now(AttendanceMarkRules.ZONE).toString();
    when(staffAttendance.sheet(any()))
        .thenReturn(
            Map.of(
                "submitted",
                false,
                "marks",
                List.of(Map.of("staffId", "S1", "date", today, "status", "PRESENT"))));
    BiometricEnrollmentEntity enrollment = new BiometricEnrollmentEntity();
    enrollment.setPersonType("STAFF");
    enrollment.setStatus("ACTIVE");
    enrollment.setPersonId("S1");
    enrollment.setEnrollmentCode("S1");
    enrollment.setDisplayName("Teacher");
    enrollment.setBranchId("main");
    when(enrollments.findByOrganizationIdOrderByDisplayNameAsc("demo"))
        .thenReturn(List.of(enrollment));

    Map<String, Object> out = service.runForCurrentTenant();
    assertEquals(0, out.get("staffMarked"));
    verify(staffAttendance, never()).markAutoAbsentIfMissing(any(), any(), any(), any(), any());
  }
}
