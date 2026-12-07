package com.sugamflow.school.common.security;

import com.sugamflow.school.common.tenant.TenantScope;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * School permission codes carried in the gateway {@code X-Auth-Permissions} header, plus the
 * role-or-permission checks used by write guards. Role checks stay additive: every role that can
 * manage configuration today keeps working, and a permission grant only widens access.
 */
public final class SchoolPermissions {

  public static final String HEADER = "X-Auth-Permissions";

  public static final String MANAGE_ADMISSIONS = "MANAGE_ADMISSIONS";
  public static final String MANAGE_STUDENTS = "MANAGE_STUDENTS";
  public static final String MARK_ATTENDANCE = "MARK_ATTENDANCE";
  public static final String ENTER_MARKS = "ENTER_MARKS";
  public static final String PUBLISH_RESULTS = "PUBLISH_RESULTS";
  public static final String COLLECT_FEE = "COLLECT_FEE";
  public static final String MANAGE_FEE_STRUCTURES = "MANAGE_FEE_STRUCTURES";
  public static final String APPROVE_CONCESSION = "APPROVE_CONCESSION";
  public static final String MANAGE_STAFF = "MANAGE_STAFF";
  public static final String MANAGE_PAYROLL = "MANAGE_PAYROLL";
  public static final String MANAGE_INSTITUTION_SETTINGS = "MANAGE_INSTITUTION_SETTINGS";
  /** Issue / revoke / school-wide certificate register (CM-6). Designer stays institution settings. */
  public static final String MANAGE_CERTIFICATES = "MANAGE_CERTIFICATES";
  /**
   * Class / section / subject / teaching-assignment writes (CSM-3 / D6). Does not include
   * {@link #MANAGE_ADMISSIONS} — admission ops never get structure write from that code alone.
   */
  public static final String MANAGE_ACADEMIC_STRUCTURE = "MANAGE_ACADEMIC_STRUCTURE";
  public static final String EXPORT_SENSITIVE_DATA = "EXPORT_SENSITIVE_DATA";

  /** {@link PersonaRoles#ELEVATED} plus school owner/admin template codes used by live logins. */
  public static final Set<String> CONFIG_ADMIN_ROLES =
      Stream.concat(
              PersonaRoles.ELEVATED.stream(), Stream.of("OWNER", "SCHOOL_OWNER", "SCHOOL_ADMIN"))
          .collect(Collectors.toUnmodifiableSet());

  private SchoolPermissions() {}

  /** Comma or whitespace separated header value → upper-case codes (never null). */
  public static Set<String> parse(String headerValue) {
    if (headerValue == null || headerValue.isBlank()) {
      return Set.of();
    }
    return Arrays.stream(headerValue.split("[,\\s]+"))
        .map(String::trim)
        .filter(s -> !s.isEmpty())
        .map(s -> s.toUpperCase(Locale.ROOT))
        .collect(Collectors.toCollection(LinkedHashSet::new));
  }

  public static boolean has(TenantScope scope, String code) {
    return scope != null && scope.hasPermission(code);
  }

  /** Normalizes {@code "Shop Owner"} / {@code "shop-owner"} to {@code SHOP_OWNER}. */
  public static String normalizeRole(String roleCode) {
    return PersonaRoles.normalize(roleCode).replace(' ', '_').replace('-', '_');
  }

  public static boolean isConfigAdminRole(String roleCode) {
    return CONFIG_ADMIN_ROLES.contains(normalizeRole(roleCode));
  }

  public static boolean canManageInstitutionSettings(TenantScope scope) {
    if (scope == null) {
      return false;
    }
    return isConfigAdminRole(scope.roleCode()) || scope.hasPermission(MANAGE_INSTITUTION_SETTINGS);
  }

  public static void requireInstitutionSettingsWrite(TenantScope scope) {
    if (!canManageInstitutionSettings(scope)) {
      String role = scope == null || scope.roleCode() == null ? "" : scope.roleCode();
      throw new SecurityException(
          "Configuration changes require an admin role or "
              + MANAGE_INSTITUTION_SETTINGS
              + " (role: "
              + role
              + ")");
    }
  }

  /**
   * Certificate issue / revoke / register: config admins, or holders of {@link #MANAGE_CERTIFICATES}.
   * Portal personas never qualify.
   */
  public static boolean canManageCertificates(TenantScope scope) {
    if (!isStaffScope(scope)) {
      return false;
    }
    return isConfigAdminRole(scope.roleCode()) || scope.hasPermission(MANAGE_CERTIFICATES);
  }

  public static void requireManageCertificates(TenantScope scope) {
    if (!canManageCertificates(scope)) {
      String role = scope == null || scope.roleCode() == null ? "" : scope.roleCode();
      throw new SecurityException(
          "Certificate issue/revoke requires "
              + MANAGE_CERTIFICATES
              + " or an admin role (role: "
              + role
              + ")");
    }
  }

  /**
   * Admission create / update / act / export: config admins, or holders of {@link #MANAGE_ADMISSIONS}.
   * Form Settings stay on {@link #MANAGE_INSTITUTION_SETTINGS}. Portal personas never qualify.
   */
  public static boolean canManageAdmissions(TenantScope scope) {
    if (!isStaffScope(scope)) {
      return false;
    }
    return isConfigAdminRole(scope.roleCode()) || scope.hasPermission(MANAGE_ADMISSIONS);
  }

  public static void requireManageAdmissions(TenantScope scope) {
    if (!canManageAdmissions(scope)) {
      String role = scope == null || scope.roleCode() == null ? "" : scope.roleCode();
      throw new SecurityException(
          "Admission writes/export require "
              + MANAGE_ADMISSIONS
              + " or an admin role (role: "
              + role
              + ")");
    }
  }

  /**
   * Student writes / parent generate / promote·rollover (SPM-9 / D12): config admins, or holders of
   * {@link #MANAGE_STUDENTS}. Portal personas never qualify. Reads stay on staff + relationship
   * scopes; promotion-map settings stay on {@link #MANAGE_INSTITUTION_SETTINGS}.
   */
  public static boolean canManageStudents(TenantScope scope) {
    if (!isStaffScope(scope)) {
      return false;
    }
    return isConfigAdminRole(scope.roleCode()) || scope.hasPermission(MANAGE_STUDENTS);
  }

  public static void requireManageStudents(TenantScope scope) {
    if (!canManageStudents(scope)) {
      String role = scope == null || scope.roleCode() == null ? "" : scope.roleCode();
      throw new SecurityException(
          "Student writes require "
              + MANAGE_STUDENTS
              + " or an admin role (role: "
              + role
              + ")");
    }
  }

  /**
   * Academic structure writes (classes, sections, subjects, teaching assignments): config admins, or
   * holders of {@link #MANAGE_ACADEMIC_STRUCTURE}. {@link #MANAGE_ADMISSIONS} alone never qualifies.
   * Portal personas never qualify.
   */
  public static boolean canManageAcademicStructure(TenantScope scope) {
    if (!isStaffScope(scope)) {
      return false;
    }
    return isConfigAdminRole(scope.roleCode()) || scope.hasPermission(MANAGE_ACADEMIC_STRUCTURE);
  }

  public static void requireManageAcademicStructure(TenantScope scope) {
    if (!canManageAcademicStructure(scope)) {
      String role = scope == null || scope.roleCode() == null ? "" : scope.roleCode();
      throw new SecurityException(
          "Academic structure changes require "
              + MANAGE_ACADEMIC_STRUCTURE
              + " or an admin role (role: "
              + role
              + ")");
    }
  }

  /**
   * Staff who run attendance data (biometric punches, staff attendance sheets): config admins or
   * holders of {@link #MARK_ATTENDANCE}. Parents and students never qualify, whatever permissions a
   * token carries.
   */
  public static boolean canOperateAttendance(TenantScope scope) {
    if (!isStaffScope(scope)) {
      return false;
    }
    return isConfigAdminRole(scope.roleCode())
        || scope.hasPermission(MANAGE_INSTITUTION_SETTINGS)
        || scope.hasPermission(MARK_ATTENDANCE);
  }

  private static boolean isStaffScope(TenantScope scope) {
    return scope != null
        && scope.roleCode() != null
        && !scope.roleCode().isBlank()
        && !PersonaRoles.isPortalReadOnly(scope.roleCode());
  }

  public static void requireAttendanceOperator(TenantScope scope) {
    if (!canOperateAttendance(scope)) {
      throw new SecurityException(
          "Attendance data requires a staff role with " + MARK_ATTENDANCE + " or an admin role");
    }
  }

  /** Device registration, keys, commands and rules: config admins only. */
  public static void requireAttendanceDeviceAdmin(TenantScope scope) {
    if (!isStaffScope(scope) || !canManageInstitutionSettings(scope)) {
      throw new SecurityException(
          "Attendance device administration requires an admin role or "
              + MANAGE_INSTITUTION_SETTINGS);
    }
  }
}
