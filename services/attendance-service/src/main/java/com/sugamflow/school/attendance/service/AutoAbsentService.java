package com.sugamflow.school.attendance.service;

import com.sugamflow.school.attendance.integration.AcademicClient;
import com.sugamflow.school.attendance.integration.ConfigEngineClient;
import com.sugamflow.school.attendance.persistence.entity.BiometricEnrollmentEntity;
import com.sugamflow.school.attendance.persistence.entity.BiometricRuleEntity;
import com.sugamflow.school.attendance.persistence.repo.AttendanceSessionRepository;
import com.sugamflow.school.attendance.persistence.repo.BiometricEnrollmentRepository;
import com.sugamflow.school.attendance.persistence.repo.BiometricRuleRepository;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Marks unmarked students/staff ABSENT after configured clock times (D4). Skip-if-marked;
 * respects enableAttendanceRules and LOCKED sessions.
 */
@Service
public class AutoAbsentService {

  private static final Logger log = LoggerFactory.getLogger(AutoAbsentService.class);

  private final ConfigEngineClient engines;
  private final AcademicClient academic;
  private final AttendanceRosterService roster;
  private final StaffAttendanceService staffAttendance;
  private final BiometricRuleRepository rules;
  private final BiometricEnrollmentRepository enrollments;
  private final AttendanceSessionRepository sessions;

  public AutoAbsentService(
      ConfigEngineClient engines,
      AcademicClient academic,
      AttendanceRosterService roster,
      StaffAttendanceService staffAttendance,
      BiometricRuleRepository rules,
      BiometricEnrollmentRepository enrollments,
      AttendanceSessionRepository sessions) {
    this.engines = engines;
    this.academic = academic;
    this.roster = roster;
    this.staffAttendance = staffAttendance;
    this.rules = rules;
    this.enrollments = enrollments;
    this.sessions = sessions;
  }

  /** Scheduled sweep across known tenant scopes. */
  public Map<String, Object> runAllTenants() {
    int orgs = 0;
    int students = 0;
    int staff = 0;
    for (TenantKey key : discoverTenantKeys()) {
      TenantScope previous = TenantContext.get().orElse(null);
      TenantContext.set(
          new TenantScope(key.org(), key.branch(), key.session(), "system", "ADMIN"));
      try {
        Map<String, Object> result = runForCurrentTenant();
        orgs++;
        students += intVal(result.get("studentsMarked"));
        staff += intVal(result.get("staffMarked"));
      } catch (RuntimeException ex) {
        log.warn(
            "Auto-absent skipped for org={} branch={}: {}",
            key.org(),
            key.branch(),
            ex.getMessage());
      } finally {
        if (previous == null) {
          TenantContext.clear();
        } else {
          TenantContext.set(previous);
        }
      }
    }
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("tenantScopes", orgs);
    out.put("studentsMarked", students);
    out.put("staffMarked", staff);
    return out;
  }

  @Transactional
  public Map<String, Object> runForCurrentTenant() {
    TenantScope scope = TenantContext.require();
    Map<String, Object> settings = moduleSettings(engines.getModuleSettings(scope, "attendance"));
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("organizationId", scope.organizationId());
    out.put("branchId", scope.branchId());
    out.putAll(AttendanceMarkRules.titles(settings));
    if (!AttendanceMarkRules.rulesEnabled(settings)) {
      out.put("skipped", "rulesDisabled");
      out.put("studentsMarked", 0);
      out.put("staffMarked", 0);
      return out;
    }
    LocalTime now = LocalTime.now(AttendanceMarkRules.ZONE);
    LocalDate today = LocalDate.now(AttendanceMarkRules.ZONE);
    int students = 0;
    int staff = 0;
    String studentAfter = text(settings.get("autoAbsentStudentAfter"));
    if (AttendanceMarkRules.pastAutoAbsent(studentAfter, now)) {
      students = markStudentsAbsent(scope, today);
    }
    String staffAfter = text(settings.get("autoAbsentStaffAfter"));
    if (AttendanceMarkRules.pastAutoAbsent(staffAfter, now)) {
      staff = markStaffAbsent(scope, today);
    }
    out.put("studentsMarked", students);
    out.put("staffMarked", staff);
    out.put("autoAbsentStudentAfter", studentAfter);
    out.put("autoAbsentStaffAfter", staffAfter == null ? "" : staffAfter);
    out.put("asOf", now.toString());
    return out;
  }

  @SuppressWarnings("unchecked")
  private int markStudentsAbsent(TenantScope scope, LocalDate today) {
    int marked = 0;
    List<Map<String, Object>> sections;
    try {
      sections = academic.listSections(scope);
    } catch (RuntimeException ex) {
      log.warn("Auto-absent student listSections failed: {}", ex.getMessage());
      return 0;
    }
    for (Map<String, Object> section : sections) {
      UUID sectionId = parseUuid(section.get("id"));
      if (sectionId == null) {
        continue;
      }
      Map<String, Object> rosterView;
      try {
        rosterView = roster.roster(sectionId, today, null);
      } catch (RuntimeException ex) {
        continue;
      }
      Object sessionObj = rosterView.get("session");
      if (sessionObj instanceof Map<?, ?> sessionMap
          && "LOCKED".equalsIgnoreCase(String.valueOf(sessionMap.get("status")))) {
        continue;
      }
      Object studentsRaw = rosterView.get("students");
      if (!(studentsRaw instanceof List<?> list)) {
        continue;
      }
      List<Map<String, Object>> toMark = new ArrayList<>();
      for (Object row : list) {
        if (!(row instanceof Map<?, ?> m)) {
          continue;
        }
        Object existing = m.get("markStatus");
        if (existing != null && !String.valueOf(existing).isBlank() && !"null".equalsIgnoreCase(String.valueOf(existing))) {
          continue;
        }
        Map<String, Object> mark = new LinkedHashMap<>();
        mark.put("studentId", m.get("studentId"));
        mark.put("admissionNo", m.get("admissionNo"));
        mark.put("studentName", m.get("studentName"));
        mark.put("status", "ABSENT");
        mark.put("remark", "AUTO_ABSENT");
        toMark.add(mark);
      }
      if (toMark.isEmpty()) {
        continue;
      }
      try {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("sectionId", sectionId.toString());
        body.put("date", today.toString());
        body.put("marks", toMark);
        roster.bulkMark(body);
        marked += toMark.size();
      } catch (RuntimeException ex) {
        log.warn("Auto-absent bulkMark failed for section {}: {}", sectionId, ex.getMessage());
      }
    }
    return marked;
  }

  private int markStaffAbsent(TenantScope scope, LocalDate today) {
    int marked = 0;
    String month = YearMonth.from(today).toString();
    Map<String, Object> sheet;
    try {
      sheet = staffAttendance.sheet(month);
    } catch (RuntimeException ex) {
      return 0;
    }
    if (Boolean.TRUE.equals(sheet.get("submitted"))) {
      return 0;
    }
    Set<String> already = new LinkedHashSet<>();
    Object marksRaw = sheet.get("marks");
    if (marksRaw instanceof List<?> list) {
      for (Object row : list) {
        if (row instanceof Map<?, ?> m
            && today.toString().equals(String.valueOf(m.get("date")))) {
          already.add(String.valueOf(m.get("staffId")));
        }
      }
    }
    for (BiometricEnrollmentEntity enrollment :
        enrollments.findByOrganizationIdOrderByDisplayNameAsc(scope.organizationId())) {
      if (!"STAFF".equalsIgnoreCase(enrollment.getPersonType())) {
        continue;
      }
      if (enrollment.getStatus() != null
          && !"ACTIVE".equalsIgnoreCase(enrollment.getStatus())) {
        continue;
      }
      String branch = scope.branchId() == null ? "" : scope.branchId().trim();
      String enBranch = enrollment.getBranchId() == null ? "" : enrollment.getBranchId().trim();
      if (!branch.isBlank() && !enBranch.isBlank() && !branch.equals(enBranch)) {
        continue;
      }
      String staffId =
          enrollment.getPersonId() != null && !enrollment.getPersonId().isBlank()
              ? enrollment.getPersonId()
              : enrollment.getEnrollmentCode();
      if (staffId == null || staffId.isBlank() || already.contains(staffId)) {
        continue;
      }
      try {
        staffAttendance.markAutoAbsentIfMissing(
            scope.organizationId(),
            branch.isBlank() ? enBranch : branch,
            today,
            staffId,
            enrollment.getDisplayName());
        already.add(staffId);
        marked++;
      } catch (RuntimeException ex) {
        log.warn("Auto-absent staff failed for {}: {}", staffId, ex.getMessage());
      }
    }
    return marked;
  }

  private Set<TenantKey> discoverTenantKeys() {
    Set<TenantKey> keys = new LinkedHashSet<>();
    for (BiometricRuleEntity rule : rules.findAll()) {
      if (rule.getOrganizationId() == null || rule.getOrganizationId().isBlank()) {
        continue;
      }
      keys.add(
          new TenantKey(
              rule.getOrganizationId(),
              rule.getBranchId() == null ? "" : rule.getBranchId(),
              ""));
    }
    for (String org : sessions.findDistinctOrganizationIds()) {
      if (org != null && !org.isBlank()) {
        keys.add(new TenantKey(org, "", ""));
      }
    }
    return keys;
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> moduleSettings(Map<String, Object> module) {
    if (module == null) {
      return Map.of();
    }
    Object settings = module.get("settings");
    if (settings instanceof Map<?, ?> map) {
      return (Map<String, Object>) map;
    }
    return module;
  }

  private static String text(Object raw) {
    if (raw == null) {
      return null;
    }
    String s = String.valueOf(raw).trim();
    return s.isEmpty() || "null".equalsIgnoreCase(s) ? null : s;
  }

  private static UUID parseUuid(Object raw) {
    if (raw == null) {
      return null;
    }
    try {
      return UUID.fromString(String.valueOf(raw).trim());
    } catch (Exception ex) {
      return null;
    }
  }

  private static int intVal(Object raw) {
    if (raw instanceof Number n) {
      return n.intValue();
    }
    try {
      return Integer.parseInt(String.valueOf(raw));
    } catch (Exception ex) {
      return 0;
    }
  }

  private record TenantKey(String org, String branch, String session) {}
}
