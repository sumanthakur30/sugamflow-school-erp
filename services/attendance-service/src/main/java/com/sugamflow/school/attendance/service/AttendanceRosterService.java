package com.sugamflow.school.attendance.service;

import com.sugamflow.school.attendance.integration.AcademicClient;
import com.sugamflow.school.attendance.integration.ConfigEngineClient;
import com.sugamflow.school.attendance.integration.StudentAccessClient;
import com.sugamflow.school.attendance.integration.StudentDirectoryClient;
import com.sugamflow.school.attendance.persistence.entity.AttendanceMarkEntity;
import com.sugamflow.school.attendance.persistence.entity.AttendanceSessionEntity;
import com.sugamflow.school.attendance.persistence.repo.AttendanceMarkRepository;
import com.sugamflow.school.attendance.persistence.repo.AttendanceSessionRepository;
import com.sugamflow.school.attendance.web.AttendanceException;
import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.security.PersonaRoles;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Roster-first daily/period attendance on top of academic sections + student directory. */
@Service
public class AttendanceRosterService {

  private static final Set<String> MARK_STATUSES =
      Set.of("PRESENT", "ABSENT", "LATE", "LEAVE", "HALF_DAY");

  private final AttendanceSessionRepository sessions;
  private final AttendanceMarkRepository marks;
  private final StudentDirectoryClient directory;
  private final AcademicClient academic;
  private final StudentAccessClient studentAccess;
  private final AttendanceAlertService alerts;
  private final ConfigEngineClient engines;

  public AttendanceRosterService(
      AttendanceSessionRepository sessions,
      AttendanceMarkRepository marks,
      StudentDirectoryClient directory,
      AcademicClient academic,
      StudentAccessClient studentAccess,
      AttendanceAlertService alerts,
      ConfigEngineClient engines) {
    this.sessions = sessions;
    this.marks = marks;
    this.directory = directory;
    this.academic = academic;
    this.studentAccess = studentAccess;
    this.alerts = alerts;
    this.engines = engines;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> roster(UUID sectionId, LocalDate date, UUID periodId) {
    TenantScope scope = TenantContext.require();
    if (sectionId == null || date == null) {
      throw new AttendanceException("VALIDATION", "sectionId and date are required");
    }
    requireSectionAccess(scope, sectionId);

    Map<String, Object> section = academic.getSection(scope, sectionId.toString());
    if (section.isEmpty()) {
      throw new AttendanceException("NOT_FOUND", "Section not found");
    }
    String label =
        firstNonBlank(
            asString(section.get("studentLabel")),
            asString(section.get("name")),
            sectionId.toString());

    AttendanceSessionEntity session = findSession(scope.organizationId(), sectionId, date, periodId);
    Map<UUID, AttendanceMarkEntity> byStudent = new LinkedHashMap<>();
    Map<String, AttendanceMarkEntity> byAdmission = new LinkedHashMap<>();
    if (session != null) {
      for (AttendanceMarkEntity m : marks.findBySessionIdOrderByStudentNameAsc(session.getId())) {
        if (m.getStudentId() != null) {
          byStudent.put(m.getStudentId(), m);
        }
        if (m.getAdmissionNo() != null) {
          byAdmission.put(m.getAdmissionNo().toLowerCase(Locale.ROOT), m);
        }
      }
    }

    List<Map<String, Object>> students = new ArrayList<>();
    for (Map<String, Object> row : directory.listByClassSection(scope, label, 500)) {
      UUID studentId = parseUuid(row.get("id"));
      String admission = asString(row.get("admissionNo"));
      AttendanceMarkEntity existing =
          studentId != null
              ? byStudent.get(studentId)
              : (admission == null ? null : byAdmission.get(admission.toLowerCase(Locale.ROOT)));
      Map<String, Object> out = new LinkedHashMap<>();
      out.put("studentId", studentId == null ? null : studentId.toString());
      out.put("admissionNo", admission);
      out.put(
          "studentName",
          firstNonBlank(asString(row.get("fullName")), asString(row.get("studentName")), admission));
      out.put("classSection", firstNonBlank(asString(row.get("classSection")), label));
      out.put("photoUrl", asString(row.get("photoUrl")));
      out.put("markStatus", existing == null ? null : existing.getStatus());
      out.put("remark", existing == null ? null : existing.getRemark());
      students.add(out);
    }

    Map<String, Object> settings = moduleSettings(engines.getModuleSettings(scope, "attendance"));
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("sectionId", sectionId.toString());
    result.put("sectionLabel", label);
    result.put("date", date.toString());
    result.put("periodId", periodId == null ? null : periodId.toString());
    result.put("session", session == null ? null : sessionToMap(session));
    result.put("students", students);
    result.putAll(AttendanceMarkRules.titles(settings));
    return result;
  }

  /**
   * Class × date pending attendance matrix. Cells are NONE / DRAFT / SUBMITTED / LOCKED.
   * Unmarked (NONE) sections are listed first for one-click jump into the roster.
   */
  @Transactional(readOnly = true)
  public Map<String, Object> pendingGrid(LocalDate from, LocalDate to) {
    TenantScope scope = TenantContext.require();
    LocalDate end = to == null ? LocalDate.now() : to;
    LocalDate start = from == null ? end.minusDays(6) : from;
    if (start.isAfter(end)) {
      LocalDate swap = start;
      start = end;
      end = swap;
    }
    if (start.plusDays(31).isBefore(end)) {
      throw new AttendanceException("VALIDATION", "Pending grid range cannot exceed 31 days");
    }

    List<Map<String, Object>> sections = academic.listSections(scope);
    List<LocalDate> dates = new ArrayList<>();
    for (LocalDate cursor = start; !cursor.isAfter(end); cursor = cursor.plusDays(1)) {
      dates.add(cursor);
    }

    String branch = scope.branchId() == null ? "" : scope.branchId().trim();
    String session = scope.academicSessionId() == null ? "" : scope.academicSessionId().trim();
    List<AttendanceSessionEntity> found =
        sessions.findDailySessionsInRange(
            scope.organizationId(),
            branch,
            branch.isBlank(),
            session,
            session.isBlank(),
            start,
            end);
    Map<String, AttendanceSessionEntity> byKey = new HashMap<>();
    for (AttendanceSessionEntity row : found) {
      if (row.getSectionId() == null || row.getAttendanceDate() == null) {
        continue;
      }
      byKey.put(row.getSectionId() + "|" + row.getAttendanceDate(), row);
    }

    Map<String, Object> settings = moduleSettings(engines.getModuleSettings(scope, "attendance"));
    String cutoff = AttendanceMarkRules.resolveLateCutoff(settings);
    int escalationMinutes = intOr(settings.get("escalationMinutes"), 30);
    boolean pastCutoff =
        PendingAttendanceEscalationRules.isPastCutoff(cutoff, escalationMinutes);

    List<Map<String, Object>> rows = new ArrayList<>();
    List<Map<String, Object>> pending = new ArrayList<>();
    int unmarked = 0;
    int draft = 0;
    int submitted = 0;
    for (Map<String, Object> section : sections) {
      UUID sectionId = parseUuid(section.get("id"));
      if (sectionId == null) {
        continue;
      }
      String label =
          stringOr(
              section.get("label"),
              stringOr(
                  section.get("name"),
                  stringOr(section.get("classSection"), sectionId.toString())));
      Map<String, Object> row = new LinkedHashMap<>();
      row.put("sectionId", sectionId.toString());
      row.put("sectionLabel", label);
      row.put("className", section.get("className"));
      row.put("sectionName", section.get("sectionName"));
      Map<String, Object> cells = new LinkedHashMap<>();
      for (LocalDate day : dates) {
        AttendanceSessionEntity sessionRow = byKey.get(sectionId + "|" + day);
        String cellStatus = cellStatus(sessionRow);
        Map<String, Object> cell = new LinkedHashMap<>();
        cell.put("status", cellStatus);
        cell.put("sessionId", sessionRow == null ? null : sessionRow.getId());
        cell.put(
            "rosterPath",
            "/admin/attendance?sectionId=" + sectionId + "&date=" + day);
        cells.put(day.toString(), cell);
        if ("NONE".equals(cellStatus)) {
          unmarked++;
          if (day.equals(LocalDate.now()) || day.isBefore(LocalDate.now())) {
            Map<String, Object> jump = new LinkedHashMap<>();
            jump.put("sectionId", sectionId.toString());
            jump.put("sectionLabel", label);
            jump.put("date", day.toString());
            jump.put("rosterPath", cell.get("rosterPath"));
            pending.add(jump);
          }
        } else if ("DRAFT".equals(cellStatus)) {
          draft++;
        } else {
          submitted++;
        }
      }
      row.put("cells", cells);
      rows.add(row);
    }

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("from", start.toString());
    out.put("to", end.toString());
    out.put("dates", dates.stream().map(LocalDate::toString).toList());
    out.put("sections", rows);
    out.put("pending", pending);
    out.put("unmarkedCount", unmarked);
    out.put("draftCount", draft);
    out.put("submittedCount", submitted);
    out.put("lateCutoffTime", cutoff);
    out.put("markLateAfter", cutoff);
    out.put("escalationMinutes", escalationMinutes);
    out.put("pastCutoff", pastCutoff);
    out.put("totalSections", sections.size());
    out.putAll(AttendanceMarkRules.titles(settings));
    return out;
  }

  /** Campus-level today summary for the role dashboard aggregator. */
  @Transactional(readOnly = true)
  public Map<String, Object> campusSummary() {
    TenantScope scope = TenantContext.require();
    LocalDate today = LocalDate.now();
    String branch = scope.branchId() == null ? "" : scope.branchId().trim();
    String session = scope.academicSessionId() == null ? "" : scope.academicSessionId().trim();
    long markedSections =
        sessions.countMarkedSections(
            scope.organizationId(),
            branch,
            branch.isBlank(),
            session,
            session.isBlank(),
            today);
    long sessionCount =
        sessions.countSessionsForDay(
            scope.organizationId(),
            branch,
            branch.isBlank(),
            session,
            session.isBlank(),
            today);
    Instant since = today.atStartOfDay().toInstant(java.time.ZoneOffset.UTC);
    List<AttendanceMarkEntity> todayMarks =
        marks.findTop2000ByOrganizationIdAndMarkedAtAfterOrderByMarkedAtDesc(
            scope.organizationId(), since);
    long present = 0;
    long absent = 0;
    for (AttendanceMarkEntity mark : todayMarks) {
      String status = mark.getStatus() == null ? "" : mark.getStatus().trim().toUpperCase(Locale.ROOT);
      if ("PRESENT".equals(status) || "LATE".equals(status) || "HALF_DAY".equals(status)) {
        present += 1;
      } else if ("ABSENT".equals(status)) {
        absent += 1;
      }
    }
    long marked = present + absent;
    Integer presentPercent = marked > 0 ? (int) Math.round(present * 100.0 / marked) : null;
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("date", today.toString());
    out.put("markedSections", markedSections);
    out.put("totalSections", markedSections);
    out.put("sessionCount", sessionCount);
    out.put("recordCount", todayMarks.size());
    out.put("totalElements", todayMarks.size());
    out.put("presentCount", present);
    out.put("absentCount", absent);
    out.put("presentPercent", presentPercent);
    out.put("items", List.of());
    return out;
  }

  /**
   * Lightweight dependency probe for academic hard-delete guards (CSR-4 / D4a). Staff-only; no
   * academic round-trip.
   */
  @Transactional(readOnly = true)
  public Map<String, Object> sectionUsage(UUID sectionId) {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaffWrite(scope);
    if (sectionId == null) {
      throw new AttendanceException("VALIDATION", "sectionId is required");
    }
    boolean referenced =
        sessions.existsByOrganizationIdAndSectionId(scope.organizationId(), sectionId);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("sectionId", sectionId.toString());
    out.put("referenced", referenced);
    return out;
  }

  /** Present-day share for a section over the last 180 daily rosters, for report cards. */
  @Transactional(readOnly = true)
  public Map<String, Object> sectionSummary(UUID sectionId) {
    TenantScope scope = TenantContext.require();
    if (sectionId == null) {
      throw new AttendanceException("VALIDATION", "sectionId is required");
    }
    requireSectionAccess(scope, sectionId);
    LocalDate to = LocalDate.now();
    LocalDate from = to.minusDays(180);
    List<AttendanceSessionEntity> found =
        sessions.findByOrganizationIdAndSectionIdAndAttendanceDateBetweenOrderByAttendanceDateDesc(
            scope.organizationId(), sectionId, from, to);
    List<AttendanceSessionEntity> daily =
        found.stream().filter(s -> s.getPeriodId() == null).toList();
    List<AttendanceSessionEntity> use = daily.isEmpty() ? found : daily;

    Map<String, double[]> tally = new LinkedHashMap<>();
    Map<String, String> studentIds = new LinkedHashMap<>();
    Map<String, String> admissions = new LinkedHashMap<>();
    Map<String, String> studentNames = new LinkedHashMap<>();
    for (AttendanceSessionEntity session : use) {
      for (AttendanceMarkEntity mark : marks.findBySessionIdOrderByStudentNameAsc(session.getId())) {
        String key =
            mark.getStudentId() != null
                ? "id:" + mark.getStudentId()
                : "adm:" + mark.getAdmissionNo();
        if (key.endsWith("null") || key.endsWith(":")) {
          continue;
        }
        double[] box = tally.computeIfAbsent(key, k -> new double[2]);
        box[1] += 1;
        String status = mark.getStatus() == null ? "" : mark.getStatus().trim().toUpperCase(Locale.ROOT);
        if ("PRESENT".equals(status) || "LATE".equals(status)) {
          box[0] += 1;
        } else if ("HALF_DAY".equals(status)) {
          box[0] += 0.5;
        }
        if (mark.getStudentId() != null) {
          studentIds.put(key, mark.getStudentId().toString());
        }
        if (mark.getAdmissionNo() != null) {
          admissions.put(key, mark.getAdmissionNo());
        }
        if (mark.getStudentName() != null && !mark.getStudentName().isBlank()) {
          studentNames.put(key, mark.getStudentName().trim());
        }
      }
    }

    List<Map<String, Object>> rows = new ArrayList<>();
    for (Map.Entry<String, double[]> entry : tally.entrySet()) {
      double present = entry.getValue()[0];
      double working = entry.getValue()[1];
      Map<String, Object> row = new LinkedHashMap<>();
      row.put("studentId", studentIds.get(entry.getKey()));
      row.put("admissionNo", admissions.get(entry.getKey()));
      row.put("studentName", studentNames.get(entry.getKey()));
      row.put("presentDays", present);
      row.put("workingDays", (int) working);
      row.put(
          "percentage",
          working <= 0 ? null : Math.round((present * 1000.0) / working) / 10.0);
      rows.add(row);
    }
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("sectionId", sectionId.toString());
    out.put("from", from.toString());
    out.put("to", to.toString());
    out.put("students", rows);
    return out;
  }

  /** Printable class attendance register (PDF/Excel/CSV via report-builder tabular export). */
  @Transactional(readOnly = true)
  public Map<String, Object> registerExport(
      UUID sectionId, LocalDate date, UUID periodId, String format) {
    TenantScope scope = TenantContext.require();
    Map<String, Object> roster = roster(sectionId, date, periodId);
    List<Map<String, Object>> columns =
        List.of(
            Map.of("key", "admissionNo", "label", "Admission No"),
            Map.of("key", "studentName", "label", "Student Name"),
            Map.of("key", "classSection", "label", "Class"),
            Map.of("key", "markStatus", "label", "Status"),
            Map.of("key", "remark", "label", "Remark"));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> students =
        roster.get("students") instanceof List<?> list
            ? (List<Map<String, Object>>) list
            : List.of();
    List<Map<String, Object>> rows = new ArrayList<>();
    for (Map<String, Object> s : students) {
      Map<String, Object> row = new LinkedHashMap<>();
      row.put("admissionNo", s.get("admissionNo"));
      row.put("studentName", s.get("studentName"));
      row.put("classSection", s.get("classSection"));
      row.put("markStatus", s.get("markStatus") == null ? "" : s.get("markStatus"));
      row.put("remark", s.get("remark") == null ? "" : s.get("remark"));
      rows.add(row);
    }
    Map<String, Object> data = new LinkedHashMap<>();
    data.put("title", "Attendance Register");
    data.put(
        "subtitle",
        stringOr(roster.get("sectionLabel"), "")
            + " · "
            + date
            + (periodId != null ? " · Period " + periodId : ""));
    data.put("columns", columns);
    data.put("rows", rows);
    Map<String, Object> rendered =
        engines.renderReport(scope, "attendance_register", data, format == null ? "PDF" : format);
    if (rendered == null || rendered.get("contentBase64") == null) {
      throw new AttendanceException("RENDER_FAILED", "Attendance register render returned no content");
    }
    return rendered;
  }

  private static String stringOr(Object v, String fallback) {
    if (v == null) return fallback;
    String s = String.valueOf(v).trim();
    return s.isEmpty() ? fallback : s;
  }

  @Transactional
  public Map<String, Object> bulkMark(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaffWrite(scope);
    UUID sectionId = parseUuid(body.get("sectionId"));
    LocalDate date = parseDate(body.get("date"));
    UUID periodId = parseUuid(body.get("periodId"));
    if (sectionId == null || date == null) {
      throw new AttendanceException("VALIDATION", "sectionId and date are required");
    }
    requireSectionAccess(scope, sectionId);

    AttendanceSessionEntity session = findSession(scope.organizationId(), sectionId, date, periodId);
    if (session == null) {
      session = new AttendanceSessionEntity();
      session.setId(UUID.randomUUID());
      session.setOrganizationId(scope.organizationId());
      session.setBranchId(scope.branchId());
      session.setAcademicSessionId(scope.academicSessionId());
      session.setSectionId(sectionId);
      session.setPeriodId(periodId);
      session.setAttendanceDate(date);
      session.setStatus("DRAFT");
      session.setCreatedAt(Instant.now());
    }
    if ("LOCKED".equals(session.getStatus())) {
      throw new AttendanceException("LOCKED", "Attendance session is locked");
    }
    Map<String, Object> settings = moduleSettings(engines.getModuleSettings(scope, "attendance"));
    enforceLockWindow(session, settings);
    session.setMarkedBy(scope.userId());
    session.setUpdatedAt(Instant.now());
    boolean submitted = "SUBMITTED".equalsIgnoreCase(asString(body.get("submit")));
    if (submitted) {
      session.setStatus("SUBMITTED");
    } else if (!"SUBMITTED".equals(session.getStatus()) && !"LOCKED".equals(session.getStatus())) {
      session.setStatus("DRAFT");
    }
    session = sessions.save(session);

    Object rawMarks = body.get("marks");
    if (!(rawMarks instanceof List<?> list)) {
      throw new AttendanceException("VALIDATION", "marks array is required");
    }
    LocalTime now = LocalTime.now(AttendanceMarkRules.ZONE);
    for (Object item : list) {
      if (!(item instanceof Map<?, ?> m)) {
        continue;
      }
      @SuppressWarnings("unchecked")
      Map<String, Object> mark = (Map<String, Object>) m;
      upsertMark(session, scope, mark, settings, now);
    }

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("session", sessionToMap(session));
    out.put("markCount", marks.findBySessionIdOrderByStudentNameAsc(session.getId()).size());
    out.putAll(AttendanceMarkRules.titles(settings));
    if (submitted) {
      out.put("parentAlerts", alerts.onSessionSubmitted(scope, session, sectionLabel(scope, session)));
    }
    return out;
  }

  @Transactional
  public Map<String, Object> submitSession(UUID sessionId) {
    return transition(sessionId, "SUBMITTED");
  }

  @Transactional
  public Map<String, Object> lockSession(UUID sessionId) {
    return transition(sessionId, "LOCKED");
  }

  /** Students the absent or low-attendance rules still match, from the last 30 days of marks. */
  @Transactional(readOnly = true)
  public List<Map<String, Object>> exceptions() {
    TenantScope scope = TenantContext.require();
    AccessScope access =
        PersonaRoles.isRelationshipRestricted(scope.roleCode())
            ? studentAccess.resolve(scope)
            : AccessScope.elevated();
    Instant since = Instant.now().minus(java.time.Duration.ofDays(30));
    Map<String, int[]> tally = new LinkedHashMap<>();
    Map<String, AttendanceMarkEntity> latest = new LinkedHashMap<>();
    for (AttendanceMarkEntity mark :
        marks.findTop2000ByOrganizationIdAndMarkedAtAfterOrderByMarkedAtDesc(
            scope.organizationId(), since)) {
      if (access.restricted()
          && !access.allowsStudentId(mark.getStudentId() == null ? null : mark.getStudentId().toString())
          && !access.allowsAdmissionNo(mark.getAdmissionNo())) {
        continue;
      }
      String key =
          mark.getStudentId() != null ? mark.getStudentId().toString() : mark.getAdmissionNo();
      if (key == null || key.isBlank()) {
        continue;
      }
      int[] box = tally.computeIfAbsent(key, ignored -> new int[2]);
      String status = mark.getStatus() == null ? "" : mark.getStatus().toUpperCase(Locale.ROOT);
      if ("PRESENT".equals(status) || "LATE".equals(status)) {
        box[0] += 2;
      } else if ("HALF_DAY".equals(status)) {
        box[0] += 1;
      }
      if (!"LEAVE".equals(status)) {
        box[1] += 2;
      }
      latest.putIfAbsent(key, mark);
    }
    List<Map<String, Object>> rows = new ArrayList<>();
    for (Map.Entry<String, int[]> entry : tally.entrySet()) {
      if (rows.size() >= 25) {
        break;
      }
      int[] box = entry.getValue();
      if (box[1] <= 0) {
        continue;
      }
      int percent = (int) Math.round((100.0 * box[0]) / box[1]);
      AttendanceMarkEntity mark = latest.get(entry.getKey());
      String status = mark.getStatus() == null ? "" : mark.getStatus().toUpperCase(Locale.ROOT);
      if (!"ABSENT".equals(status) && percent >= 75) {
        continue;
      }
      Map<String, Object> attendance = new LinkedHashMap<>();
      attendance.put("percent", percent);
      attendance.put("status", status);
      boolean matched;
      try {
        List<String> actions = engines.evaluateRules(scope, Map.of("attendance", attendance));
        matched = actions.contains("NOTIFY_ABSENT") || actions.contains("BLOCK_EXAM");
      } catch (RuntimeException ex) {
        matched = "ABSENT".equals(status) || percent < 75;
      }
      if (!matched) {
        continue;
      }
      Map<String, Object> row = new LinkedHashMap<>();
      row.put("studentName", mark.getStudentName());
      row.put("admissionNo", mark.getAdmissionNo());
      row.put("status", status);
      row.put("percent", percent);
      rows.add(row);
    }
    return rows;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> sessionAlerts(UUID sessionId) {
    TenantScope scope = TenantContext.require();
    AttendanceSessionEntity session =
        sessions
            .findByIdAndOrganizationId(sessionId, scope.organizationId())
            .orElseThrow(() -> new AttendanceException("NOT_FOUND", "Session not found"));
    requireSectionAccess(scope, session.getSectionId());
    return alerts.deliveryHistory(session.getId());
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> myMarks() {
    TenantScope scope = TenantContext.require();
    AccessScope access = studentAccess.resolve(scope);
    if (!access.restricted()) {
      return List.of();
    }
    List<Map<String, Object>> out = new ArrayList<>();
    Map<UUID, String> classLabels = new LinkedHashMap<>();
    for (String studentId : access.studentIds()) {
      UUID id = parseUuid(studentId);
      if (id == null) {
        continue;
      }
      for (AttendanceMarkEntity m :
          marks.findByOrganizationIdAndStudentIdOrderByMarkedAtDesc(scope.organizationId(), id)) {
        AttendanceSessionEntity session =
            sessions.findByIdAndOrganizationId(m.getSessionId(), scope.organizationId()).orElse(null);
        if (session == null || "DRAFT".equals(session.getStatus())) {
          continue;
        }
        out.add(parentMark(scope, m, session, classLabels));
      }
    }
    for (String admission : access.admissionNos()) {
      for (AttendanceMarkEntity m :
          marks.findByOrganizationIdAndAdmissionNoOrderByMarkedAtDesc(
              scope.organizationId(), admission)) {
        if (m.getStudentId() != null) {
          continue;
        }
        AttendanceSessionEntity session =
            sessions.findByIdAndOrganizationId(m.getSessionId(), scope.organizationId()).orElse(null);
        if (session == null || "DRAFT".equals(session.getStatus())) {
          continue;
        }
        out.add(parentMark(scope, m, session, classLabels));
      }
    }
    return out;
  }

  private Map<String, Object> parentMark(
      TenantScope scope,
      AttendanceMarkEntity mark,
      AttendanceSessionEntity session,
      Map<UUID, String> classLabels) {
    Map<String, Object> row = markToMap(mark, session);
    row.put("markStatus", mark.getStatus());
    row.put("attendanceDate", session.getAttendanceDate().toString());
    row.put("classSection", classLabel(scope, session, classLabels));
    return row;
  }

  private String classLabel(
      TenantScope scope, AttendanceSessionEntity session, Map<UUID, String> classLabels) {
    return classLabels.computeIfAbsent(
        session.getSectionId(),
        id -> {
          try {
            Map<String, Object> section = academic.getSection(scope, id.toString());
            if (section == null) {
              return "";
            }
            String label =
                firstNonBlank(asString(section.get("studentLabel")), asString(section.get("name")));
            return label == null ? "" : label;
          } catch (RuntimeException ex) {
            return "";
          }
        });
  }

  private Map<String, Object> transition(UUID sessionId, String status) {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaffWrite(scope);
    AttendanceSessionEntity session =
        sessions
            .findByIdAndOrganizationId(sessionId, scope.organizationId())
            .orElseThrow(() -> new AttendanceException("NOT_FOUND", "Session not found"));
    requireSectionAccess(scope, session.getSectionId());
    if ("LOCKED".equals(session.getStatus()) && !"LOCKED".equals(status)) {
      throw new AttendanceException("LOCKED", "Session is locked");
    }
    session.setStatus(status);
    session.setUpdatedAt(Instant.now());
    session.setMarkedBy(scope.userId());
    Map<String, Object> out = sessionToMap(sessions.save(session));
    if ("SUBMITTED".equals(status)) {
      out.put("parentAlerts", alerts.onSessionSubmitted(scope, session, sectionLabel(scope, session)));
    }
    return out;
  }

  private String sectionLabel(TenantScope scope, AttendanceSessionEntity session) {
    Map<String, Object> section = academic.getSection(scope, session.getSectionId().toString());
    return firstNonBlank(
        asString(section.get("studentLabel")),
        asString(section.get("name")),
        session.getSectionId().toString());
  }

  private void upsertMark(
      AttendanceSessionEntity session,
      TenantScope scope,
      Map<String, Object> mark,
      Map<String, Object> settings,
      LocalTime now) {
    String status = asString(mark.get("status"));
    if (status == null || !MARK_STATUSES.contains(status.toUpperCase(Locale.ROOT))) {
      throw new AttendanceException(
          "VALIDATION", "status must be one of PRESENT, ABSENT, LATE, LEAVE, HALF_DAY");
    }
    status = AttendanceMarkRules.deriveStatus(status.toUpperCase(Locale.ROOT), settings, now);
    UUID studentId = parseUuid(mark.get("studentId"));
    String admission = asString(mark.get("admissionNo"));
    String name = asString(mark.get("studentName"));

    AttendanceMarkEntity entity = null;
    if (studentId != null) {
      entity = marks.findBySessionIdAndStudentId(session.getId(), studentId).orElse(null);
    } else if (admission != null) {
      entity = marks.findBySessionIdAndAdmissionNo(session.getId(), admission).orElse(null);
    }
    if (entity == null) {
      entity = new AttendanceMarkEntity();
      entity.setId(UUID.randomUUID());
      entity.setOrganizationId(scope.organizationId());
      entity.setSessionId(session.getId());
      entity.setCreatedAt(Instant.now());
    }
    entity.setStudentId(studentId);
    entity.setAdmissionNo(admission);
    entity.setStudentName(name);
    entity.setStatus(status);
    entity.setRemark(asString(mark.get("remark")));
    entity.setMarkedBy(scope.userId());
    entity.setMarkedAt(Instant.now());
    entity.setUpdatedAt(Instant.now());
    marks.save(entity);
  }

  /** After submit, edits are blocked once lockWindowMinutes have elapsed (0 = immediate). */
  private static void enforceLockWindow(
      AttendanceSessionEntity session, Map<String, Object> settings) {
    if (!"SUBMITTED".equals(session.getStatus())) {
      return;
    }
    int window = intOr(settings.get("lockWindowMinutes"), 120);
    Instant updated = session.getUpdatedAt() == null ? Instant.EPOCH : session.getUpdatedAt();
    long elapsedMinutes = Duration.between(updated, Instant.now()).toMinutes();
    if (elapsedMinutes >= window) {
      throw new AttendanceException(
          "LOCKED",
          "Edit lock window has closed (" + window + " minutes after submit). Lock the session or ask an admin.");
    }
  }

  private AttendanceSessionEntity findSession(
      String org, UUID sectionId, LocalDate date, UUID periodId) {
    if (periodId == null) {
      return sessions
          .findByOrganizationIdAndSectionIdAndAttendanceDateAndPeriodIdIsNull(org, sectionId, date)
          .orElse(null);
    }
    return sessions
        .findByOrganizationIdAndSectionIdAndAttendanceDateAndPeriodId(org, sectionId, date, periodId)
        .orElse(null);
  }

  private void requireSectionAccess(TenantScope scope, UUID sectionId) {
    if (!PersonaRoles.isRelationshipRestricted(scope.roleCode())) {
      return;
    }
    if (!PersonaRoles.isTeacher(scope.roleCode())) {
      throw new SecurityException("Only staff/teachers can mark attendance for a section");
    }
    Map<String, Object> teacherScope = academic.teacherScope(scope);
    Object ids = teacherScope.get("sectionIds");
    if (ids instanceof List<?> list) {
      for (Object id : list) {
        if (sectionId.toString().equalsIgnoreCase(String.valueOf(id))) {
          return;
        }
      }
    }
    throw new SecurityException("Teacher is not assigned to section " + sectionId);
  }

  private static Map<String, Object> sessionToMap(AttendanceSessionEntity s) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", s.getId().toString());
    m.put("sectionId", s.getSectionId().toString());
    m.put("periodId", s.getPeriodId() == null ? null : s.getPeriodId().toString());
    m.put("date", s.getAttendanceDate().toString());
    m.put("status", s.getStatus());
    m.put("markedBy", s.getMarkedBy());
    m.put("updatedAt", s.getUpdatedAt() == null ? null : s.getUpdatedAt().toString());
    return m;
  }

  private static Map<String, Object> markToMap(AttendanceMarkEntity m, AttendanceSessionEntity s) {
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("id", m.getId().toString());
    out.put("status", m.getStatus());
    out.put("remark", m.getRemark());
    out.put("studentId", m.getStudentId() == null ? null : m.getStudentId().toString());
    out.put("admissionNo", m.getAdmissionNo());
    out.put("studentName", m.getStudentName());
    out.put("date", s.getAttendanceDate().toString());
    out.put("sectionId", s.getSectionId().toString());
    out.put("sessionStatus", s.getStatus());
    return out;
  }

  private static UUID parseUuid(Object raw) {
    if (raw == null) return null;
    String s = String.valueOf(raw).trim();
    if (s.isEmpty() || "null".equalsIgnoreCase(s)) return null;
    try {
      return UUID.fromString(s);
    } catch (IllegalArgumentException ex) {
      return null;
    }
  }

  private static LocalDate parseDate(Object raw) {
    String s = asString(raw);
    if (s == null) return null;
    try {
      return LocalDate.parse(s);
    } catch (Exception ex) {
      throw new AttendanceException("VALIDATION", "Invalid date: " + s);
    }
  }

  private static String asString(Object v) {
    if (v == null) return null;
    String s = String.valueOf(v).trim();
    return s.isEmpty() || "null".equalsIgnoreCase(s) ? null : s;
  }

  private static String firstNonBlank(String... values) {
    for (String v : values) {
      if (v != null && !v.isBlank()) return v;
    }
    return null;
  }

  private static String cellStatus(AttendanceSessionEntity session) {
    if (session == null || session.getStatus() == null || session.getStatus().isBlank()) {
      return "NONE";
    }
    String status = session.getStatus().trim().toUpperCase(Locale.ROOT);
    if ("LOCKED".equals(status)) {
      return "LOCKED";
    }
    if ("SUBMITTED".equals(status) || "MARKED".equals(status) || "COMPLETE".equals(status)) {
      return "SUBMITTED";
    }
    if ("DRAFT".equals(status)) {
      return "DRAFT";
    }
    return status;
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

  private static int intOr(Object raw, int fallback) {
    if (raw == null) {
      return fallback;
    }
    try {
      return Integer.parseInt(String.valueOf(raw).trim());
    } catch (Exception ex) {
      return fallback;
    }
  }
}
