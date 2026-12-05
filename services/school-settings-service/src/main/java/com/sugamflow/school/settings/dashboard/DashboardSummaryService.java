package com.sugamflow.school.settings.dashboard;

import com.sugamflow.school.common.cache.TtlCache;
import com.sugamflow.school.common.security.PersonaRoles;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.service.SettingsConfigService;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;

/**
 * Aggregates sibling /summary payloads into one dashboard response and caches it briefly
 * (Default D5: in-process TTL cache keyed by org/branch/session/role/user).
 */
@Service
public class DashboardSummaryService {

  public static final long CACHE_TTL_SECONDS = 45L;

  private final DashboardSummaryClient client;
  private final SettingsConfigService configService;
  private final TtlCache<String, Map<String, Object>> cache =
      new TtlCache<>(Duration.ofSeconds(CACHE_TTL_SECONDS), 5_000);

  public DashboardSummaryService(
      DashboardSummaryClient client, SettingsConfigService configService) {
    this.client = client;
    this.configService = configService;
  }

  public Map<String, Object> summary(TenantScope scope, String requestedRole, boolean forceFresh) {
    String role = resolveRole(scope, requestedRole);
    String key = cacheKey(scope, role);
    if (forceFresh) {
      cache.invalidate(key);
    }
    boolean[] loaded = {false};
    Map<String, Object> hit =
        cache.get(
            key,
            ignored -> {
              loaded[0] = true;
              return build(scope, role);
            });
    if (hit == null) {
      Map<String, Object> built = build(scope, role);
      built.put("cached", false);
      built.put("cacheKey", key);
      return built;
    }
    Map<String, Object> copy = new LinkedHashMap<>(hit);
    copy.put("cached", !loaded[0]);
    copy.put("cacheKey", key);
    return copy;
  }

  /** Test helper: exposes cache size indirectly via whether a second load stays cached. */
  Map<String, Object> peekCache(String key) {
    return cache.get(key, ignored -> null);
  }

  void putCache(String key, Map<String, Object> value) {
    cache.get(key, ignored -> value);
  }

  void clearCache() {
    cache.clear();
  }

  static String cacheKey(TenantScope scope, String role) {
    return String.join(
        "|",
        nullToEmpty(scope.organizationId()),
        nullToEmpty(scope.branchId()),
        nullToEmpty(scope.academicSessionId()),
        PersonaRoles.normalize(role),
        nullToEmpty(scope.userId()));
  }

  private Map<String, Object> build(TenantScope scope, String role) {
    String persona = personaOf(role);
    Map<String, Object> config = configService.getRoleDashboard(scope.organizationId(), role);
    Set<String> sources = sourcesFor(persona, role);

    Map<String, Object> students = null;
    Map<String, Object> staff = null;
    Map<String, Object> fees = null;
    Map<String, Object> admissions = null;
    Map<String, Object> leads = null;
    Map<String, Object> attendance = null;
    Map<String, Object> teacherScope = null;
    Map<String, Object> accessScope = null;
    List<Map<String, Object>> mySlots = List.of();
    List<String> unavailable = new ArrayList<>();

    if (sources.contains("students")) {
      students = client.students(scope);
      if (students == null) unavailable.add("students");
    }
    if (sources.contains("staff")) {
      staff = client.staff(scope);
      if (staff == null) unavailable.add("staff");
    }
    if (sources.contains("fees")) {
      fees = client.fees(scope);
      if (fees == null) unavailable.add("fees");
    }
    if (sources.contains("admissions")) {
      admissions = client.admissions(scope);
      if (admissions == null) unavailable.add("admissions");
    }
    if (sources.contains("leads")) {
      leads = client.leads(scope);
      if (leads == null) unavailable.add("leads");
    }
    if (sources.contains("attendance")) {
      attendance = client.attendance(scope);
      if (attendance == null) unavailable.add("attendance");
    }
    if (sources.contains("teacherScope")) {
      teacherScope = client.teacherScope(scope);
      if (teacherScope == null) unavailable.add("teacherScope");
    }
    if (sources.contains("accessScope")) {
      accessScope = client.accessScope(scope);
      if (accessScope == null) unavailable.add("accessScope");
    }
    if (sources.contains("mySlots")) {
      mySlots = client.mySlots(scope);
    }

    Map<String, Object> exceptions = new LinkedHashMap<>();
    if (sources.contains("exceptions")) {
      if (sources.contains("exceptionFees")) {
        exceptions.put("fees", client.feeExceptions(scope));
      }
      if (sources.contains("exceptionAttendance")) {
        exceptions.put("attendance", client.attendanceExceptions(scope));
      }
      if (sources.contains("exceptionDocuments")) {
        exceptions.put("documents", client.expiringDocuments(scope));
      }
    }

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("role", role);
    out.put("persona", persona);
    out.put("config", config);
    out.put("generatedAt", Instant.now().toString());
    out.put("cacheTtlSeconds", CACHE_TTL_SECONDS);
    out.put("cached", false);
    out.put("students", students);
    out.put("staff", staff);
    out.put("fees", fees);
    out.put("finance", fees == null ? null : Map.of("kpis", financeKpis(fees), "summary", fees));
    out.put("admissions", admissions);
    out.put("leads", leads);
    out.put("attendance", attendance);
    out.put("teacherScope", teacherScope);
    out.put("accessScope", accessScope);
    out.put("mySlots", mySlots);
    out.put("exceptions", exceptions);
    out.put("unavailableSources", unavailable);
    out.put("kpis", buildKpis(persona, role, students, staff, fees, admissions, leads, attendance, teacherScope, accessScope, mySlots));
    return out;
  }

  private static Map<String, Object> financeKpis(Map<String, Object> fees) {
    Map<String, Object> kpis = new LinkedHashMap<>();
    kpis.put("feeIncome", fees.get("collectedThisMonth"));
    kpis.put("totalIncome", fees.get("collectedThisMonth"));
    kpis.put("pendingFees", fees.get("pendingFees"));
    kpis.put("overdueFees", fees.get("overdueFees"));
    kpis.put("collectedToday", fees.get("collectedToday"));
    kpis.put("totalCollected", fees.get("totalCollected"));
    kpis.put("cashAmount", fees.get("cashAmount"));
    kpis.put("onlineAmount", fees.get("onlineAmount"));
    kpis.put("otherAmount", fees.get("otherAmount"));
    return kpis;
  }

  private static Map<String, Object> buildKpis(
      String persona,
      String role,
      Map<String, Object> students,
      Map<String, Object> staff,
      Map<String, Object> fees,
      Map<String, Object> admissions,
      Map<String, Object> leads,
      Map<String, Object> attendance,
      Map<String, Object> teacherScope,
      Map<String, Object> accessScope,
      List<Map<String, Object>> mySlots) {
    Map<String, Object> kpis = new LinkedHashMap<>();
    kpis.put("activeStudents", students == null ? null : students.get("active"));
    kpis.put("inactiveStudents", students == null ? null : students.get("inactive"));
    kpis.put("activeStaff", staff == null ? null : staff.get("active"));
    kpis.put("inactiveStaff", staff == null ? null : staff.get("inactive"));
    kpis.put(
        "admissionsInReview",
        admissions == null ? null : admissions.getOrDefault("inProgress", admissions.get("total")));
    kpis.put("leadsTotal", leads == null ? null : leads.get("total"));
    kpis.put(
        "leadsToday",
        leads == null ? null : nested(leads, "counts", "NEW"));
    kpis.put("attendanceMarkedSections", attendance == null ? null : attendance.get("markedSections"));
    kpis.put("attendanceTotalSections", attendance == null ? null : attendance.get("totalSections"));
    kpis.put("attendancePercent", attendance == null ? null : attendance.get("presentPercent"));
    kpis.put("attendanceRecords", attendance == null ? null : attendance.get("recordCount"));
    kpis.put("collectedToday", fees == null ? null : fees.get("collectedToday"));
    kpis.put("collectedThisMonth", fees == null ? null : fees.get("collectedThisMonth"));
    kpis.put("totalCollected", fees == null ? null : fees.get("totalCollected"));
    kpis.put("pendingFees", fees == null ? null : fees.get("pendingFees"));
    kpis.put("overdueFees", fees == null ? null : fees.get("overdueFees"));
    kpis.put("pendingCount", fees == null ? null : fees.get("pendingCount"));
    kpis.put("cashAmount", fees == null ? null : fees.get("cashAmount"));
    kpis.put("onlineAmount", fees == null ? null : fees.get("onlineAmount"));
    int sections =
        teacherScope != null && teacherScope.get("sectionIds") instanceof List<?> list
            ? list.size()
            : 0;
    kpis.put("assignedSections", sections);
    kpis.put("scopedStudents", accessScope == null ? null : accessScope.get("studentCount"));
    kpis.put("timetableSlots", mySlots == null ? 0 : mySlots.size());
    kpis.put("persona", persona);
    kpis.put("role", role);
    return kpis;
  }

  @SuppressWarnings("unchecked")
  private static Object nested(Map<String, Object> root, String a, String b) {
    Object mid = root.get(a);
    if (mid instanceof Map<?, ?> map) {
      return ((Map<String, Object>) map).get(b);
    }
    return null;
  }

  private static Set<String> sourcesFor(String persona, String role) {
    return switch (persona) {
      case "SUPER_ADMIN", "OWNER" -> Set.of(
          "students",
          "staff",
          "fees",
          "admissions",
          "leads",
          "attendance",
          "exceptions",
          "exceptionFees",
          "exceptionAttendance",
          "exceptionDocuments");
      case "RECEPTION" -> Set.of("students", "admissions", "leads", "attendance", "staff");
      case "ACCOUNTANT" -> Set.of("fees", "exceptions", "exceptionFees");
      case "TEACHER" -> Set.of("teacherScope", "accessScope", "mySlots", "attendance");
      case "PARENT", "STUDENT" -> Set.of("accessScope", "attendance");
      default -> Set.of("students", "attendance", "admissions");
    };
  }

  private static String personaOf(String role) {
    String key = PersonaRoles.normalize(role);
    return switch (key) {
      case "SUPER_ADMIN" -> "SUPER_ADMIN";
      case "SHOP_OWNER", "OWNER", "ADMIN", "PRINCIPAL" -> "OWNER";
      case "RECEPTION", "RECEPTIONIST" -> "RECEPTION";
      case "ACCOUNTANT", "ACCOUNTS", "FINANCE" -> "ACCOUNTANT";
      case "TEACHER" -> "TEACHER";
      case "PARENT", "GUARDIAN" -> "PARENT";
      case "STUDENT" -> "STUDENT";
      default -> "STAFF";
    };
  }

  private static String resolveRole(TenantScope scope, String requestedRole) {
    String current = PersonaRoles.normalize(scope.roleCode());
    String requested = PersonaRoles.normalize(requestedRole);
    if (requested.isBlank()) {
      return current;
    }
    if (PersonaRoles.isElevated(current) || requested.equals(current)) {
      return requested;
    }
    return current;
  }

  private static String nullToEmpty(String value) {
    return value == null ? "" : value.trim();
  }
}
