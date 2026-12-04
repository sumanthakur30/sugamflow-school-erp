package com.sugamflow.school.student.web;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.tenant.TenantFilter;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.AppUserEntity;
import com.sugamflow.school.student.persistence.entity.CampusDeskItemEntity;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.repo.AppUserRepository;
import com.sugamflow.school.student.persistence.repo.CampusDeskItemRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.service.AppUserService;
import com.sugamflow.school.student.service.CampusDeskService;
import com.sugamflow.school.student.service.RelationshipAccessService;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class DeskAndAppUserScopeTest {

  private static final String ORG = "demo-school";
  private static final String CHILD_ID = "11111111-1111-1111-1111-111111111111";
  private static final String OTHER_ID = "22222222-2222-2222-2222-222222222222";

  private CampusDeskItemRepository desk;
  private AppUserRepository appUsers;
  private RelationshipAccessService relationships;
  private StudentRecordRepository studentRecords;
  private MockMvc mvc;

  private CampusDeskItemEntity ownLeave;
  private CampusDeskItemEntity otherLeave;
  private CampusDeskItemEntity ownGatePass;
  private CampusDeskItemEntity otherGatePass;
  private CampusDeskItemEntity leaveType;
  private CampusDeskItemEntity task;

  @BeforeEach
  void setUp() {
    desk = mock(CampusDeskItemRepository.class);
    appUsers = mock(AppUserRepository.class);
    relationships = mock(RelationshipAccessService.class);
    ConfigEngineClient engines = mock(ConfigEngineClient.class);
    studentRecords = mock(StudentRecordRepository.class);
    StudentRecordEntity child = new StudentRecordEntity();
    child.setId(UUID.fromString(CHILD_ID));
    child.setOrganizationId(ORG);
    child.setAdmissionNo("ADM-1");
    child.setStatus("ACTIVE");
    child.setAnswers(Map.of("fullName", "Own Child", "classSection", "5-A"));
    when(studentRecords.findByIdAndOrganizationId(UUID.fromString(CHILD_ID), ORG))
        .thenReturn(Optional.of(child));
    when(engines.getWorkflow(any(), anyString())).thenReturn(Map.of());

    ownLeave = item("LEAVE", CHILD_ID, "PENDING", Map.of());
    otherLeave = item("LEAVE", OTHER_ID, "PENDING", Map.of());
    ownGatePass = item("GATE_PASS", CHILD_ID, "OPEN", Map.of("admissionNo", "ADM-1"));
    otherGatePass = item("GATE_PASS", OTHER_ID, "OPEN", Map.of("admissionNo", "ADM-2"));
    leaveType = item("LEAVE_TYPE", null, "ACTIVE", Map.of());
    task = item("TASK", null, "PENDING", Map.of());
    when(desk.findByOrganizationIdAndKindOrderByCreatedAtDesc(ORG, "LEAVE"))
        .thenReturn(List.of(ownLeave, otherLeave));
    when(desk.findByOrganizationIdAndKindOrderByCreatedAtDesc(ORG, "GATE_PASS"))
        .thenReturn(List.of(ownGatePass, otherGatePass));
    when(desk.findByOrganizationIdAndKindOrderByCreatedAtDesc(ORG, "LEAVE_TYPE"))
        .thenReturn(List.of(leaveType));
    when(desk.findByOrganizationIdAndKindOrderByCreatedAtDesc(ORG, "TASK")).thenReturn(List.of(task));
    when(desk.findByOrganizationIdAndKindOrderByCreatedAtDesc(ORG, "INVENTORY")).thenReturn(List.of());
    when(desk.findByIdAndOrganizationId(ownLeave.getId(), ORG)).thenReturn(Optional.of(ownLeave));
    when(desk.save(any(CampusDeskItemEntity.class))).thenAnswer(i -> i.getArgument(0));

    when(relationships.resolve(any()))
        .thenAnswer(
            inv -> {
              TenantScope s = inv.getArgument(0);
              String role = s.roleCode() == null ? "" : s.roleCode();
              if (role.equals("PARENT") || role.equals("GUARDIAN")) {
                return AccessScope.of("PARENT", List.of(CHILD_ID), List.of("ADM-1"), List.of("5-a"));
              }
              if (role.equals("TEACHER")) {
                return "teacher-own".equals(s.userId())
                    ? AccessScope.of("TEACHER", List.of(CHILD_ID), List.of("ADM-1"), List.of("5-a"))
                    : AccessScope.empty("TEACHER");
              }
              if (role.equals("STUDENT")) {
                return "student-own".equals(s.userId())
                    ? AccessScope.of("STUDENT", List.of(CHILD_ID), List.of("ADM-1"), List.of("5-a"))
                    : AccessScope.empty("STUDENT");
              }
              return AccessScope.elevated();
            });

    mvc =
        MockMvcBuilders.standaloneSetup(
                new CampusDeskController(
                    new CampusDeskService(
                        desk, studentRecords, engines, relationships)),
                new AppUserController(new AppUserService(appUsers)))
            .setControllerAdvice(new StudentExceptionHandler())
            .addFilters(new TenantFilter())
            .build();
  }

  private static CampusDeskItemEntity item(
      String kind, String subjectRef, String status, Map<String, Object> payload) {
    CampusDeskItemEntity e = new CampusDeskItemEntity();
    e.setId(UUID.randomUUID());
    e.setOrganizationId(ORG);
    e.setBranchId("main");
    e.setKind(kind);
    e.setStatus(status);
    e.setSubjectType("STUDENT");
    e.setSubjectRef(subjectRef);
    e.setTitle(kind);
    e.setPayload(payload);
    e.setCreatedAt(Instant.now());
    e.setUpdatedAt(Instant.now());
    return e;
  }

  private static MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder req, String role, String json) {
    return as(req, role, json, "u1");
  }

  private static MockHttpServletRequestBuilder as(
      MockHttpServletRequestBuilder req, String role, String json, String userId) {
    req.header("X-Tenant-Id", ORG).header("X-Branch-Id", "main").header("X-User-Id", userId);
    if (role != null) {
      req.header("X-Role-Code", role);
    }
    req.contentType(MediaType.APPLICATION_JSON);
    return json == null ? req : req.content(json);
  }

  private static MockHttpServletRequestBuilder asStudent(
      MockHttpServletRequestBuilder req, String userId, String json) {
    return as(req, "STUDENT", json, userId);
  }

  // --- linked student token ---

  @Test
  void linkedStudentSeesOnlyOwnLeaveAndGatePasses() throws Exception {
    mvc.perform(asStudent(get("/api/student/desk/LEAVE"), "student-own", null))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(1))
        .andExpect(jsonPath("$.data[0].subjectRef").value(CHILD_ID));
    mvc.perform(asStudent(get("/api/student/desk/GATE_PASS"), "student-own", null))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(1))
        .andExpect(jsonPath("$.data[0].subjectRef").value(CHILD_ID));
    mvc.perform(asStudent(get("/api/student/desk/LEAVE"), "student-other", null))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(0));
    mvc.perform(asStudent(get("/api/student/desk/TASK"), "student-own", null))
        .andExpect(status().isForbidden());
  }

  @Test
  void linkedStudentCanRequestOwnLeaveButNotForAnotherStudent() throws Exception {
    mvc.perform(
            asStudent(
                post("/api/student/desk/LEAVE"),
                "student-own",
                "{\"subjectRef\":\"" + CHILD_ID + "\",\"status\":\"APPROVED\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.status").value("PENDING"))
        .andExpect(jsonPath("$.data.subjectRef").value(CHILD_ID));
    mvc.perform(asStudent(post("/api/student/desk/LEAVE"), "student-own", "{\"title\":\"Leave\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.subjectRef").value(CHILD_ID));
    mvc.perform(
            asStudent(
                post("/api/student/desk/LEAVE"), "student-own", "{\"subjectRef\":\"" + OTHER_ID + "\"}"))
        .andExpect(status().isForbidden());
    mvc.perform(
            asStudent(
                post("/api/student/desk/LEAVE"), "student-other", "{\"subjectRef\":\"" + CHILD_ID + "\"}"))
        .andExpect(status().isForbidden());
    mvc.perform(asStudent(post("/api/student/desk/LEAVE"), "student-other", "{}"))
        .andExpect(status().isForbidden());
    mvc.perform(
            asStudent(
                post("/api/student/desk/GATE_PASS"), "student-own", "{\"subjectRef\":\"" + CHILD_ID + "\"}"))
        .andExpect(status().isForbidden());
    verify(desk, org.mockito.Mockito.times(2)).save(any(CampusDeskItemEntity.class));
  }

  @Test
  void linkedStudentCannotChangeStatusOrManageAppUsers() throws Exception {
    mvc.perform(
            asStudent(
                post("/api/student/desk/items/" + ownLeave.getId() + "/status"),
                "student-own",
                "{\"status\":\"APPROVED\"}"))
        .andExpect(status().isForbidden());
    mvc.perform(asStudent(get("/api/student/app-users"), "student-own", null)).andExpect(status().isForbidden());
    mvc.perform(asStudent(post("/api/student/app-users"), "student-own", "{\"username\":\"x\"}"))
        .andExpect(status().isForbidden());
  }

  // --- desk list ---

  @Test
  void parentSeesOnlyOwnChildLeaveAndGatePasses() throws Exception {
    mvc.perform(as(get("/api/student/desk/LEAVE"), "PARENT", null))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(1))
        .andExpect(jsonPath("$.data[0].subjectRef").value(CHILD_ID));
    mvc.perform(as(get("/api/student/desk/GATE_PASS"), "GUARDIAN", null))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(1))
        .andExpect(jsonPath("$.data[0].subjectRef").value(CHILD_ID));
  }

  @Test
  void parentCanReadTheLeaveTypeCatalogForTheApplyForm() throws Exception {
    mvc.perform(as(get("/api/student/desk/LEAVE_TYPE"), "PARENT", null))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(1));
  }

  @Test
  void studentWithoutSelfLinkSeesNoChildItems() throws Exception {
    mvc.perform(as(get("/api/student/desk/LEAVE"), "STUDENT", null))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(0));
    mvc.perform(as(get("/api/student/desk/GATE_PASS"), "STUDENT", null))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(0));
  }

  @Test
  void portalCannotListStaffOnlyKinds() throws Exception {
    for (String role : List.of("PARENT", "STUDENT")) {
      for (String kind : List.of("TASK", "INVENTORY", "TEACHER_DIARY", "VISIT_PURPOSE", "EXIT_GATE")) {
        mvc.perform(as(get("/api/student/desk/" + kind), role, null)).andExpect(status().isForbidden());
      }
    }
  }

  @Test
  void staffStillSeesEverythingOnTheirCampus() throws Exception {
    for (String role : List.of("SHOP_OWNER", "RECEPTION")) {
      mvc.perform(as(get("/api/student/desk/LEAVE"), role, null))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.data.length()").value(2));
      mvc.perform(as(get("/api/student/desk/GATE_PASS"), role, null))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.data.length()").value(2));
      mvc.perform(as(get("/api/student/desk/TASK"), role, null)).andExpect(status().isOk());
    }
  }

  @Test
  void roleLessCallerIsForbiddenEverywhereOnTheDesk() throws Exception {
    mvc.perform(as(get("/api/student/desk/LEAVE"), null, null)).andExpect(status().isForbidden());
    mvc.perform(as(post("/api/student/desk/LEAVE"), null, "{\"subjectRef\":\"" + CHILD_ID + "\"}"))
        .andExpect(status().isForbidden());
    mvc.perform(
            as(post("/api/student/desk/items/" + ownLeave.getId() + "/status"), null, "{\"status\":\"APPROVED\"}"))
        .andExpect(status().isForbidden());
    verify(desk, never()).save(any());
  }

  // --- desk create ---

  @Test
  void parentCanRequestLeaveForOwnChildAndItStartsPending() throws Exception {
    mvc.perform(
            as(
                post("/api/student/desk/LEAVE"),
                "PARENT",
                "{\"subjectRef\":\"" + CHILD_ID + "\",\"title\":\"Leave\",\"status\":\"APPROVED\","
                    + "\"payload\":{\"stepSequence\":9,\"assignRole\":\"SYSTEM\",\"days\":2}}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.status").value("PENDING"))
        .andExpect(jsonPath("$.data.subjectRef").value(CHILD_ID));
    ArgumentCaptor<CampusDeskItemEntity> saved = ArgumentCaptor.forClass(CampusDeskItemEntity.class);
    verify(desk).save(saved.capture());
    assertEquals("PENDING", saved.getValue().getStatus());
    assertTrue(!saved.getValue().getPayload().containsKey("stepSequence"));
    assertTrue(!saved.getValue().getPayload().containsKey("assignRole"));
    assertEquals(2, saved.getValue().getPayload().get("days"));
  }

  @Test
  void parentWithOneChildMayLeaveSubjectBlank() throws Exception {
    mvc.perform(as(post("/api/student/desk/LEAVE"), "PARENT", "{\"title\":\"Leave\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.subjectRef").value(CHILD_ID));
  }

  @Test
  void parentCannotRequestLeaveForAnotherChildOrCreateOtherDeskItems() throws Exception {
    mvc.perform(as(post("/api/student/desk/LEAVE"), "PARENT", "{\"subjectRef\":\"" + OTHER_ID + "\"}"))
        .andExpect(status().isForbidden());
    for (String kind : List.of("GATE_PASS", "TASK", "LEAVE_TYPE", "PTM", "INVENTORY")) {
      mvc.perform(as(post("/api/student/desk/" + kind), "PARENT", "{\"subjectRef\":\"" + CHILD_ID + "\"}"))
          .andExpect(status().isForbidden());
    }
    verify(desk, never()).save(any());
  }

  @Test
  void studentCannotCreateAnyDeskItem() throws Exception {
    for (String kind : List.of("LEAVE", "GATE_PASS", "TASK")) {
      mvc.perform(as(post("/api/student/desk/" + kind), "STUDENT", "{\"subjectRef\":\"" + CHILD_ID + "\"}"))
          .andExpect(status().isForbidden());
    }
    verify(desk, never()).save(any());
  }

  @Test
  void staffCanStillCreateLeaveForAnyStudent() throws Exception {
    for (String role : List.of("SHOP_OWNER", "RECEPTION")) {
      mvc.perform(
              as(
                  post("/api/student/desk/LEAVE"),
                  role,
                  "{\"subjectRef\":\"" + OTHER_ID + "\",\"status\":\"APPROVED\"}"))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.data.subjectRef").value(OTHER_ID))
          .andExpect(jsonPath("$.data.status").value("APPROVED"));
    }
  }

  // --- desk status ---

  @Test
  void portalCannotChangeDeskItemStatus() throws Exception {
    for (String role : List.of("PARENT", "GUARDIAN", "STUDENT")) {
      mvc.perform(
              as(
                  post("/api/student/desk/items/" + ownLeave.getId() + "/status"),
                  role,
                  "{\"status\":\"APPROVED\"}"))
          .andExpect(status().isForbidden());
    }
    verify(desk, never()).save(any());
  }

  @Test
  void staffCanStillChangeDeskItemStatus() throws Exception {
    mvc.perform(
            as(
                post("/api/student/desk/items/" + ownLeave.getId() + "/status"),
                "SHOP_OWNER",
                "{\"status\":\"REJECTED\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.status").value("REJECTED"));
  }

  // --- teacher: assigned sections only ---

  private static MockHttpServletRequestBuilder asTeacher(
      MockHttpServletRequestBuilder req, String userId, String json) {
    return as(req, "TEACHER", json, userId);
  }

  @Test
  void assignedTeacherListsOnlyStudentsInTheirSections() throws Exception {
    mvc.perform(asTeacher(get("/api/student/desk/LEAVE"), "teacher-own", null))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(1))
        .andExpect(jsonPath("$.data[0].subjectRef").value(CHILD_ID));
    mvc.perform(asTeacher(get("/api/student/desk/GATE_PASS"), "teacher-own", null))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(1))
        .andExpect(jsonPath("$.data[0].subjectRef").value(CHILD_ID));
  }

  @Test
  void teacherWithoutAssignedSectionsListsNothingStudentKeyed() throws Exception {
    for (String kind : List.of("LEAVE", "GATE_PASS")) {
      mvc.perform(asTeacher(get("/api/student/desk/" + kind), "teacher-none", null))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.data.length()").value(0));
    }
  }

  @Test
  void teacherSeesCatalogsButOnlyOwnPersonalItems() throws Exception {
    mvc.perform(asTeacher(get("/api/student/desk/LEAVE_TYPE"), "teacher-own", null))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(0));
    task.setCreatedBy("teacher-own");
    mvc.perform(asTeacher(get("/api/student/desk/TASK"), "teacher-own", null))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(1));
    mvc.perform(asTeacher(get("/api/student/desk/TASK"), "teacher-none", null))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(0));
  }

  @Test
  void assignedTeacherCanCreateLeaveForOwnStudentOnly() throws Exception {
    mvc.perform(
            asTeacher(
                post("/api/student/desk/LEAVE"),
                "teacher-own",
                "{\"subjectRef\":\"" + CHILD_ID + "\",\"status\":\"APPROVED\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.subjectRef").value(CHILD_ID));
    mvc.perform(
            asTeacher(post("/api/student/desk/LEAVE"), "teacher-own", "{\"subjectRef\":\"" + OTHER_ID + "\"}"))
        .andExpect(status().isForbidden());
    mvc.perform(asTeacher(post("/api/student/desk/LEAVE"), "teacher-own", "{\"title\":\"Leave\"}"))
        .andExpect(status().isForbidden());
    mvc.perform(
            asTeacher(post("/api/student/desk/LEAVE"), "teacher-none", "{\"subjectRef\":\"" + CHILD_ID + "\"}"))
        .andExpect(status().isForbidden());
    verify(desk, org.mockito.Mockito.times(1)).save(any(CampusDeskItemEntity.class));
  }

  @Test
  void assignedTeacherCanIssueStudentGatePassOnlyForOwnStudent() throws Exception {
    ownGatePass.setStatus("RETURNED");
    mvc.perform(
            asTeacher(
                post("/api/student/desk/GATE_PASS"),
                "teacher-own",
                "{\"subjectRef\":\"" + CHILD_ID + "\",\"payload\":{\"purpose\":\"Doctor\"}}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.subjectRef").value(CHILD_ID));
    mvc.perform(
            asTeacher(
                post("/api/student/desk/GATE_PASS"),
                "teacher-own",
                "{\"subjectRef\":\"" + OTHER_ID + "\",\"payload\":{\"purpose\":\"Doctor\"}}"))
        .andExpect(status().isForbidden());
    mvc.perform(
            asTeacher(
                post("/api/student/desk/GATE_PASS"),
                "teacher-own",
                "{\"subjectType\":\"VISITOR\",\"payload\":{\"passType\":\"VISITOR\",\"purpose\":\"Meet\"}}"))
        .andExpect(status().isForbidden());
    verify(desk, org.mockito.Mockito.times(1)).save(any(CampusDeskItemEntity.class));
  }

  @Test
  void teacherCannotCreateCatalogEntries() throws Exception {
    for (String kind : List.of("LEAVE_TYPE", "VISIT_PURPOSE", "EXIT_GATE")) {
      mvc.perform(asTeacher(post("/api/student/desk/" + kind), "teacher-own", "{\"title\":\"x\"}"))
          .andExpect(status().isForbidden());
    }
    verify(desk, never()).save(any());
  }

  @Test
  void teacherCanChangeStatusOnlyForTheirOwnStudentsItems() throws Exception {
    when(desk.findByIdAndOrganizationId(otherLeave.getId(), ORG)).thenReturn(Optional.of(otherLeave));
    mvc.perform(
            asTeacher(
                post("/api/student/desk/items/" + ownLeave.getId() + "/status"),
                "teacher-own",
                "{\"status\":\"REJECTED\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.status").value("REJECTED"));
    mvc.perform(
            asTeacher(
                post("/api/student/desk/items/" + otherLeave.getId() + "/status"),
                "teacher-own",
                "{\"status\":\"APPROVED\"}"))
        .andExpect(status().isForbidden());
    mvc.perform(
            asTeacher(
                post("/api/student/desk/items/" + ownLeave.getId() + "/status"),
                "teacher-none",
                "{\"status\":\"APPROVED\"}"))
        .andExpect(status().isForbidden());
    verify(desk, org.mockito.Mockito.times(1)).save(any(CampusDeskItemEntity.class));
  }

  // --- app users ---

  @Test
  void portalAndTeacherRolesCannotListSaveOrResetAppUsers() throws Exception {
    String body = "{\"username\":\"victim\",\"roleCode\":\"PARENT\"}";
    for (String role : List.of("PARENT", "GUARDIAN", "STUDENT", "TEACHER")) {
      mvc.perform(as(get("/api/student/app-users"), role, null)).andExpect(status().isForbidden());
      mvc.perform(as(post("/api/student/app-users"), role, body)).andExpect(status().isForbidden());
      mvc.perform(as(post("/api/student/app-users/reset-password"), role, body))
          .andExpect(status().isForbidden());
    }
    verify(appUsers, never()).findByOrganizationIdOrderByUpdatedAtDesc(anyString());
    verify(appUsers, never()).save(any());
  }

  @Test
  void roleLessCallerCannotUseAppUsers() throws Exception {
    mvc.perform(as(get("/api/student/app-users"), null, null)).andExpect(status().isForbidden());
    mvc.perform(as(post("/api/student/app-users"), null, "{\"username\":\"x\"}"))
        .andExpect(status().isForbidden());
  }

  @Test
  void adminStaffStillManageAppUsers() throws Exception {
    AppUserEntity existing = new AppUserEntity();
    existing.setId(UUID.randomUUID());
    existing.setOrganizationId(ORG);
    existing.setRoleCode("PARENT");
    existing.setUsername("p1");
    existing.setUpdatedAt(Instant.now());
    when(appUsers.findByOrganizationIdOrderByUpdatedAtDesc(ORG)).thenReturn(List.of(existing));
    when(appUsers.save(any(AppUserEntity.class))).thenAnswer(i -> i.getArgument(0));
    for (String role : List.of("SHOP_OWNER", "ADMIN", "PRINCIPAL", "RECEPTION")) {
      mvc.perform(as(get("/api/student/app-users"), role, null))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.data.length()").value(1));
      mvc.perform(as(post("/api/student/app-users"), role, "{\"username\":\"p2\",\"roleCode\":\"PARENT\"}"))
          .andExpect(status().isOk());
      mvc.perform(
              as(
                  post("/api/student/app-users/reset-password"),
                  role,
                  "{\"username\":\"p2\",\"roleCode\":\"PARENT\"}"))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.data.resetRequested").value(true));
    }
  }
}
