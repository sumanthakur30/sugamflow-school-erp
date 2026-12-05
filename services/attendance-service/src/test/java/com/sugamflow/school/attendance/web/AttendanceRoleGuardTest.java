package com.sugamflow.school.attendance.web;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

import com.sugamflow.school.attendance.integration.ConfigEngineClient;
import com.sugamflow.school.attendance.integration.NotificationDeliveryClient;
import com.sugamflow.school.attendance.persistence.repo.AttendanceCorrectionRepository;
import com.sugamflow.school.attendance.persistence.repo.AttendanceDeviceEventRepository;
import com.sugamflow.school.attendance.persistence.repo.AttendanceDeviceRepository;
import com.sugamflow.school.attendance.persistence.repo.AttendanceMarkRepository;
import com.sugamflow.school.attendance.persistence.repo.AttendanceSessionRepository;
import com.sugamflow.school.attendance.persistence.repo.BiometricAuditRepository;
import com.sugamflow.school.attendance.persistence.repo.BiometricCommandRepository;
import com.sugamflow.school.attendance.persistence.repo.BiometricDayRepository;
import com.sugamflow.school.attendance.persistence.repo.BiometricEnrollmentRepository;
import com.sugamflow.school.attendance.persistence.repo.BiometricEventRepository;
import com.sugamflow.school.attendance.persistence.repo.BiometricRuleRepository;
import com.sugamflow.school.attendance.persistence.repo.StaffAttendanceMonthRepository;
import com.sugamflow.school.attendance.service.AttendanceRecordService;
import com.sugamflow.school.attendance.service.BiometricAttendanceService;
import com.sugamflow.school.attendance.service.DeviceAdapterService;
import com.sugamflow.school.attendance.service.StaffAttendanceService;
import com.sugamflow.school.common.tenant.TenantFilter;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

/**
 * Every JWT-authenticated biometric, device-adapter and staff-attendance endpoint rejects portal
 * and unlinked roles before touching any repository. Device-key endpoints (/push, /iclock) are
 * intentionally not covered here.
 */
class AttendanceRoleGuardTest {

  private static final String ID = UUID.randomUUID().toString();

  private record Endpoint(HttpMethod method, String path, boolean deviceAdminOnly) {}

  private static final List<Endpoint> ENDPOINTS =
      List.of(
          new Endpoint(HttpMethod.GET, "/api/attendance/biometric/devices", false),
          new Endpoint(HttpMethod.POST, "/api/attendance/biometric/devices", true),
          new Endpoint(HttpMethod.PUT, "/api/attendance/biometric/devices/d1", true),
          new Endpoint(HttpMethod.DELETE, "/api/attendance/biometric/devices/d1", true),
          new Endpoint(HttpMethod.POST, "/api/attendance/biometric/devices/d1/key", true),
          new Endpoint(HttpMethod.DELETE, "/api/attendance/biometric/devices/d1/key", true),
          new Endpoint(HttpMethod.POST, "/api/attendance/biometric/devices/d1/commands", true),
          new Endpoint(HttpMethod.GET, "/api/attendance/biometric/health", false),
          new Endpoint(HttpMethod.GET, "/api/attendance/biometric/live", false),
          new Endpoint(HttpMethod.GET, "/api/attendance/biometric/enrollments", false),
          new Endpoint(HttpMethod.POST, "/api/attendance/biometric/enrollments", false),
          new Endpoint(
              HttpMethod.POST, "/api/attendance/biometric/enrollments/" + ID + "/disable", false),
          new Endpoint(HttpMethod.GET, "/api/attendance/biometric/events", false),
          new Endpoint(HttpMethod.POST, "/api/attendance/biometric/events/" + ID + "/retry", false),
          new Endpoint(
              HttpMethod.POST, "/api/attendance/biometric/events/" + ID + "/ignore", false),
          new Endpoint(HttpMethod.GET, "/api/attendance/biometric/rules", false),
          new Endpoint(HttpMethod.PUT, "/api/attendance/biometric/rules", true),
          new Endpoint(
              HttpMethod.POST, "/api/attendance/biometric/days/" + ID + "/corrections", false),
          new Endpoint(HttpMethod.GET, "/api/attendance/biometric/summary?date=2026-01-05", false),
          new Endpoint(
              HttpMethod.GET, "/api/attendance/biometric/reports/daily?date=2026-01-05", false),
          new Endpoint(
              HttpMethod.GET,
              "/api/attendance/biometric/reports/people?from=2026-01-01&to=2026-01-31",
              false),
          new Endpoint(HttpMethod.GET, "/api/attendance/devices/bootstrap", false),
          new Endpoint(HttpMethod.GET, "/api/attendance/devices", false),
          new Endpoint(HttpMethod.POST, "/api/attendance/devices", true),
          new Endpoint(HttpMethod.PUT, "/api/attendance/devices/d1", true),
          new Endpoint(HttpMethod.GET, "/api/attendance/devices/events", false),
          new Endpoint(HttpMethod.POST, "/api/attendance/devices/d1/events", false),
          new Endpoint(HttpMethod.POST, "/api/attendance/devices/d1/simulate", true),
          new Endpoint(HttpMethod.GET, "/api/attendance/staff/months/2026-01", false),
          new Endpoint(HttpMethod.PUT, "/api/attendance/staff/months/2026-01", false),
          new Endpoint(HttpMethod.POST, "/api/attendance/staff/months/2026-01/submit", false));

  private AttendanceDeviceRepository devices;
  private BiometricEventRepository biometricEvents;
  private BiometricEnrollmentRepository enrollments;
  private BiometricDayRepository days;
  private BiometricRuleRepository rules;
  private BiometricCommandRepository commands;
  private AttendanceDeviceEventRepository adapterEvents;
  private StaffAttendanceMonthRepository staffMonths;
  private ConfigEngineClient engines;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    devices = mock(AttendanceDeviceRepository.class);
    rules = mock(BiometricRuleRepository.class);
    enrollments = mock(BiometricEnrollmentRepository.class);
    biometricEvents = mock(BiometricEventRepository.class);
    days = mock(BiometricDayRepository.class);
    commands = mock(BiometricCommandRepository.class);
    adapterEvents = mock(AttendanceDeviceEventRepository.class);
    staffMonths = mock(StaffAttendanceMonthRepository.class);
    engines = mock(ConfigEngineClient.class);

    StaffAttendanceService staff = new StaffAttendanceService(staffMonths, engines);
    BiometricAttendanceService biometric =
        new BiometricAttendanceService(
            devices,
            rules,
            enrollments,
            biometricEvents,
            days,
            commands,
            mock(BiometricAuditRepository.class),
            mock(AttendanceCorrectionRepository.class),
            mock(AttendanceSessionRepository.class),
            mock(AttendanceMarkRepository.class),
            staff,
            mock(NotificationDeliveryClient.class));
    DeviceAdapterService adapters =
        new DeviceAdapterService(devices, adapterEvents, engines, mock(AttendanceRecordService.class));

    mvc =
        MockMvcBuilders.standaloneSetup(
                new BiometricAdminController(biometric),
                new DeviceAdapterController(adapters),
                new StaffAttendanceController(staff))
            .setControllerAdvice(new AttendanceExceptionHandler())
            .addFilters(new TenantFilter())
            .build();
  }

  private MockHttpServletRequestBuilder request(Endpoint e, String role, String permissions) {
    MockHttpServletRequestBuilder req =
        MockMvcRequestBuilders.request(e.method(), e.path())
            .header("X-Tenant-Id", "demo-school")
            .header("X-Branch-Id", "main")
            .header("X-User-Id", "u1")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"date\":\"2026-01-05\",\"marks\":[],\"enrollmentCode\":\"E1\"}");
    if (role != null) {
      req.header("X-Role-Code", role);
    }
    if (permissions != null) {
      req.header("X-Auth-Permissions", permissions);
    }
    return req;
  }

  /** Returns 403 when the guard rejects; any other value (or a downstream failure) means it passed. */
  private int statusFor(Endpoint e, String role, String permissions) throws Exception {
    try {
      return mvc.perform(request(e, role, permissions)).andReturn().getResponse().getStatus();
    } catch (Exception downstream) {
      return 599;
    }
  }

  private void assertForbiddenWithoutTouchingData(String role, String permissions) throws Exception {
    for (Endpoint e : ENDPOINTS) {
      assertEquals(
          403, statusFor(e, role, permissions), role + " must be forbidden on " + e.method() + " " + e.path());
    }
    verifyNoInteractions(
        devices,
        rules,
        enrollments,
        biometricEvents,
        days,
        commands,
        adapterEvents,
        staffMonths,
        engines);
  }

  @Test
  void parentCannotReadOrWriteAnyEndpoint() throws Exception {
    assertForbiddenWithoutTouchingData("PARENT", null);
  }

  @Test
  void parentWithForgedAttendancePermissionIsStillForbidden() throws Exception {
    assertForbiddenWithoutTouchingData("PARENT", "MARK_ATTENDANCE,MANAGE_INSTITUTION_SETTINGS");
  }

  @Test
  void guardianAndStudentCannotReadOrWriteAnyEndpoint() throws Exception {
    assertForbiddenWithoutTouchingData("GUARDIAN", "MARK_ATTENDANCE");
    assertForbiddenWithoutTouchingData("STUDENT", "MARK_ATTENDANCE");
  }

  @Test
  void unlinkedAndUnknownRolesAreForbidden() throws Exception {
    assertForbiddenWithoutTouchingData(null, null);
    assertForbiddenWithoutTouchingData("", null);
    assertForbiddenWithoutTouchingData("VISITOR", null);
  }

  @Test
  void staffWithoutAttendancePermissionIsForbidden() throws Exception {
    assertForbiddenWithoutTouchingData("TEACHER", null);
    assertForbiddenWithoutTouchingData("RECEPTION", "COLLECT_FEE");
  }

  @Test
  void adminRolesPassTheGuardOnEveryEndpoint() throws Exception {
    for (String role : new String[] {"SHOP_OWNER", "ADMIN", "PRINCIPAL", "SCHOOL_ADMIN"}) {
      for (Endpoint e : ENDPOINTS) {
        assertNotEquals(403, statusFor(e, role, null), role + " " + e.method() + " " + e.path());
      }
    }
  }

  @Test
  void settingsPermissionHolderIsTreatedAsDeviceAdmin() throws Exception {
    for (Endpoint e : ENDPOINTS) {
      assertNotEquals(
          403, statusFor(e, "ACCOUNTANT", "MANAGE_INSTITUTION_SETTINGS"), e.method() + " " + e.path());
    }
  }

  @Test
  void attendancePermissionHolderOperatesDataButCannotAdministerDevices() throws Exception {
    for (Endpoint e : ENDPOINTS) {
      int status = statusFor(e, "TEACHER", "MARK_ATTENDANCE");
      if (e.deviceAdminOnly()) {
        assertEquals(403, status, e.method() + " " + e.path());
      } else {
        assertNotEquals(403, status, e.method() + " " + e.path());
      }
    }
  }
}
