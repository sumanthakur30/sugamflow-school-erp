package com.sugamflow.school.academic.web;

import com.sugamflow.school.academic.service.HigherEdService;
import com.sugamflow.school.common.api.ApiResponse;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/academic/higher-ed")
public class HigherEdController {

  private final HigherEdService service;

  public HigherEdController(HigherEdService service) {
    this.service = service;
  }

  @GetMapping("/bootstrap")
  public ApiResponse<Map<String, Object>> bootstrap(
      @RequestParam(name = "institutionMode", required = false) String institutionMode) {
    return ApiResponse.ok(service.bootstrap(institutionMode));
  }

  @GetMapping("/departments")
  public ApiResponse<List<Map<String, Object>>> departments() {
    return ApiResponse.ok(service.listDepartments());
  }

  @PostMapping("/departments")
  public ApiResponse<Map<String, Object>> saveDepartment(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.saveDepartment(body));
  }

  @PutMapping("/departments")
  public ApiResponse<Map<String, Object>> updateDepartment(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.saveDepartment(body));
  }

  @GetMapping("/programs")
  public ApiResponse<List<Map<String, Object>>> programs(
      @RequestParam(name = "departmentId", required = false) UUID departmentId) {
    return ApiResponse.ok(service.listPrograms(departmentId));
  }

  @PostMapping("/programs")
  public ApiResponse<Map<String, Object>> saveProgram(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.saveProgram(body));
  }

  @GetMapping("/terms")
  public ApiResponse<List<Map<String, Object>>> terms(
      @RequestParam(name = "programId", required = false) UUID programId) {
    return ApiResponse.ok(service.listTerms(programId));
  }

  @PostMapping("/terms")
  public ApiResponse<Map<String, Object>> saveTerm(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.saveTerm(body));
  }

  @GetMapping("/cohorts")
  public ApiResponse<List<Map<String, Object>>> cohorts(
      @RequestParam(name = "programId", required = false) UUID programId) {
    return ApiResponse.ok(service.listCohorts(programId));
  }

  @PostMapping("/cohorts")
  public ApiResponse<Map<String, Object>> saveCohort(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.saveCohort(body));
  }

  @GetMapping("/courses")
  public ApiResponse<List<Map<String, Object>>> courses(
      @RequestParam(name = "programId", required = false) UUID programId) {
    return ApiResponse.ok(service.listCourses(programId));
  }

  @PostMapping("/courses")
  public ApiResponse<Map<String, Object>> saveCourse(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.saveCourse(body));
  }

  @GetMapping("/registrations")
  public ApiResponse<List<Map<String, Object>>> registrations(
      @RequestParam(name = "studentId", required = false) UUID studentId,
      @RequestParam(name = "termId", required = false) UUID termId) {
    return ApiResponse.ok(service.listRegistrations(studentId, termId));
  }

  @PostMapping("/registrations")
  public ApiResponse<Map<String, Object>> register(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.registerCourse(body));
  }

  @GetMapping("/faculty-workload")
  public ApiResponse<List<Map<String, Object>>> workload(
      @RequestParam(name = "facultyUsername", required = false) String facultyUsername) {
    return ApiResponse.ok(service.listWorkload(facultyUsername));
  }

  @GetMapping("/faculty-workload/summary")
  public ApiResponse<Map<String, Object>> workloadSummary(
      @RequestParam(name = "facultyUsername", required = false) String facultyUsername) {
    return ApiResponse.ok(service.workloadSummary(facultyUsername));
  }

  @PostMapping("/faculty-workload")
  public ApiResponse<Map<String, Object>> saveWorkload(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.saveWorkload(body));
  }

  @GetMapping("/placement-drives")
  public ApiResponse<List<Map<String, Object>>> placements() {
    return ApiResponse.ok(service.listPlacementDrives());
  }

  @PostMapping("/placement-drives")
  public ApiResponse<Map<String, Object>> savePlacement(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.savePlacementDrive(body));
  }

  @GetMapping("/accreditation-exports")
  public ApiResponse<Map<String, Object>> accreditationExports() {
    return ApiResponse.ok(service.accreditationExportHooks());
  }
}
