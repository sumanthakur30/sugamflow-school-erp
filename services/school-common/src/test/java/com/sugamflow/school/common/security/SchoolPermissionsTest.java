package com.sugamflow.school.common.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sugamflow.school.common.tenant.TenantScope;
import java.util.Set;
import org.junit.jupiter.api.Test;

class SchoolPermissionsTest {

  private static TenantScope scope(String role, Set<String> perms) {
    return new TenantScope("demo-school", "main", "2025-26", "u1", role, perms);
  }

  @Test
  void parsesCommaAndWhitespaceSeparatedHeaderToUpperCase() {
    assertEquals(
        Set.of("MANAGE_INSTITUTION_SETTINGS", "COLLECT_FEE", "MARK_ATTENDANCE"),
        SchoolPermissions.parse(" manage_institution_settings, COLLECT_FEE ,,mark_attendance "));
    assertEquals(Set.of("A", "B"), SchoolPermissions.parse("a b"));
  }

  @Test
  void blankOrMissingHeaderIsEmpty() {
    assertTrue(SchoolPermissions.parse(null).isEmpty());
    assertTrue(SchoolPermissions.parse("   ").isEmpty());
    assertTrue(SchoolPermissions.parse(",").isEmpty());
  }

  @Test
  void legacyFiveArgScopeHasNoPermissions() {
    TenantScope legacy = new TenantScope("demo-school", "main", "2025-26", "u1", "TEACHER");
    assertTrue(legacy.permissions().isEmpty());
    assertFalse(legacy.hasPermission("MARK_ATTENDANCE"));
  }

  @Test
  void scopePermissionLookupIsCaseInsensitiveAndImmutable() {
    TenantScope s = scope("TEACHER", Set.of("MARK_ATTENDANCE"));
    assertTrue(s.hasPermission("mark_attendance"));
    assertFalse(s.hasPermission(null));
    assertThrows(UnsupportedOperationException.class, () -> s.permissions().add("X"));
  }

  @Test
  void everyExistingAdminRoleKeepsConfigAccess() {
    for (String role :
        new String[] {
          "SHOP_OWNER", "SUPER_ADMIN", "ADMIN", "PRINCIPAL", "OWNER", "SCHOOL_OWNER", "SCHOOL_ADMIN",
          "shop owner", "Shop-Owner"
        }) {
      assertTrue(
          SchoolPermissions.canManageInstitutionSettings(scope(role, Set.of())), "role " + role);
    }
  }

  @Test
  void nonAdminRolesNeedTheExplicitPermission() {
    for (String role : new String[] {"TEACHER", "ACCOUNTANT", "RECEPTION", "PARENT", "STUDENT", "", null}) {
      assertFalse(SchoolPermissions.canManageInstitutionSettings(scope(role, Set.of())), "role " + role);
    }
    assertTrue(
        SchoolPermissions.canManageInstitutionSettings(
            scope("ACCOUNTANT", Set.of(SchoolPermissions.MANAGE_INSTITUTION_SETTINGS))));
    assertFalse(
        SchoolPermissions.canManageInstitutionSettings(scope("ACCOUNTANT", Set.of("COLLECT_FEE"))));
    assertFalse(SchoolPermissions.canManageInstitutionSettings(null));
  }

  @Test
  void requireThrowsSecurityExceptionForNonAdmin() {
    assertThrows(
        SecurityException.class,
        () -> SchoolPermissions.requireInstitutionSettingsWrite(scope("TEACHER", Set.of())));
    SchoolPermissions.requireInstitutionSettingsWrite(scope("PRINCIPAL", Set.of()));
  }

  @Test
  void certificatesNeedAdminRoleOrExplicitPermissionAndNeverPortalRoles() {
    assertTrue(SchoolPermissions.canManageCertificates(scope("PRINCIPAL", Set.of())));
    assertTrue(
        SchoolPermissions.canManageCertificates(
            scope("TEACHER", Set.of(SchoolPermissions.MANAGE_CERTIFICATES))));
    assertFalse(SchoolPermissions.canManageCertificates(scope("TEACHER", Set.of())));
    assertFalse(
        SchoolPermissions.canManageCertificates(scope("TEACHER", Set.of("MANAGE_STUDENTS"))));
    assertFalse(
        SchoolPermissions.canManageCertificates(
            scope("PARENT", Set.of(SchoolPermissions.MANAGE_CERTIFICATES))));
    assertFalse(SchoolPermissions.canManageCertificates(null));
    assertThrows(
        SecurityException.class,
        () -> SchoolPermissions.requireManageCertificates(scope("ACCOUNTANT", Set.of())));
    SchoolPermissions.requireManageCertificates(scope("ADMIN", Set.of()));
  }

  @Test
  void admissionsNeedAdminRoleOrExplicitPermissionAndNeverPortalRoles() {
    assertTrue(SchoolPermissions.canManageAdmissions(scope("PRINCIPAL", Set.of())));
    assertTrue(
        SchoolPermissions.canManageAdmissions(
            scope("RECEPTION", Set.of(SchoolPermissions.MANAGE_ADMISSIONS))));
    assertFalse(SchoolPermissions.canManageAdmissions(scope("TEACHER", Set.of())));
    assertFalse(
        SchoolPermissions.canManageAdmissions(scope("TEACHER", Set.of("MANAGE_STUDENTS"))));
    assertFalse(
        SchoolPermissions.canManageAdmissions(
            scope("PARENT", Set.of(SchoolPermissions.MANAGE_ADMISSIONS))));
    assertFalse(SchoolPermissions.canManageAdmissions(null));
    assertThrows(
        SecurityException.class,
        () -> SchoolPermissions.requireManageAdmissions(scope("ACCOUNTANT", Set.of())));
    SchoolPermissions.requireManageAdmissions(scope("ADMIN", Set.of()));
  }

  @Test
  void studentsNeedAdminRoleOrExplicitPermissionAndNeverPortalRoles() {
    assertTrue(SchoolPermissions.canManageStudents(scope("PRINCIPAL", Set.of())));
    assertTrue(SchoolPermissions.canManageStudents(scope("SCHOOL_ADMIN", Set.of())));
    assertTrue(
        SchoolPermissions.canManageStudents(
            scope("RECEPTION", Set.of(SchoolPermissions.MANAGE_STUDENTS))));
    assertFalse(SchoolPermissions.canManageStudents(scope("TEACHER", Set.of())));
    assertFalse(
        SchoolPermissions.canManageStudents(scope("TEACHER", Set.of("MANAGE_ADMISSIONS"))));
    assertFalse(
        SchoolPermissions.canManageStudents(
            scope("PARENT", Set.of(SchoolPermissions.MANAGE_STUDENTS))));
    assertFalse(
        SchoolPermissions.canManageStudents(
            scope("STUDENT", Set.of(SchoolPermissions.MANAGE_STUDENTS))));
    assertFalse(SchoolPermissions.canManageStudents(null));
    assertThrows(
        SecurityException.class,
        () -> SchoolPermissions.requireManageStudents(scope("ACCOUNTANT", Set.of())));
    SchoolPermissions.requireManageStudents(scope("ADMIN", Set.of()));
    SchoolPermissions.requireManageStudents(
        scope("TEACHER", Set.of(SchoolPermissions.MANAGE_STUDENTS)));
  }

  @Test
  void academicStructureNeedsAdminRoleOrExplicitPermissionAndNeverAdmissionsOrPortal() {
    assertTrue(SchoolPermissions.canManageAcademicStructure(scope("PRINCIPAL", Set.of())));
    assertTrue(SchoolPermissions.canManageAcademicStructure(scope("SCHOOL_ADMIN", Set.of())));
    assertTrue(
        SchoolPermissions.canManageAcademicStructure(
            scope("TEACHER", Set.of(SchoolPermissions.MANAGE_ACADEMIC_STRUCTURE))));
    assertFalse(SchoolPermissions.canManageAcademicStructure(scope("TEACHER", Set.of())));
    assertFalse(
        SchoolPermissions.canManageAcademicStructure(
            scope("RECEPTION", Set.of(SchoolPermissions.MANAGE_ADMISSIONS))));
    assertFalse(
        SchoolPermissions.canManageAcademicStructure(
            scope("ACCOUNTANT", Set.of(SchoolPermissions.MANAGE_STUDENTS))));
    assertFalse(
        SchoolPermissions.canManageAcademicStructure(
            scope("PARENT", Set.of(SchoolPermissions.MANAGE_ACADEMIC_STRUCTURE))));
    assertFalse(SchoolPermissions.canManageAcademicStructure(null));
    assertThrows(
        SecurityException.class,
        () ->
            SchoolPermissions.requireManageAcademicStructure(
                scope("RECEPTION", Set.of(SchoolPermissions.MANAGE_ADMISSIONS))));
    SchoolPermissions.requireManageAcademicStructure(scope("ADMIN", Set.of()));
    SchoolPermissions.requireManageAcademicStructure(
        scope("STAFF", Set.of(SchoolPermissions.MANAGE_ACADEMIC_STRUCTURE)));
  }

  @Test
  void attendanceOperatorNeedsAdminRoleOrAttendancePermissionAndNeverPortalRoles() {
    assertTrue(SchoolPermissions.canOperateAttendance(scope("PRINCIPAL", Set.of())));
    assertTrue(SchoolPermissions.canOperateAttendance(scope("TEACHER", Set.of("MARK_ATTENDANCE"))));
    assertFalse(SchoolPermissions.canOperateAttendance(scope("TEACHER", Set.of())));
    assertFalse(SchoolPermissions.canOperateAttendance(scope(null, Set.of("MARK_ATTENDANCE"))));
    assertFalse(SchoolPermissions.canOperateAttendance(scope("PARENT", Set.of("MARK_ATTENDANCE"))));
    assertFalse(SchoolPermissions.canOperateAttendance(scope("STUDENT", Set.of("MARK_ATTENDANCE"))));
    assertFalse(SchoolPermissions.canOperateAttendance(null));
  }

  @Test
  void attendanceDeviceAdminIsConfigAdminOnly() {
    SchoolPermissions.requireAttendanceDeviceAdmin(scope("ADMIN", Set.of()));
    SchoolPermissions.requireAttendanceDeviceAdmin(
        scope("ACCOUNTANT", Set.of("MANAGE_INSTITUTION_SETTINGS")));
    assertThrows(
        SecurityException.class,
        () -> SchoolPermissions.requireAttendanceDeviceAdmin(scope("TEACHER", Set.of("MARK_ATTENDANCE"))));
    assertThrows(
        SecurityException.class,
        () ->
            SchoolPermissions.requireAttendanceDeviceAdmin(
                scope("PARENT", Set.of("MANAGE_INSTITUTION_SETTINGS"))));
  }
}
