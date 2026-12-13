package com.sugamflow.school.student.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.common.api.PageResult;
import com.sugamflow.school.student.idcard.StaffIdCardService;
import com.sugamflow.school.student.idcard.StaffIdCardService.BulkStaffIssuePlan;
import com.sugamflow.school.student.service.StudentDocumentService;
import com.sugamflow.school.student.service.StudentDocumentService.BulkIssuePlan;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/student")
public class StudentDocumentController {

  private final StudentDocumentService service;
  private final StaffIdCardService staffIdCards;

  public StudentDocumentController(StudentDocumentService service, StaffIdCardService staffIdCards) {
    this.service = service;
    this.staffIdCards = staffIdCards;
  }

  /** CM-6 Certificates dashboard cards. */
  @GetMapping("/documents/dashboard")
  public ApiResponse<Map<String, Object>> dashboard() {
    return ApiResponse.ok(service.dashboard());
  }

  /** SPA-401 ID Card Management workspace stats (student census + ID_CARD spine). */
  @GetMapping("/documents/id-card-dashboard")
  public ApiResponse<Map<String, Object>> idCardDashboard() {
    return ApiResponse.ok(service.idCardDashboard());
  }

  /** CM-2 school-wide All Certificates register. */
  @GetMapping("/documents")
  public ApiResponse<PageResult<Map<String, Object>>> register(
      @RequestParam(required = false) String type,
      @RequestParam(required = false) String status,
      @RequestParam(required = false) String admission,
      @RequestParam(required = false) String classSection,
      @RequestParam(required = false) String issuedFrom,
      @RequestParam(required = false) String issuedTo,
      @RequestParam(required = false) String q,
      @RequestParam(required = false) String subjectType,
      @RequestParam(required = false) Integer page,
      @RequestParam(required = false) Integer size) {
    return ApiResponse.ok(
        service.listRegister(
            type,
            status,
            admission,
            classSection,
            issuedFrom,
            issuedTo,
            q,
            subjectType,
            page,
            size));
  }

  @GetMapping("/documents/expiring")
  public ApiResponse<List<Map<String, Object>>> expiring() {
    return ApiResponse.ok(service.expiring());
  }

  /** CM-4 parent/student mine — latest issued PDF when present (null data if none). */
  @GetMapping("/documents/mine")
  public ApiResponse<Map<String, Object>> mine(
      @RequestParam String admissionNo,
      @RequestParam(required = false) String type,
      @RequestParam(required = false) String templateKey) {
    String documentType = type != null && !type.isBlank() ? type : templateKey;
    return ApiResponse.ok(service.latestIssuedForAdmission(admissionNo, documentType));
  }

  /**
   * CM-7 sync bulk issue (≤80). Each student uses {@link StudentDocumentService#issue} in its own
   * transaction so partial failures still persist successful rows.
   */
  @PostMapping("/documents/bulk-issue")
  public ApiResponse<Map<String, Object>> bulkIssue(@RequestBody Map<String, Object> body) {
    BulkIssuePlan plan = service.beginBulkIssue(body);
    List<Map<String, Object>> issued = new ArrayList<>();
    List<Map<String, Object>> failures = new ArrayList<>();
    for (UUID studentId : plan.studentIds()) {
      try {
        issued.add(service.issue(studentId, plan.issueBody()));
      } catch (StudentException ex) {
        failures.add(service.bulkFailure(studentId, ex));
      } catch (RuntimeException ex) {
        failures.add(service.bulkFailure(studentId, ex));
      }
    }
    return ApiResponse.ok(service.finishBulkIssue(plan, issued, failures));
  }

  /**
   * IC-CFG-3 / D5 — Identity line preview using the same composer as issue. Optional {@code
   * studentId}, sample {@code student}/{@code answers}, and draft {@code fieldOverrides}.
   * IC-CFG-4: {@code subjectType=STAFF} uses {@code employee_master} only.
   */
  @PostMapping("/id-card/preview-lines")
  public ApiResponse<Map<String, Object>> previewIdCardLines(
      @RequestBody(required = false) Map<String, Object> body) {
    return ApiResponse.ok(service.previewIdCardLines(body == null ? Map.of() : body));
  }

  @GetMapping("/students/{id}/documents")
  public ApiResponse<List<Map<String, Object>>> list(@PathVariable("id") UUID id) {
    return ApiResponse.ok(service.listForStudent(id));
  }

  @PostMapping("/students/{id}/documents")
  public ApiResponse<Map<String, Object>> issue(
      @PathVariable("id") UUID id, @RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.issue(id, body));
  }

  /** IC-5: issue staff/teacher ID card (subject STAFF on shared spine). */
  @PostMapping("/staff/{id}/documents")
  public ApiResponse<Map<String, Object>> issueStaff(
      @PathVariable("id") UUID id, @RequestBody Map<String, Object> body) {
    return ApiResponse.ok(staffIdCards.issue(id, body));
  }

  /**
   * IC-5 sync bulk staff ID issue (≤80). Pass {@code staffIds} and/or {@code staffGroup}
   * (TEACHER|NON_TEACHING).
   */
  @PostMapping("/documents/bulk-issue-staff")
  public ApiResponse<Map<String, Object>> bulkIssueStaff(@RequestBody Map<String, Object> body) {
    BulkStaffIssuePlan plan = staffIdCards.beginBulkIssue(body);
    List<Map<String, Object>> issued = new ArrayList<>();
    List<Map<String, Object>> failures = new ArrayList<>();
    for (UUID staffId : plan.staffIds()) {
      try {
        issued.add(staffIdCards.issue(staffId, plan.issueBody()));
      } catch (StudentException ex) {
        failures.add(staffIdCards.bulkFailure(staffId, ex));
      } catch (RuntimeException ex) {
        failures.add(staffIdCards.bulkFailure(staffId, ex));
      }
    }
    return ApiResponse.ok(staffIdCards.finishBulkIssue(plan, issued, failures));
  }

  @GetMapping("/documents/{documentId}/pdf")
  public ResponseEntity<byte[]> pdf(@PathVariable("documentId") UUID documentId) {
    byte[] bytes = service.pdfBytes(documentId);
    return ResponseEntity.ok()
        .header(
            HttpHeaders.CONTENT_DISPOSITION,
            "attachment; filename=\"student-document-" + documentId + ".pdf\"")
        .contentType(MediaType.APPLICATION_PDF)
        .body(bytes);
  }

  @PostMapping("/documents/{documentId}/revoke")
  public ApiResponse<Map<String, Object>> revoke(
      @PathVariable("documentId") UUID documentId, @RequestBody(required = false) Map<String, Object> body) {
    return ApiResponse.ok(service.revoke(documentId, body == null ? Map.of() : body));
  }
}
