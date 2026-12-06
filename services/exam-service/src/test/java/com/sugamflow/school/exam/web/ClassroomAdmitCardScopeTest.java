package com.sugamflow.school.exam.web;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.tenant.TenantFilter;
import com.sugamflow.school.exam.integration.AcademicClient;
import com.sugamflow.school.exam.integration.ConfigEngineClient;
import com.sugamflow.school.exam.integration.StudentAccessClient;
import com.sugamflow.school.exam.integration.StudentDirectoryClient;
import com.sugamflow.school.exam.persistence.entity.ClassroomItemEntity;
import com.sugamflow.school.exam.persistence.entity.ClassroomResponseEntity;
import com.sugamflow.school.exam.persistence.entity.ExamDefinitionEntity;
import com.sugamflow.school.exam.persistence.repo.ClassroomItemRepository;
import com.sugamflow.school.exam.persistence.repo.ClassroomResponseRepository;
import com.sugamflow.school.exam.persistence.repo.ExamDefinitionRepository;
import com.sugamflow.school.exam.service.AdmitCardPdfService;
import com.sugamflow.school.exam.service.AdmitCardService;
import com.sugamflow.school.exam.service.ClassroomService;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class ClassroomAdmitCardScopeTest {

  private static final String ORG = "demo-school";
  private static final UUID SECTION = UUID.randomUUID();

  private ClassroomItemRepository items;
  private ClassroomResponseRepository responses;
  private StudentAccessClient access;
  private ExamDefinitionRepository definitions;
  private AcademicClient academic;
  private StudentDirectoryClient directory;
  private AdmitCardPdfService pdf;
  private ConfigEngineClient config;
  private MockMvc mvc;

  private ClassroomItemEntity study;
  private ClassroomItemEntity draftStudy;
  private ClassroomItemEntity quiz;
  private ClassroomItemEntity question;
  private ClassroomItemEntity offlineTest;

  @BeforeEach
  void setUp() {
    items = mock(ClassroomItemRepository.class);
    responses = mock(ClassroomResponseRepository.class);
    access = mock(StudentAccessClient.class);
    definitions = mock(ExamDefinitionRepository.class);
    academic = mock(AcademicClient.class);
    directory = mock(StudentDirectoryClient.class);
    pdf = mock(AdmitCardPdfService.class);
    config = mock(ConfigEngineClient.class);
    when(config.terminologyNoun(any(), eq("class"), anyString())).thenReturn("Class");
    when(config.terminologyNoun(any(), eq("section"), anyString())).thenReturn("Section");
    when(config.terminologyNoun(any(), eq("subject"), anyString())).thenReturn("Subject");
    when(config.terminologyNoun(any(), eq("classTeacher"), anyString())).thenReturn("Class Teacher");

    study = item("STUDY_MATERIAL", "PUBLISHED");
    draftStudy = item("STUDY_MATERIAL", "DRAFT");
    quiz = item("QUIZ", "PUBLISHED");
    question = item("QUESTION", "PUBLISHED");
    offlineTest = item("OFFLINE_TEST", "PUBLISHED");
    for (ClassroomItemEntity e : List.of(study, draftStudy, quiz, question, offlineTest)) {
      when(items.findByIdAndOrganizationId(e.getId(), ORG)).thenReturn(Optional.of(e));
    }
    when(items.findByOrganizationIdAndKindOrderByCreatedAtDesc(ORG, "STUDY_MATERIAL"))
        .thenReturn(List.of(study, draftStudy));
    when(items.findByOrganizationIdAndKindOrderByCreatedAtDesc(ORG, "QUIZ")).thenReturn(List.of(quiz));
    when(items.findByOrganizationIdAndKindOrderByCreatedAtDesc(ORG, "QUESTION"))
        .thenReturn(List.of(question));
    when(items.findByOrganizationIdAndKindOrderByCreatedAtDesc(ORG, "OFFLINE_TEST"))
        .thenReturn(List.of(offlineTest));
    when(items.save(any(ClassroomItemEntity.class))).thenAnswer(i -> i.getArgument(0));
    when(responses.save(any(ClassroomResponseEntity.class))).thenAnswer(i -> i.getArgument(0));
    when(responses.findByOrganizationIdAndItemIdOrderByCreatedAtDesc(ORG, quiz.getId()))
        .thenReturn(
            List.of(
                response(quiz.getId(), "ADM-1", "9"),
                response(quiz.getId(), "ADM-2", "4"),
                response(quiz.getId(), "ADM-1", "7")));

    when(access.resolve(any()))
        .thenAnswer(
            inv -> {
              com.sugamflow.school.common.tenant.TenantScope s = inv.getArgument(0);
              String role = s.roleCode() == null ? "" : s.roleCode();
              if (role.equals("PARENT")) {
                return AccessScope.of("PARENT", List.of("stu-1"), List.of("ADM-1"), List.of("5-a"));
              }
              if (role.equals("STUDENT")) {
                return "student-own".equals(s.userId())
                    ? AccessScope.of("STUDENT", List.of("stu-1"), List.of("ADM-1"), List.of("5-a"))
                    : AccessScope.empty("STUDENT");
              }
              if (role.equals("TEACHER")) {
                if ("teacher-5a".equals(s.userId())) {
                  return AccessScope.of("TEACHER", List.of("stu-1"), List.of("ADM-1"), List.of("5-a"));
                }
                if ("teacher-9b".equals(s.userId())) {
                  return AccessScope.of("TEACHER", List.of("stu-9"), List.of("ADM-9"), List.of("9-b"));
                }
                return AccessScope.empty("TEACHER");
              }
              return AccessScope.elevated();
            });

    ExamDefinitionEntity def = new ExamDefinitionEntity();
    def.setId(UUID.randomUUID());
    def.setName("Unit test 1");
    def.setStatus("SCHEDULED");
    def.setExamDate(LocalDate.of(2026, 2, 2));
    when(definitions.findByOrganizationIdAndSectionIdOrderByUpdatedAtDesc(ORG, SECTION))
        .thenReturn(List.of(def));
    when(academic.getSection(any(), anyString())).thenReturn(Map.of("studentLabel", "5-A"));
    when(academic.listSubjects(any())).thenReturn(List.of());
    when(directory.listByClassSection(any(), eq("5-A"), anyInt()))
        .thenReturn(
            List.of(
                Map.of("id", "stu-1", "admissionNo", "ADM-1", "fullName", "Own Child"),
                Map.of("id", "stu-2", "admissionNo", "ADM-2", "fullName", "Other Child")));
    when(pdf.render(any(), anyString())).thenReturn(new byte[] {1, 2, 3});

    mvc =
        MockMvcBuilders.standaloneSetup(
                new ClassroomController(new ClassroomService(items, responses, access)),
                new AdmitCardController(
                    new AdmitCardService(definitions, academic, directory, access, config), pdf))
            .setControllerAdvice(new ExamExceptionHandler())
            .addFilters(new TenantFilter())
            .build();
  }

  private static ClassroomItemEntity item(String kind, String status) {
    ClassroomItemEntity e = new ClassroomItemEntity();
    e.setId(UUID.randomUUID());
    e.setOrganizationId(ORG);
    e.setKind(kind);
    e.setStatus(status);
    e.setTitle(kind);
    e.setCreatedAt(Instant.now());
    return e;
  }

  private static ClassroomResponseEntity response(UUID itemId, String admissionNo, String score) {
    ClassroomResponseEntity r = new ClassroomResponseEntity();
    r.setId(UUID.randomUUID());
    r.setOrganizationId(ORG);
    r.setItemId(itemId);
    r.setAdmissionNo(admissionNo);
    r.setScore(new java.math.BigDecimal(score));
    r.setStatus("MARKED");
    r.setCreatedAt(Instant.now());
    return r;
  }

  private static MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder req, String role) {
    return as(req, role, "u1");
  }

  private static MockHttpServletRequestBuilder as(
      MockHttpServletRequestBuilder req, String role, String userId) {
    req.header("X-Tenant-Id", ORG).header("X-Branch-Id", "main").header("X-User-Id", userId);
    if (role != null) {
      req.header("X-Role-Code", role);
    }
    return req.contentType(MediaType.APPLICATION_JSON);
  }

  private static MockHttpServletRequestBuilder asStudent(MockHttpServletRequestBuilder req, String userId) {
    return as(req, "STUDENT", userId);
  }

  private static MockHttpServletRequestBuilder withBody(MockHttpServletRequestBuilder req, String json) {
    return req.content(json);
  }

  private static final String STAFF = "SHOP_OWNER";

  // --- classroom: lists ---

  @Test
  void parentAndStudentSeeOnlyPublishedPortalKinds() throws Exception {
    for (String role : List.of("PARENT", "STUDENT")) {
      mvc.perform(as(get("/api/exam/classroom/STUDY_MATERIAL"), role))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.data.length()").value(1));
      mvc.perform(as(get("/api/exam/classroom/QUIZ"), role)).andExpect(status().isOk());
      for (String kind : List.of("QUESTION", "OFFLINE_TEST", "LESSON_PLAN")) {
        mvc.perform(as(get("/api/exam/classroom/" + kind), role)).andExpect(status().isForbidden());
      }
    }
  }

  @Test
  void staffStillSeesEveryKindIncludingDrafts() throws Exception {
    for (String role : List.of(STAFF, "TEACHER")) {
      mvc.perform(as(get("/api/exam/classroom/STUDY_MATERIAL"), role))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.data.length()").value(2));
      mvc.perform(as(get("/api/exam/classroom/QUESTION"), role)).andExpect(status().isOk());
      mvc.perform(as(get("/api/exam/classroom/OFFLINE_TEST"), role)).andExpect(status().isOk());
    }
  }

  @Test
  void roleLessCallerIsForbiddenOnLists() throws Exception {
    mvc.perform(as(get("/api/exam/classroom/STUDY_MATERIAL"), null)).andExpect(status().isForbidden());
  }

  // --- classroom: writes ---

  @Test
  void portalRolesCannotCreateItemsPapersOrMarks() throws Exception {
    for (String role : List.of("PARENT", "STUDENT", "GUARDIAN")) {
      mvc.perform(withBody(as(post("/api/exam/classroom/STUDY_MATERIAL"), role), "{\"title\":\"x\"}"))
          .andExpect(status().isForbidden());
      mvc.perform(withBody(as(post("/api/exam/classroom/paper-builder"), role), "{}"))
          .andExpect(status().isForbidden());
      mvc.perform(
              withBody(
                  as(post("/api/exam/classroom/items/" + offlineTest.getId() + "/marks"), role),
                  "{\"csv\":\"ADM-1,99\"}"))
          .andExpect(status().isForbidden());
    }
    verify(items, never()).save(any());
    verify(responses, never()).save(any());
  }

  @Test
  void portalMarksFileUploadIsForbidden() throws Exception {
    org.springframework.mock.web.MockMultipartFile file =
        new org.springframework.mock.web.MockMultipartFile("file", "m.xlsx", "application/octet-stream", new byte[] {1});
    mvc.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart(
                    "/api/exam/classroom/items/" + offlineTest.getId() + "/marks-file")
                .file(file)
                .header("X-Tenant-Id", ORG)
                .header("X-Role-Code", "PARENT"))
        .andExpect(status().isForbidden());
    verify(responses, never()).save(any());
  }

  @Test
  void staffCanCreateAndImportMarks() throws Exception {
    mvc.perform(withBody(as(post("/api/exam/classroom/STUDY_MATERIAL"), STAFF), "{\"title\":\"x\"}"))
        .andExpect(status().isOk());
    mvc.perform(
            withBody(
                as(post("/api/exam/classroom/items/" + offlineTest.getId() + "/marks"), "TEACHER"),
                "{\"csv\":\"ADM-1,90\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.saved").value(1));
  }

  // --- classroom: responses ---

  @Test
  void parentReadsOnlyOwnChildResponsesAndStudentReadsNone() throws Exception {
    String url = "/api/exam/classroom/items/" + quiz.getId() + "/responses";
    mvc.perform(as(get(url), "PARENT"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(2))
        .andExpect(jsonPath("$.data[0].admissionNo").value("ADM-1"))
        .andExpect(jsonPath("$.data[1].admissionNo").value("ADM-1"));
    mvc.perform(as(get(url), "STUDENT"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(0));
    mvc.perform(as(get(url), STAFF))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(3));
    mvc.perform(as(get(url), "TEACHER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(3));
  }

  @Test
  void portalCannotReadResponsesOfNonPortalItems() throws Exception {
    mvc.perform(as(get("/api/exam/classroom/items/" + offlineTest.getId() + "/responses"), "PARENT"))
        .andExpect(status().isNotFound());
    mvc.perform(as(get("/api/exam/classroom/items/" + question.getId() + "/responses"), "STUDENT"))
        .andExpect(status().isNotFound());
  }

  @Test
  void parentCanAnswerQuizForOwnChildOnly() throws Exception {
    String url = "/api/exam/classroom/items/" + quiz.getId() + "/responses";
    mvc.perform(
            withBody(
                as(post(url), "PARENT"),
                "{\"admissionNo\":\"ADM-1\",\"score\":100,\"status\":\"MARKED\",\"payload\":{\"answer\":\"b\"}}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.admissionNo").value("ADM-1"))
        .andExpect(jsonPath("$.data.status").value("SUBMITTED"))
        .andExpect(jsonPath("$.data.score").doesNotExist());

    mvc.perform(withBody(as(post(url), "PARENT"), "{\"admissionNo\":\"ADM-2\"}"))
        .andExpect(status().isForbidden());
    mvc.perform(withBody(as(post(url), "PARENT"), "{}")).andExpect(status().isOk());
    ArgumentCaptor<ClassroomResponseEntity> saved = ArgumentCaptor.forClass(ClassroomResponseEntity.class);
    verify(responses, org.mockito.Mockito.times(2)).save(saved.capture());
    assertTrue(saved.getAllValues().stream().allMatch(r -> r.getScore() == null));
  }

  @Test
  void studentWithoutSelfLinkAndRoleLessCallerCannotAnswer() throws Exception {
    String url = "/api/exam/classroom/items/" + quiz.getId() + "/responses";
    mvc.perform(withBody(as(post(url), "STUDENT"), "{\"admissionNo\":\"ADM-1\"}"))
        .andExpect(status().isForbidden());
    mvc.perform(withBody(as(post(url), null), "{\"admissionNo\":\"ADM-1\"}"))
        .andExpect(status().isForbidden());
    verify(responses, never()).save(any());
  }

  @Test
  void portalCannotAnswerNonQuizOrDraftItems() throws Exception {
    mvc.perform(
            withBody(
                as(post("/api/exam/classroom/items/" + study.getId() + "/responses"), "PARENT"),
                "{\"admissionNo\":\"ADM-1\"}"))
        .andExpect(status().isForbidden());
    mvc.perform(
            withBody(
                as(post("/api/exam/classroom/items/" + draftStudy.getId() + "/responses"), "PARENT"),
                "{\"admissionNo\":\"ADM-1\"}"))
        .andExpect(status().isNotFound());
    verify(responses, never()).save(any());
  }

  @Test
  void staffCanStillRecordResponses() throws Exception {
    mvc.perform(
            withBody(
                as(post("/api/exam/classroom/items/" + quiz.getId() + "/responses"), STAFF),
                "{\"admissionNo\":\"ADM-9\",\"score\":5,\"status\":\"MARKED\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.status").value("MARKED"));
  }

  // --- admit cards ---

  @Test
  void parentAdmitCardContainsOnlyOwnChild() throws Exception {
    mvc.perform(as(get("/api/exam/admit-cards?sectionId=" + SECTION), "PARENT"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.students.length()").value(1))
        .andExpect(jsonPath("$.data.students[0].admissionNo").value("ADM-1"));
  }

  @Test
  void parentAdmitCardPdfIsBuiltFromOwnChildOnly() throws Exception {
    mvc.perform(as(get("/api/exam/admit-cards/pdf?sectionId=" + SECTION), "PARENT"))
        .andExpect(status().isOk());
    @SuppressWarnings("unchecked")
    ArgumentCaptor<Map<String, Object>> pack = ArgumentCaptor.forClass(Map.class);
    verify(pdf).render(pack.capture(), anyString());
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> students = (List<Map<String, Object>>) pack.getValue().get("students");
    assertEquals(1, students.size());
    assertEquals("ADM-1", students.get(0).get("admissionNo"));
    verify(directory, org.mockito.Mockito.times(1)).fetchPhoto(any(), any());
  }

  @Test
  void studentAdmitCardIsNotFoundAndLeaksNothing() throws Exception {
    mvc.perform(as(get("/api/exam/admit-cards?sectionId=" + SECTION), "STUDENT"))
        .andExpect(status().isNotFound());
    mvc.perform(as(get("/api/exam/admit-cards/pdf?sectionId=" + SECTION), "STUDENT"))
        .andExpect(status().isNotFound());
    verify(pdf, never()).render(any(), anyString());
  }

  @Test
  void parentWithNoChildInSectionGetsSameNotFoundAsEmptySection() throws Exception {
    when(directory.listByClassSection(any(), eq("5-A"), anyInt()))
        .thenReturn(List.of(Map.of("id", "stu-2", "admissionNo", "ADM-2", "fullName", "Other Child")));
    mvc.perform(as(get("/api/exam/admit-cards?sectionId=" + SECTION), "PARENT"))
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.message").value("No admit card found for your linked students"));
    when(definitions.findByOrganizationIdAndSectionIdOrderByUpdatedAtDesc(ORG, SECTION))
        .thenReturn(List.of());
    mvc.perform(as(get("/api/exam/admit-cards?sectionId=" + SECTION), "PARENT"))
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.message").value("No admit card found for your linked students"));
  }

  @Test
  void staffStillGetsWholeClassAdmitCards() throws Exception {
    for (String role : List.of(STAFF, "RECEPTION")) {
      mvc.perform(as(get("/api/exam/admit-cards?sectionId=" + SECTION), role))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.data.students.length()").value(2));
    }
  }

  @Test
  void assignedTeacherGetsOnlyStudentsInTheirSection() throws Exception {
    mvc.perform(as(get("/api/exam/admit-cards?sectionId=" + SECTION), "TEACHER", "teacher-5a"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.students.length()").value(1))
        .andExpect(jsonPath("$.data.students[0].admissionNo").value("ADM-1"));
  }

  @Test
  void assignedTeacherPdfIsBuiltFromTheirStudentsOnly() throws Exception {
    mvc.perform(as(get("/api/exam/admit-cards/pdf?sectionId=" + SECTION), "TEACHER", "teacher-5a"))
        .andExpect(status().isOk());
    @SuppressWarnings("unchecked")
    ArgumentCaptor<Map<String, Object>> pack = ArgumentCaptor.forClass(Map.class);
    verify(pdf).render(pack.capture(), anyString());
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> students = (List<Map<String, Object>>) pack.getValue().get("students");
    assertEquals(1, students.size());
    assertEquals("ADM-1", students.get(0).get("admissionNo"));
  }

  @Test
  void teacherCannotReadASectionTheyAreNotAssignedTo() throws Exception {
    mvc.perform(as(get("/api/exam/admit-cards?sectionId=" + SECTION), "TEACHER", "teacher-9b"))
        .andExpect(status().isForbidden());
    mvc.perform(as(get("/api/exam/admit-cards/pdf?sectionId=" + SECTION), "TEACHER", "teacher-9b"))
        .andExpect(status().isForbidden());
    verify(pdf, never()).render(any(), anyString());
  }

  @Test
  void teacherWithNoAssignedSectionsIsDeniedBeforeAnyLookup() throws Exception {
    mvc.perform(as(get("/api/exam/admit-cards?sectionId=" + SECTION), "TEACHER", "teacher-none"))
        .andExpect(status().isForbidden());
    mvc.perform(as(get("/api/exam/admit-cards/pdf?sectionId=" + SECTION), "TEACHER", "teacher-none"))
        .andExpect(status().isForbidden());
    verifyNoInteractions(directory, academic);
    verify(pdf, never()).render(any(), anyString());
  }

  @Test
  void roleLessCallerCannotReadAdmitCards() throws Exception {
    mvc.perform(as(get("/api/exam/admit-cards?sectionId=" + SECTION), null))
        .andExpect(status().isForbidden());
    verifyNoInteractions(directory, academic);
  }

  // --- linked student token ---

  @Test
  void linkedStudentReadsOnlyOwnResponses() throws Exception {
    String url = "/api/exam/classroom/items/" + quiz.getId() + "/responses";
    mvc.perform(asStudent(get(url), "student-own"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(2))
        .andExpect(jsonPath("$.data[0].admissionNo").value("ADM-1"))
        .andExpect(jsonPath("$.data[1].admissionNo").value("ADM-1"));
    mvc.perform(asStudent(get(url), "student-other"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(0));
  }

  @Test
  void linkedStudentCanAnswerQuizForThemselvesOnly() throws Exception {
    String url = "/api/exam/classroom/items/" + quiz.getId() + "/responses";
    mvc.perform(
            withBody(
                asStudent(post(url), "student-own"),
                "{\"admissionNo\":\"ADM-1\",\"score\":100,\"payload\":{\"answer\":\"b\"}}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.admissionNo").value("ADM-1"))
        .andExpect(jsonPath("$.data.status").value("SUBMITTED"))
        .andExpect(jsonPath("$.data.score").doesNotExist());
    mvc.perform(withBody(asStudent(post(url), "student-own"), "{}")).andExpect(status().isOk());
    mvc.perform(withBody(asStudent(post(url), "student-own"), "{\"admissionNo\":\"ADM-2\"}"))
        .andExpect(status().isForbidden());
    mvc.perform(withBody(asStudent(post(url), "student-other"), "{\"admissionNo\":\"ADM-1\"}"))
        .andExpect(status().isForbidden());
    mvc.perform(withBody(asStudent(post(url), "student-other"), "{}")).andExpect(status().isForbidden());
    verify(responses, org.mockito.Mockito.times(2)).save(any(ClassroomResponseEntity.class));
  }

  @Test
  void linkedStudentAdmitCardContainsOnlyOwnRecord() throws Exception {
    mvc.perform(asStudent(get("/api/exam/admit-cards?sectionId=" + SECTION), "student-own"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.students.length()").value(1))
        .andExpect(jsonPath("$.data.students[0].admissionNo").value("ADM-1"));
    mvc.perform(asStudent(get("/api/exam/admit-cards/pdf?sectionId=" + SECTION), "student-own"))
        .andExpect(status().isOk());
    @SuppressWarnings("unchecked")
    ArgumentCaptor<Map<String, Object>> pack = ArgumentCaptor.forClass(Map.class);
    verify(pdf).render(pack.capture(), anyString());
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> students = (List<Map<String, Object>>) pack.getValue().get("students");
    assertEquals(1, students.size());
    assertEquals("ADM-1", students.get(0).get("admissionNo"));
  }

  @Test
  void unlinkedStudentStillGetsNoAdmitCard() throws Exception {
    mvc.perform(asStudent(get("/api/exam/admit-cards?sectionId=" + SECTION), "student-other"))
        .andExpect(status().isNotFound());
    mvc.perform(asStudent(get("/api/exam/admit-cards/pdf?sectionId=" + SECTION), "student-other"))
        .andExpect(status().isNotFound());
  }
}
