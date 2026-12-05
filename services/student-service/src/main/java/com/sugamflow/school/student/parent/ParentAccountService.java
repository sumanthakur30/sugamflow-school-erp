package com.sugamflow.school.student.parent;

import com.sugamflow.school.common.security.PersonaRoles;
import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.AppUserEntity;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.repo.AppUserRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.service.AppUserService;
import com.sugamflow.school.student.service.RelationshipAccessService;
import com.sugamflow.school.student.web.StudentException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Generates one PARENT app-user per household, stamps guardian identity on children (D3), and
 * powers the admin Parents desk (list / link / unlink / merge). No separate parent table.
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
    TenantScope scope = requireStaffWriteFeature();
    boolean dryRun = body == null || !Boolean.FALSE.equals(body.get("dryRun"));
    List<UUID> ids = parseIds(body == null ? null : body.get("studentIds"));
    if (ids.isEmpty()) {
      throw new StudentException("VALIDATION", "Select at least one student");
    }
    if (ids.size() > MAX_STUDENTS) {
      throw new StudentException("VALIDATION", "Select at most " + MAX_STUDENTS + " students at a time");
    }

    String org = scope.organizationId();
    Map<String, StudentRecordEntity> collected = collectHousehold(org, ids);

    List<ParentAccountPlanner.StudentInfo> infos = new ArrayList<>();
    for (StudentRecordEntity entity : collected.values()) {
      infos.add(toInfo(entity));
    }

    List<Map<String, Object>> accounts = new ArrayList<>();
    int created = 0;
    int existing = 0;
    int conflicts = 0;
    int linked = 0;
    int alreadyLinked = 0;
    for (ParentAccountPlanner.Plan plan : ParentAccountPlanner.plan(infos)) {
      Optional<AppUserEntity> current =
          appUsers.findByOrganizationIdAndUsernameIgnoreCase(org, plan.username());
      String status;
      boolean stampable = false;
      String appUserId = null;
      if (current.isPresent()) {
        if ("PARENT".equalsIgnoreCase(current.get().getRoleCode())) {
          status = "EXISTS";
          existing++;
          stampable = true;
          appUserId = current.get().getId() == null ? null : current.get().getId().toString();
        } else {
          status = "CONFLICT";
          conflicts++;
        }
      } else {
        status = dryRun ? "WOULD_CREATE" : "CREATED";
        created++;
        stampable = true;
        if (!dryRun) {
          Map<String, Object> user = new LinkedHashMap<>();
          user.put("username", plan.username());
          user.put("roleCode", "PARENT");
          user.put("displayName", plan.displayName());
          user.put("subjectRef", plan.subjectRef());
          user.put("installed", false);
          Map<String, Object> saved = appUserService.save(user);
          appUserId = text(saved.get("id"));
        }
      }

      int planLinked = 0;
      int planAlready = 0;
      if (!dryRun && stampable) {
        for (String admissionNo : plan.admissionNos()) {
          Optional<StudentRecordEntity> child =
              students.findByOrganizationIdAndAdmissionNoIgnoreCaseAndDeletedAtIsNull(
                  org, admissionNo);
          if (child.isEmpty()) {
            continue;
          }
          ParentGuardianLinker.StampResult stamp =
              ParentGuardianLinker.stamp(
                  child.get(), plan.username(), plan.displayName(), scope.userId());
          if (stamp.changed()) {
            students.save(child.get());
            planLinked++;
          } else if (stamp.alreadyLinked()) {
            planAlready++;
          }
        }
        // Keep subjectRef covering planned children when account already existed.
        if ("EXISTS".equals(status) && current.isPresent()) {
          mergeSubjectRef(current.get(), plan.admissionNos());
          appUsers.save(current.get());
        }
      } else if (dryRun && stampable) {
        for (String admissionNo : plan.admissionNos()) {
          Optional<StudentRecordEntity> child =
              students.findByOrganizationIdAndAdmissionNoIgnoreCaseAndDeletedAtIsNull(
                  org, admissionNo);
          if (child.isEmpty()) {
            continue;
          }
          if (ParentGuardianLinker.isLinked(child.get().getAnswers(), plan.username())) {
            planAlready++;
          } else {
            planLinked++;
          }
        }
      }

      linked += planLinked;
      alreadyLinked += planAlready;

      Map<String, Object> row = new LinkedHashMap<>();
      row.put("username", plan.username());
      row.put("displayName", plan.displayName());
      row.put("basis", plan.basis());
      row.put("admissionNos", plan.admissionNos());
      row.put("status", status);
      row.put("appUserId", appUserId);
      row.put("linked", planLinked);
      row.put("alreadyLinked", planAlready);
      accounts.add(row);
    }

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("dryRun", dryRun);
    out.put("students", collected.size());
    out.put("households", accounts.size());
    out.put("created", created);
    out.put("existing", existing);
    out.put("conflicts", conflicts);
    out.put("linked", linked);
    out.put("alreadyLinked", alreadyLinked);
    out.put("accounts", accounts);
    return out;
  }

  /** Parents desk: PARENT app_users + children counts + merge conflict hints. */
  @Transactional(readOnly = true)
  public Map<String, Object> listParents(String query) {
    TenantScope scope = requireStaffFeature();
    String org = scope.organizationId();
    List<AppUserEntity> parents =
        appUsers.findByOrganizationIdAndRoleCodeIgnoreCaseOrderByUpdatedAtDesc(org, "PARENT");
    List<StudentRecordEntity> allStudents =
        students.findByOrganizationIdAndDeletedAtIsNullOrderByUpdatedAtDesc(org);

    String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
    List<Map<String, Object>> rows = new ArrayList<>();
    Map<String, List<String>> mobileBuckets = new TreeMap<>();

    for (AppUserEntity parent : parents) {
      List<Map<String, Object>> children = childrenFor(parent.getUsername(), allStudents);
      String mobile = mobileFromUsername(parent.getUsername());
      if (mobile != null) {
        mobileBuckets
            .computeIfAbsent(mobile, k -> new ArrayList<>())
            .add(parent.getUsername());
      }
      if (!q.isEmpty() && !matchesQuery(parent, children, q)) {
        continue;
      }
      Map<String, Object> row = toParentRow(parent, children);
      rows.add(row);
    }

    List<Map<String, Object>> conflicts = new ArrayList<>();
    for (Map.Entry<String, List<String>> entry : mobileBuckets.entrySet()) {
      if (entry.getValue().size() < 2) {
        continue;
      }
      Map<String, Object> conflict = new LinkedHashMap<>();
      conflict.put("type", "DUPLICATE_MOBILE");
      conflict.put("mobile", entry.getKey());
      conflict.put("usernames", entry.getValue());
      conflicts.add(conflict);
      for (Map<String, Object> row : rows) {
        if (entry.getValue().contains(String.valueOf(row.get("username")))) {
          row.put("mergeConflict", true);
          row.put("conflictMobile", entry.getKey());
          row.put("conflictUsernames", entry.getValue());
        }
      }
    }

    // Overlapping subjectRef admissions across distinct PARENT usernames.
    Map<String, List<String>> admissionOwners = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
    for (AppUserEntity parent : parents) {
      for (String admission : splitSubjectRef(parent.getSubjectRef())) {
        admissionOwners
            .computeIfAbsent(admission, k -> new ArrayList<>())
            .add(parent.getUsername());
      }
    }
    for (Map.Entry<String, List<String>> entry : admissionOwners.entrySet()) {
      List<String> owners = entry.getValue().stream().distinct().toList();
      if (owners.size() < 2) {
        continue;
      }
      Map<String, Object> conflict = new LinkedHashMap<>();
      conflict.put("type", "OVERLAPPING_CHILDREN");
      conflict.put("admissionNo", entry.getKey());
      conflict.put("usernames", owners);
      conflicts.add(conflict);
      for (Map<String, Object> row : rows) {
        if (owners.contains(String.valueOf(row.get("username")))) {
          row.put("mergeConflict", true);
        }
      }
    }

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("total", rows.size());
    out.put("parents", rows);
    out.put("conflicts", conflicts);
    return out;
  }

  /** Body: { username, admissionNos?: [], studentIds?: [] }. */
  @Transactional
  public Map<String, Object> link(Map<String, Object> body) {
    TenantScope scope = requireStaffWriteFeature();
    String username = requireUsername(body);
    AppUserEntity parent = requireParent(scope.organizationId(), username);
    List<StudentRecordEntity> targets = resolveStudents(scope.organizationId(), body);
    if (targets.isEmpty()) {
      throw new StudentException("VALIDATION", "Select at least one student to link");
    }

    int linked = 0;
    int alreadyLinked = 0;
    List<String> admissionNos = new ArrayList<>();
    for (StudentRecordEntity student : targets) {
      ParentGuardianLinker.StampResult stamp =
          ParentGuardianLinker.stamp(
              student, parent.getUsername(), parent.getDisplayName(), scope.userId());
      if (stamp.changed()) {
        students.save(student);
        linked++;
      } else if (stamp.alreadyLinked()) {
        alreadyLinked++;
      }
      if (student.getAdmissionNo() != null && !student.getAdmissionNo().isBlank()) {
        admissionNos.add(student.getAdmissionNo().trim());
      }
    }
    mergeSubjectRef(parent, admissionNos);
    appUsers.save(parent);

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("username", parent.getUsername());
    out.put("linked", linked);
    out.put("alreadyLinked", alreadyLinked);
    out.put("admissionNos", admissionNos);
    return out;
  }

  /** Body: { username, admissionNos?: [], studentIds?: [] }. */
  @Transactional
  public Map<String, Object> unlink(Map<String, Object> body) {
    TenantScope scope = requireStaffWriteFeature();
    String username = requireUsername(body);
    AppUserEntity parent = requireParent(scope.organizationId(), username);
    List<StudentRecordEntity> targets = resolveStudents(scope.organizationId(), body);
    if (targets.isEmpty()) {
      throw new StudentException("VALIDATION", "Select at least one student to unlink");
    }

    int unlinked = 0;
    List<String> admissionNos = new ArrayList<>();
    for (StudentRecordEntity student : targets) {
      if (ParentGuardianLinker.unstamp(student, parent.getUsername(), scope.userId())) {
        students.save(student);
        unlinked++;
      }
      if (student.getAdmissionNo() != null && !student.getAdmissionNo().isBlank()) {
        admissionNos.add(student.getAdmissionNo().trim());
      }
    }
    shrinkSubjectRef(parent, admissionNos);
    appUsers.save(parent);

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("username", parent.getUsername());
    out.put("unlinked", unlinked);
    out.put("admissionNos", admissionNos);
    return out;
  }

  /**
   * Merge two PARENT directory rows that conflict (same mobile / overlapping children). Body: {
   * keepUsername, discardUsername }. Re-stamps children from discard → keep and deletes discard.
   */
  @Transactional
  public Map<String, Object> merge(Map<String, Object> body) {
    TenantScope scope = requireStaffWriteFeature();
    if (body == null) {
      throw new StudentException("VALIDATION", "keepUsername and discardUsername are required");
    }
    String keepUsername = text(body.get("keepUsername"));
    String discardUsername = text(body.get("discardUsername"));
    if (keepUsername == null || discardUsername == null) {
      throw new StudentException("VALIDATION", "keepUsername and discardUsername are required");
    }
    if (keepUsername.equalsIgnoreCase(discardUsername)) {
      throw new StudentException("VALIDATION", "keep and discard usernames must differ");
    }
    AppUserEntity keep = requireParent(scope.organizationId(), keepUsername);
    AppUserEntity discard = requireParent(scope.organizationId(), discardUsername);

    List<StudentRecordEntity> allStudents =
        students.findByOrganizationIdAndDeletedAtIsNullOrderByUpdatedAtDesc(scope.organizationId());
    int moved = 0;
    List<String> admissionNos = new ArrayList<>(splitSubjectRef(keep.getSubjectRef()));
    for (StudentRecordEntity student : allStudents) {
      boolean wasDiscard =
          ParentGuardianLinker.isLinked(student.getAnswers(), discard.getUsername());
      if (!wasDiscard) {
        continue;
      }
      ParentGuardianLinker.unstamp(student, discard.getUsername(), scope.userId());
      ParentGuardianLinker.StampResult stamp =
          ParentGuardianLinker.stamp(
              student, keep.getUsername(), keep.getDisplayName(), scope.userId());
      students.save(student);
      if (stamp.changed() || stamp.alreadyLinked()) {
        moved++;
      }
      if (student.getAdmissionNo() != null && !student.getAdmissionNo().isBlank()) {
        admissionNos.add(student.getAdmissionNo().trim());
      }
    }
    for (String admission : splitSubjectRef(discard.getSubjectRef())) {
      admissionNos.add(admission);
    }
    mergeSubjectRef(keep, admissionNos);
    if (isBlank(keep.getDisplayName()) && !isBlank(discard.getDisplayName())) {
      keep.setDisplayName(discard.getDisplayName());
    }
    appUsers.save(keep);
    appUsers.delete(discard);

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("keepUsername", keep.getUsername());
    out.put("discardUsername", discardUsername);
    out.put("movedChildren", moved);
    out.put("subjectRef", keep.getSubjectRef());
    return out;
  }

  private Map<String, StudentRecordEntity> collectHousehold(String org, List<UUID> ids) {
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
    return collected;
  }

  private List<StudentRecordEntity> resolveStudents(String org, Map<String, Object> body) {
    LinkedHashMap<String, StudentRecordEntity> found = new LinkedHashMap<>();
    for (UUID id : parseIds(body.get("studentIds"))) {
      students
          .findByIdAndOrganizationId(id, org)
          .filter(s -> s.getDeletedAt() == null)
          .ifPresent(s -> found.put(s.getId().toString(), s));
    }
    for (String admissionNo : parseAdmissionNos(body.get("admissionNos"))) {
      students
          .findByOrganizationIdAndAdmissionNoIgnoreCaseAndDeletedAtIsNull(org, admissionNo)
          .ifPresent(s -> found.put(s.getId().toString(), s));
    }
    return new ArrayList<>(found.values());
  }

  private AppUserEntity requireParent(String org, String username) {
    AppUserEntity entity =
        appUsers
            .findByOrganizationIdAndUsernameIgnoreCase(org, username)
            .orElseThrow(() -> new StudentException("NOT_FOUND", "Parent account not found"));
    if (!"PARENT".equalsIgnoreCase(entity.getRoleCode())) {
      throw new StudentException("VALIDATION", "Username is not a PARENT directory account");
    }
    return entity;
  }

  private TenantScope requireStaffWriteFeature() {
    TenantScope scope = TenantContext.require();
    try {
      // SPM-9 / D12 — parent generate / link / unlink / merge need MANAGE_STUDENTS.
      SchoolPermissions.requireManageStudents(scope);
    } catch (SecurityException ex) {
      throw new StudentException("FORBIDDEN", ex.getMessage());
    }
    if (!engines.isFeatureEnabled(scope, FEATURE_STUDENT_MASTER)) {
      throw new StudentException(
          "FEATURE_DISABLED", "FEATURE_STUDENT_MASTER is off for this subscription plan.");
    }
    return scope;
  }

  private TenantScope requireStaffFeature() {
    TenantScope scope = TenantContext.require();
    try {
      PersonaRoles.requireStaff(scope);
    } catch (SecurityException ex) {
      throw new StudentException("FORBIDDEN", ex.getMessage());
    }
    if (PersonaRoles.isTeacher(scope.roleCode())) {
      throw new StudentException("FORBIDDEN", "Parents desk is managed by school administration");
    }
    if (!engines.isFeatureEnabled(scope, FEATURE_STUDENT_MASTER)) {
      throw new StudentException(
          "FEATURE_DISABLED", "FEATURE_STUDENT_MASTER is off for this subscription plan.");
    }
    return scope;
  }

  private static String requireUsername(Map<String, Object> body) {
    String username = body == null ? null : text(body.get("username"));
    if (username == null) {
      throw new StudentException("VALIDATION", "username is required");
    }
    return username;
  }

  private static Map<String, Object> toParentRow(
      AppUserEntity parent, List<Map<String, Object>> children) {
    Map<String, Object> row = new LinkedHashMap<>();
    row.put("id", parent.getId() == null ? null : parent.getId().toString());
    row.put("username", parent.getUsername());
    row.put("displayName", parent.getDisplayName());
    row.put("subjectRef", parent.getSubjectRef());
    row.put("installed", parent.isInstalled());
    row.put(
        "lastSeenAt", parent.getLastSeenAt() == null ? null : parent.getLastSeenAt().toString());
    row.put(
        "createdAt", parent.getCreatedAt() == null ? null : parent.getCreatedAt().toString());
    row.put(
        "updatedAt", parent.getUpdatedAt() == null ? null : parent.getUpdatedAt().toString());
    row.put("mobile", mobileFromUsername(parent.getUsername()));
    row.put("childrenCount", children.size());
    row.put("children", children);
    row.put("mergeConflict", false);
    return row;
  }

  private static List<Map<String, Object>> childrenFor(
      String username, List<StudentRecordEntity> allStudents) {
    List<Map<String, Object>> children = new ArrayList<>();
    if (isBlank(username)) {
      return children;
    }
    for (StudentRecordEntity student : allStudents) {
      if (!RelationshipAccessService.guardianMatches(student.getAnswers(), username)) {
        continue;
      }
      Map<String, Object> answers =
          student.getAnswers() == null ? Map.of() : student.getAnswers();
      Map<String, Object> child = new LinkedHashMap<>();
      child.put("id", student.getId() == null ? null : student.getId().toString());
      child.put("admissionNo", student.getAdmissionNo());
      child.put("fullName", firstText(answers, "fullName", "studentName"));
      child.put("classSection", firstText(answers, "classSection", "classApplied"));
      child.put("status", student.getStatus());
      children.add(child);
    }
    return children;
  }

  private static boolean matchesQuery(
      AppUserEntity parent, List<Map<String, Object>> children, String q) {
    if (contains(parent.getUsername(), q)
        || contains(parent.getDisplayName(), q)
        || contains(parent.getSubjectRef(), q)
        || contains(mobileFromUsername(parent.getUsername()), q)) {
      return true;
    }
    for (Map<String, Object> child : children) {
      if (contains(text(child.get("admissionNo")), q)
          || contains(text(child.get("fullName")), q)) {
        return true;
      }
    }
    return false;
  }

  private static boolean contains(String value, String q) {
    return value != null && value.toLowerCase(Locale.ROOT).contains(q);
  }

  private void mergeSubjectRef(AppUserEntity parent, List<String> admissionNos) {
    LinkedHashSet<String> set = new LinkedHashSet<>(splitSubjectRef(parent.getSubjectRef()));
    for (String admission : admissionNos) {
      if (!isBlank(admission)) {
        set.add(admission.trim());
      }
    }
    parent.setSubjectRef(String.join(",", set));
    parent.setUpdatedAt(java.time.Instant.now());
  }

  private void shrinkSubjectRef(AppUserEntity parent, List<String> remove) {
    Set<String> drop = new LinkedHashSet<>();
    for (String admission : remove) {
      if (!isBlank(admission)) {
        drop.add(admission.trim().toLowerCase(Locale.ROOT));
      }
    }
    List<String> kept = new ArrayList<>();
    for (String admission : splitSubjectRef(parent.getSubjectRef())) {
      if (!drop.contains(admission.toLowerCase(Locale.ROOT))) {
        kept.add(admission);
      }
    }
    parent.setSubjectRef(String.join(",", kept));
    parent.setUpdatedAt(java.time.Instant.now());
  }

  private static List<String> splitSubjectRef(String subjectRef) {
    List<String> out = new ArrayList<>();
    if (isBlank(subjectRef)) {
      return out;
    }
    for (String part : subjectRef.split("[,;|]")) {
      if (!isBlank(part)) {
        out.add(part.trim());
      }
    }
    return out;
  }

  private static String mobileFromUsername(String username) {
    if (username == null) {
      return null;
    }
    String lower = username.trim().toLowerCase(Locale.ROOT);
    if (!lower.startsWith(ParentAccountPlanner.USERNAME_PREFIX)) {
      return null;
    }
    String digits = lower.substring(ParentAccountPlanner.USERNAME_PREFIX.length()).replaceAll("\\D", "");
    return digits.length() == 10 ? digits : null;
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

  private static List<String> parseAdmissionNos(Object raw) {
    LinkedHashSet<String> nos = new LinkedHashSet<>();
    if (raw instanceof List<?> list) {
      for (Object item : list) {
        if (item != null && !String.valueOf(item).isBlank()) {
          nos.add(String.valueOf(item).trim());
        }
      }
    } else if (raw instanceof String s && !s.isBlank()) {
      for (String part : s.split("[,;\\s]+")) {
        if (!part.isBlank()) {
          nos.add(part.trim());
        }
      }
    }
    return new ArrayList<>(nos);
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

  private static String firstText(Map<String, Object> answers, String... keys) {
    for (String key : keys) {
      String value = text(answers.get(key));
      if (value != null) {
        return value;
      }
    }
    return null;
  }

  private static boolean isBlank(String value) {
    return value == null || value.isBlank();
  }

  private static String text(Object value) {
    if (value == null) {
      return null;
    }
    String text = String.valueOf(value).trim();
    return text.isEmpty() ? null : text;
  }
}
