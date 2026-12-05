package com.sugamflow.school.exam.service;

import com.sugamflow.school.common.security.PersonaRoles;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.exam.persistence.entity.StudentBacklogEntity;
import com.sugamflow.school.exam.persistence.entity.StudentTermGpaEntity;
import com.sugamflow.school.exam.persistence.repo.StudentBacklogRepository;
import com.sugamflow.school.exam.persistence.repo.StudentTermGpaRepository;
import com.sugamflow.school.exam.web.ExamException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CbcsGpaService {

  private final StudentTermGpaRepository gpaRepo;
  private final StudentBacklogRepository backlogRepo;

  public CbcsGpaService(StudentTermGpaRepository gpaRepo, StudentBacklogRepository backlogRepo) {
    this.gpaRepo = gpaRepo;
    this.backlogRepo = backlogRepo;
  }

  @Transactional
  public Map<String, Object> computeAndStore(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaffWrite(scope);
    UUID studentId = uuid(body.get("studentId"));
    if (studentId == null) {
      throw new ExamException("VALIDATION", "studentId is required");
    }
    String scaleType = strOr(body.get("scaleType"), CbcsGpaRules.SCALE_TEN);
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> courses =
        body.get("courses") instanceof List<?> list
            ? (List<Map<String, Object>>) list
            : List.of();
    Map<String, Object> sgpa = CbcsGpaRules.computeSgpa(courses, scaleType);

    BigDecimal priorCredits = BigDecimal.ZERO;
    BigDecimal priorPoints = BigDecimal.ZERO;
    var prior =
        gpaRepo.findFirstByOrganizationIdAndStudentIdOrderByUpdatedAtDesc(
            scope.organizationId(), studentId);
    if (prior.isPresent()) {
      BigDecimal priorEarned =
          prior.get().getEarnedCredits() == null ? BigDecimal.ZERO : prior.get().getEarnedCredits();
      BigDecimal priorGp =
          prior.get().getGradePoints() == null ? BigDecimal.ZERO : prior.get().getGradePoints();
      BigDecimal storedCum =
          prior.get().getCumulativeCredits() == null
              ? BigDecimal.ZERO
              : prior.get().getCumulativeCredits();
      if (storedCum.compareTo(BigDecimal.ZERO) > 0 && prior.get().getCgpa() != null) {
        priorCredits = storedCum;
        priorPoints = prior.get().getCgpa().multiply(storedCum);
      } else {
        priorCredits = priorEarned;
        priorPoints = priorGp;
      }
    }
    if (body.get("priorCredits") != null) {
      priorCredits = decimal(body.get("priorCredits"));
    }
    if (body.get("priorGradePoints") != null) {
      priorPoints = decimal(body.get("priorGradePoints"));
    }
    Map<String, Object> full = CbcsGpaRules.computeCgpa(priorCredits, priorPoints, sgpa);

    StudentTermGpaEntity row = new StudentTermGpaEntity();
    row.setId(UUID.randomUUID());
    row.setOrganizationId(scope.organizationId());
    row.setBranchId(scope.branchId());
    row.setAcademicSessionId(strOr(body.get("academicSessionId"), scope.academicSessionId()));
    row.setStudentId(studentId);
    row.setTermId(uuid(body.get("termId")));
    row.setTermKey(str(body.get("termKey")));
    row.setEarnedCredits(decimal(full.get("earnedCredits")));
    row.setGradePoints(decimal(full.get("gradePoints")));
    row.setSgpa(decimal(full.get("sgpa")));
    row.setCgpa(decimal(full.get("cgpa")));
    row.setCumulativeCredits(decimal(full.get("cumulativeCredits")));
    row.setScaleType(scaleType);
    row.setAttributes(map(body.get("attributes")));
    row.setCreatedAt(Instant.now());
    row.setUpdatedAt(Instant.now());
    gpaRepo.save(row);

    List<Map<String, Object>> opened = new ArrayList<>();
    for (Object courseObj : (List<?>) full.getOrDefault("courses", List.of())) {
      if (!(courseObj instanceof Map<?, ?> course)) {
        continue;
      }
      Object pass = course.get("pass");
      if (Boolean.FALSE.equals(pass)) {
        opened.add(openBacklog(scope, studentId, course, body));
      }
    }

    Map<String, Object> out = new LinkedHashMap<>(full);
    out.put("id", String.valueOf(row.getId()));
    out.put("studentId", String.valueOf(studentId));
    out.put("termId", row.getTermId() == null ? null : String.valueOf(row.getTermId()));
    out.put("termKey", row.getTermKey());
    out.put("backlogsOpened", opened);
    return out;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listGpa(UUID studentId) {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaff(scope);
    if (studentId == null) {
      throw new ExamException("VALIDATION", "studentId is required");
    }
    List<Map<String, Object>> out = new ArrayList<>();
    for (StudentTermGpaEntity row :
        gpaRepo.findByOrganizationIdAndStudentIdOrderByUpdatedAtDesc(
            scope.organizationId(), studentId)) {
      out.add(gpaMap(row));
    }
    return out;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> transcriptPreview(UUID studentId) {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaff(scope);
    if (studentId == null) {
      throw new ExamException("VALIDATION", "studentId is required");
    }
    List<Map<String, Object>> terms = listGpa(studentId);
    List<Map<String, Object>> backlogs = listBacklogs(studentId, null);
    Map<String, Object> latest = terms.isEmpty() ? Map.of() : terms.get(0);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("studentId", String.valueOf(studentId));
    out.put("templateKey", "consolidated_transcript");
    out.put("terms", terms);
    out.put("backlogs", backlogs);
    out.put("cgpa", latest.get("cgpa"));
    out.put("cumulativeCredits", latest.get("cumulativeCredits"));
    out.put("scaleType", latest.getOrDefault("scaleType", CbcsGpaRules.SCALE_TEN));
    return out;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listBacklogs(UUID studentId, String status) {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaff(scope);
    if (studentId == null) {
      throw new ExamException("VALIDATION", "studentId is required");
    }
    List<StudentBacklogEntity> rows =
        status == null || status.isBlank()
            ? backlogRepo.findByOrganizationIdAndStudentIdOrderByUpdatedAtDesc(
                scope.organizationId(), studentId)
            : backlogRepo.findByOrganizationIdAndStudentIdAndStatusOrderByUpdatedAtDesc(
                scope.organizationId(), studentId, status.trim().toUpperCase());
    List<Map<String, Object>> out = new ArrayList<>();
    for (StudentBacklogEntity row : rows) {
      out.add(backlogMap(row));
    }
    return out;
  }

  @Transactional
  public Map<String, Object> clearBacklog(UUID id, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaffWrite(scope);
    StudentBacklogEntity row =
        backlogRepo
            .findByIdAndOrganizationId(id, scope.organizationId())
            .orElseThrow(() -> new ExamException("NOT_FOUND", "Backlog not found"));
    row.setStatus(strOr(body == null ? null : body.get("status"), "CLEARED"));
    row.setAttempts(row.getAttempts() + 1);
    row.setClearedAt(Instant.now());
    row.setUpdatedAt(Instant.now());
    return backlogMap(backlogRepo.save(row));
  }

  @Transactional(readOnly = true)
  public Map<String, Object> examEligibility(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaff(scope);
    BigDecimal attendancePct = decimal(body == null ? null : body.get("attendancePct"));
    boolean eligible = CbcsGpaRules.examEligible(attendancePct);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("attendancePct", attendancePct);
    out.put("requiredPct", CbcsGpaRules.ATTENDANCE_ELIGIBILITY_PCT);
    out.put("eligible", eligible);
    out.put(
        "message",
        eligible
            ? "Student meets the 75% course-attendance exam eligibility rule."
            : "Student is below the 75% course-attendance exam eligibility threshold.");
    return out;
  }

  private Map<String, Object> openBacklog(
      TenantScope scope, UUID studentId, Map<?, ?> course, Map<String, Object> body) {
    StudentBacklogEntity row = new StudentBacklogEntity();
    row.setId(UUID.randomUUID());
    row.setOrganizationId(scope.organizationId());
    row.setBranchId(scope.branchId());
    row.setAcademicSessionId(strOr(body.get("academicSessionId"), scope.academicSessionId()));
    row.setStudentId(studentId);
    row.setCourseId(uuid(course.get("courseId")));
    row.setCourseCode(str(course.get("courseCode")));
    row.setTermId(uuid(body.get("termId")));
    row.setStatus("OPEN");
    row.setAttempts(1);
    row.setAttributes(new LinkedHashMap<>());
    row.setCreatedAt(Instant.now());
    row.setUpdatedAt(Instant.now());
    return backlogMap(backlogRepo.save(row));
  }

  private Map<String, Object> gpaMap(StudentTermGpaEntity row) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", String.valueOf(row.getId()));
    m.put("studentId", String.valueOf(row.getStudentId()));
    m.put("termId", row.getTermId() == null ? null : String.valueOf(row.getTermId()));
    m.put("termKey", row.getTermKey());
    m.put("earnedCredits", row.getEarnedCredits());
    m.put("gradePoints", row.getGradePoints());
    m.put("sgpa", row.getSgpa());
    m.put("cgpa", row.getCgpa());
    m.put("cumulativeCredits", row.getCumulativeCredits());
    m.put("scaleType", row.getScaleType());
    m.put("academicSessionId", row.getAcademicSessionId());
    m.put("attributes", row.getAttributes());
    m.put("updatedAt", String.valueOf(row.getUpdatedAt()));
    return m;
  }

  private Map<String, Object> backlogMap(StudentBacklogEntity row) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", String.valueOf(row.getId()));
    m.put("studentId", String.valueOf(row.getStudentId()));
    m.put("courseId", row.getCourseId() == null ? null : String.valueOf(row.getCourseId()));
    m.put("courseCode", row.getCourseCode());
    m.put("termId", row.getTermId() == null ? null : String.valueOf(row.getTermId()));
    m.put("status", row.getStatus());
    m.put("attempts", row.getAttempts());
    m.put("clearedAt", row.getClearedAt() == null ? null : String.valueOf(row.getClearedAt()));
    m.put("academicSessionId", row.getAcademicSessionId());
    m.put("updatedAt", String.valueOf(row.getUpdatedAt()));
    return m;
  }

  private static UUID uuid(Object raw) {
    if (raw == null) {
      return null;
    }
    try {
      return UUID.fromString(String.valueOf(raw).trim());
    } catch (IllegalArgumentException ex) {
      return null;
    }
  }

  private static String str(Object raw) {
    if (raw == null) {
      return null;
    }
    String s = String.valueOf(raw).trim();
    return s.isEmpty() ? null : s;
  }

  private static String strOr(Object raw, String fallback) {
    String s = str(raw);
    return s == null ? fallback : s;
  }

  private static BigDecimal decimal(Object raw) {
    if (raw == null) {
      return null;
    }
    if (raw instanceof BigDecimal bd) {
      return bd;
    }
    if (raw instanceof Number n) {
      return BigDecimal.valueOf(n.doubleValue());
    }
    try {
      return new BigDecimal(String.valueOf(raw).trim());
    } catch (NumberFormatException ex) {
      return null;
    }
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> map(Object raw) {
    if (raw instanceof Map<?, ?> m) {
      return (Map<String, Object>) m;
    }
    return new LinkedHashMap<>();
  }
}
