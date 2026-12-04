package com.sugamflow.school.student.parent;

import com.sugamflow.school.common.security.PersonaRoles;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.AppUserEntity;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.repo.AppUserRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.service.AppUserService;
import com.sugamflow.school.student.web.StudentException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Generates one PARENT app-user per household. Re-running is safe: an existing PARENT username is
 * reported as EXISTS and left alone, and a username owned by another role is reported as CONFLICT.
 */
@Service
public class ParentAccountService {

  static final int MAX_STUDENTS = 500;
  private static final String FEATURE_STUDENT_MASTER = "FEATURE_STUDENT_MASTER";

  private final StudentRecordRepository students;
  private final AppUserRepository appUsers;
  private final AppUserService appUserService;
  private final ConfigEngineClient engines;

  public ParentAccountService(
      StudentRecordRepository students,
      AppUserRepository appUsers,
      AppUserService appUserService,
      ConfigEngineClient engines) {
    this.students = students;
    this.appUsers = appUsers;
    this.appUserService = appUserService;
    this.engines = engines;
  }

  /** Body: { studentIds: [uuid...], dryRun?: boolean (default true) }. */
  @Transactional
  public Map<String, Object> generate(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    try {
      PersonaRoles.requireStaffWrite(scope);
    } catch (SecurityException ex) {
      throw new StudentException("FORBIDDEN", ex.getMessage());
    }
    if (!engines.isFeatureEnabled(scope, FEATURE_STUDENT_MASTER)) {
      throw new StudentException(
          "FEATURE_DISABLED", "FEATURE_STUDENT_MASTER is off for this subscription plan.");
    }
    boolean dryRun = body == null || !Boolean.FALSE.equals(body.get("dryRun"));
    List<UUID> ids = parseIds(body == null ? null : body.get("studentIds"));
    if (ids.isEmpty()) {
      throw new StudentException("VALIDATION", "Select at least one student");
    }
    if (ids.size() > MAX_STUDENTS) {
      throw new StudentException("VALIDATION", "Select at most " + MAX_STUDENTS + " students at a time");
    }

    String org = scope.organizationId();
    Map<String, StudentRecordEntity> collected = new LinkedHashMap<>();
    for (UUID id : ids) {
      Optional<StudentRecordEntity> found = students.findByIdAndOrganizationId(id, org);
      if (found.isPresent() && found.get().getDeletedAt() == null) {
        collected.putIfAbsent(found.get().getId().toString(), found.get());
      }
    }
    for (StudentRecordEntity selected : new ArrayList<>(collected.values())) {
      for (String siblingNo : siblingAdmissionNos(selected)) {
        students
            .findByOrganizationIdAndAdmissionNoIgnoreCaseAndDeletedAtIsNull(org, siblingNo)
            .ifPresent(sibling -> collected.putIfAbsent(sibling.getId().toString(), sibling));
      }
    }

    List<ParentAccountPlanner.StudentInfo> infos = new ArrayList<>();
    for (StudentRecordEntity entity : collected.values()) {
      infos.add(toInfo(entity));
    }

    List<Map<String, Object>> accounts = new ArrayList<>();
    int created = 0;
    int existing = 0;
    int conflicts = 0;
    for (ParentAccountPlanner.Plan plan : ParentAccountPlanner.plan(infos)) {
      Optional<AppUserEntity> current =
          appUsers.findByOrganizationIdAndUsernameIgnoreCase(org, plan.username());
      String status;
      if (current.isPresent()) {
        if ("PARENT".equalsIgnoreCase(current.get().getRoleCode())) {
          status = "EXISTS";
          existing++;
        } else {
          status = "CONFLICT";
          conflicts++;
        }
      } else {
        status = dryRun ? "WOULD_CREATE" : "CREATED";
        created++;
        if (!dryRun) {
          Map<String, Object> user = new LinkedHashMap<>();
          user.put("username", plan.username());
          user.put("roleCode", "PARENT");
          user.put("displayName", plan.displayName());
          user.put("subjectRef", plan.subjectRef());
          user.put("installed", false);
          appUserService.save(user);
        }
      }
      Map<String, Object> row = new LinkedHashMap<>();
      row.put("username", plan.username());
      row.put("displayName", plan.displayName());
      row.put("basis", plan.basis());
      row.put("admissionNos", plan.admissionNos());
      row.put("status", status);
      accounts.add(row);
    }

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("dryRun", dryRun);
    out.put("students", collected.size());
    out.put("households", accounts.size());
    out.put("created", created);
    out.put("existing", existing);
    out.put("conflicts", conflicts);
    out.put("accounts", accounts);
    return out;
  }

  private static List<UUID> parseIds(Object raw) {
    Set<UUID> ids = new LinkedHashSet<>();
    if (raw instanceof List<?> list) {
      for (Object item : list) {
        if (item == null) {
          continue;
        }
        try {
          ids.add(UUID.fromString(String.valueOf(item).trim()));
        } catch (IllegalArgumentException ex) {
          throw new StudentException("VALIDATION", "Invalid student id: " + item);
        }
      }
    }
    return new ArrayList<>(ids);
  }

  @SuppressWarnings("unchecked")
  private static List<String> siblingAdmissionNos(StudentRecordEntity entity) {
    Map<String, Object> answers = entity.getAnswers() == null ? Map.of() : entity.getAnswers();
    List<String> out = new ArrayList<>();
    if (answers.get("siblingAdmissionNos") instanceof List<?> list) {
      for (Object item : (List<Object>) list) {
        if (item != null && !String.valueOf(item).isBlank()) {
          out.add(String.valueOf(item).trim());
        }
      }
    }
    return out;
  }

  @SuppressWarnings("unchecked")
  static ParentAccountPlanner.StudentInfo toInfo(StudentRecordEntity entity) {
    Map<String, Object> answers = entity.getAnswers() == null ? Map.of() : entity.getAnswers();
    List<String> contacts = new ArrayList<>();
    for (String key : List.of("fatherMobile", "motherMobile", "guardianMobile", "mobile")) {
      add(contacts, answers.get(key));
    }
    String guardianName = text(answers.get("fatherName"));
    if (guardianName == null) {
      guardianName = text(answers.get("motherName"));
    }
    if (answers.get("guardians") instanceof List<?> guardians) {
      for (Object g : guardians) {
        if (g instanceof Map<?, ?> map) {
          add(contacts, ((Map<String, Object>) map).get("mobile"));
          if (guardianName == null) {
            Object name = ((Map<String, Object>) map).get("name");
            guardianName = text(name == null ? ((Map<String, Object>) map).get("fullName") : name);
          }
        }
      }
    }
    String studentName = text(answers.get("fullName"));
    if (studentName == null) {
      studentName = text(answers.get("studentName"));
    }
    return new ParentAccountPlanner.StudentInfo(
        entity.getAdmissionNo(), studentName, text(answers.get("householdId")), contacts, guardianName);
  }

  private static void add(List<String> contacts, Object value) {
    String text = text(value);
    if (text != null) {
      contacts.add(text);
    }
  }

  private static String text(Object value) {
    if (value == null) {
      return null;
    }
    String text = String.valueOf(value).trim();
    return text.isEmpty() ? null : text;
  }
}
