package com.sugamflow.school.attendance.web;

import com.sugamflow.school.attendance.service.AttendanceRosterService;
import com.sugamflow.school.attendance.service.AutoAbsentService;
import com.sugamflow.school.attendance.service.LowAttendanceFigures;
import com.sugamflow.school.attendance.service.PendingAttendanceEscalationService;
import com.sugamflow.school.common.api.ApiResponse;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/attendance")
public class AttendanceRosterController {

  private final AttendanceRosterService service;
  private final PendingAttendanceEscalationService escalations;
  private final AutoAbsentService autoAbsent;

  public AttendanceRosterController(
      AttendanceRosterService service,
      PendingAttendanceEscalationService escalations,
      AutoAbsentService autoAbsent) {
    this.service = service;
    this.escalations = escalations;
    this.autoAbsent = autoAbsent;
  }

  @GetMapping("/roster")
  public ApiResponse<Map<String, Object>> roster(
      @RequestParam("sectionId") UUID sectionId,
      @RequestParam("date") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
      @RequestParam(name = "periodId", required = false) UUID periodId) {
    return ApiResponse.ok(service.roster(sectionId, date, periodId));
  }

  @GetMapping("/exceptions")
  public ApiResponse<List<Map<String, Object>>> exceptions() {
    return ApiResponse.ok(service.exceptions());
  }

  /** Campus today summary used by school-settings-service dashboard aggregator. */
  @GetMapping("/summary")
  public ApiResponse<Map<String, Object>> campusSummary() {
    return ApiResponse.ok(service.campusSummary());
  }

  /** Named Ask query. Same rows as the low-attendance list, without any other figure. */
  @GetMapping("/ask/low-attendance")
  public ApiResponse<List<Map<String, Object>>> lowAttendance() {
    return ApiResponse.ok(LowAttendanceFigures.fromDesk(service.exceptions()));
  }

  @GetMapping("/roster/summary")
  public ApiResponse<Map<String, Object>> summary(@RequestParam("sectionId") UUID sectionId) {
    return ApiResponse.ok(service.sectionSummary(sectionId));
  }

  /** Whether any attendance session rows reference this section (CSR-4 delete guards). */
  @GetMapping("/sections/{sectionId}/usage")
  public ApiResponse<Map<String, Object>> sectionUsage(@PathVariable("sectionId") UUID sectionId) {
    return ApiResponse.ok(service.sectionUsage(sectionId));
  }

  /** Class × date red/green pending attendance matrix. */
  @GetMapping("/roster/pending-grid")
  public ApiResponse<Map<String, Object>> pendingGrid(
      @RequestParam(name = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
          LocalDate from,
      @RequestParam(name = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
          LocalDate to) {
    return ApiResponse.ok(service.pendingGrid(from, to));
  }

  /** Enqueue + dispatch auto-escalation for unmarked sections past cutoff. */
  @PostMapping("/roster/pending-escalation/run")
  public ApiResponse<Map<String, Object>> runPendingEscalation() {
    return ApiResponse.ok(escalations.runForCurrentTenant());
  }

  /** Mark unmarked students/staff absent after configured clock times (current tenant). */
  @PostMapping("/roster/auto-absent/run")
  public ApiResponse<Map<String, Object>> runAutoAbsent() {
    return ApiResponse.ok(autoAbsent.runForCurrentTenant());
  }

  @GetMapping("/roster/register")
  public ApiResponse<Map<String, Object>> register(
      @RequestParam("sectionId") UUID sectionId,
      @RequestParam("date") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
      @RequestParam(name = "periodId", required = false) UUID periodId,
      @RequestParam(name = "format", defaultValue = "PDF") String format) {
    return ApiResponse.ok(service.registerExport(sectionId, date, periodId, format));
  }

  @PutMapping("/sessions/bulk")
  public ApiResponse<Map<String, Object>> bulkMark(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.bulkMark(body));
  }

  @PostMapping("/sessions/{id}/submit")
  public ApiResponse<Map<String, Object>> submit(@PathVariable("id") UUID id) {
    return ApiResponse.ok(service.submitSession(id));
  }

  @PostMapping("/sessions/{id}/lock")
  public ApiResponse<Map<String, Object>> lock(@PathVariable("id") UUID id) {
    return ApiResponse.ok(service.lockSession(id));
  }

  @GetMapping("/sessions/{id}/alerts")
  public ApiResponse<List<Map<String, Object>>> alerts(@PathVariable("id") UUID id) {
    return ApiResponse.ok(service.sessionAlerts(id));
  }

  @GetMapping("/marks/mine")
  public ApiResponse<List<Map<String, Object>>> myMarks() {
    return ApiResponse.ok(service.myMarks());
  }
}
