package com.sugamflow.school.student.parent;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sugamflow.school.student.parent.ParentGuardianLinker.StampResult;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.service.RelationshipAccessService;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ParentGuardianLinkerTest {

  @Test
  void stampsExistingGuardianAndIsIdempotent() {
    StudentRecordEntity student =
        student(
            "ADM-1",
            List.of(
                mutableGuardian("Dad", "Father", "9876543210", null, null, null)));

    StampResult first =
        ParentGuardianLinker.stamp(student, "parent-9876543210", "Dad", "admin");
    assertTrue(first.changed());
    assertFalse(first.alreadyLinked());
    assertTrue(ParentGuardianLinker.isLinked(student.getAnswers(), "parent-9876543210"));
    assertTrue(RelationshipAccessService.guardianMatches(student.getAnswers(), "parent-9876543210"));

    @SuppressWarnings("unchecked")
    Map<String, Object> guardian =
        ((List<Map<String, Object>>) student.getAnswers().get("guardians")).get(0);
    assertEquals("parent-9876543210", guardian.get("userId"));
    assertEquals("parent-9876543210", guardian.get("username"));
    assertEquals("parent-9876543210", guardian.get("authUsername"));

    StampResult second =
        ParentGuardianLinker.stamp(student, "parent-9876543210", "Dad", "admin");
    assertFalse(second.changed());
    assertTrue(second.alreadyLinked());
  }

  @Test
  void appendsGuardianWhenNoneExist() {
    StudentRecordEntity student = student("ADM-2", List.of());
    StampResult result =
        ParentGuardianLinker.stamp(student, "parent-9000000001", "Mr Rao", "admin");
    assertTrue(result.changed());
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> guardians =
        (List<Map<String, Object>>) student.getAnswers().get("guardians");
    assertEquals(1, guardians.size());
    assertEquals("Mr Rao", guardians.get(0).get("fullName"));
    assertEquals("parent-9000000001", guardians.get(0).get("username"));
  }

  @Test
  void unstampClearsIdentityOnly() {
    StudentRecordEntity student =
        student(
            "ADM-3",
            List.of(
                mutableGuardian(
                    "Mom", "Mother", "9111111111", "parent-9111111111", "parent-9111111111", "parent-9111111111")));
    assertTrue(ParentGuardianLinker.unstamp(student, "parent-9111111111", "admin"));
    assertFalse(ParentGuardianLinker.isLinked(student.getAnswers(), "parent-9111111111"));
    @SuppressWarnings("unchecked")
    Map<String, Object> guardian =
        ((List<Map<String, Object>>) student.getAnswers().get("guardians")).get(0);
    assertEquals("Mom", guardian.get("fullName"));
    assertEquals("9111111111", guardian.get("mobile"));
    assertFalse(guardian.containsKey("userId"));
    assertFalse(guardian.containsKey("username"));
    assertFalse(guardian.containsKey("authUsername"));
  }

  private static StudentRecordEntity student(String admissionNo, List<Map<String, Object>> guardians) {
    StudentRecordEntity e = new StudentRecordEntity();
    e.setId(UUID.randomUUID());
    e.setOrganizationId("NAT-01");
    e.setAdmissionNo(admissionNo);
    e.setFormKey("student_master");
    e.setStatus("ACTIVE");
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("fullName", "Child");
    answers.put("guardians", new ArrayList<>(guardians));
    e.setAnswers(answers);
    e.setHistory(new ArrayList<>());
    e.setCreatedAt(Instant.now());
    e.setUpdatedAt(Instant.now());
    return e;
  }

  private static Map<String, Object> mutableGuardian(
      String name, String relation, String mobile, String userId, String username, String auth) {
    Map<String, Object> g = new LinkedHashMap<>();
    g.put("fullName", name);
    g.put("relation", relation);
    g.put("mobile", mobile);
    if (userId != null) {
      g.put("userId", userId);
    }
    if (username != null) {
      g.put("username", username);
    }
    if (auth != null) {
      g.put("authUsername", auth);
    }
    return g;
  }
}
