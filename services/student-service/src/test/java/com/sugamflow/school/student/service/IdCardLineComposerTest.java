package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** IC-CFG-3 — shared Identity line composer (D5) + D6 fallback. */
class IdCardLineComposerTest {

  @Test
  void composeHonorsCustomOrderAndCaps() {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(
        fields,
        form(
            field("admissionNo", "Admission No", true, 2),
            field("bloodGroup", "Blood group", true, 0),
            field("mobile", "Mobile", true, 1),
            field("fullName", "Full Name", true, 9)));
    Map<String, Object> values = IdCardLineComposer.sampleStudentValues();
    IdCardLineComposer.ComposeResult result =
        IdCardLineComposer.compose(fields.values(), values, values);
    assertFalse(result.usedFallback());
    assertEquals(
        List.of("bloodGroup", "mobile", "admissionNo"),
        result.lines().stream().map(l -> String.valueOf(l.get("key"))).toList());
  }

  @Test
  void customOrderEmitsOnlyOneClassLine() {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(
        fields,
        form(
            field("classApplied", "Class", true, 0),
            field("classGrade", "Grade", true, 1),
            field("bloodGroup", "Blood Group", true, 2),
            field("mobile", "Mobile", true, 3)));
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("classGrade", "Grade 7");
    answers.put("sectionLetter", "B");
    answers.put("bloodGroup", "A+");
    answers.put("mobile", "9800001011");
    IdCardLineComposer.ComposeResult result =
        IdCardLineComposer.compose(fields.values(), answers, Map.of());
    assertFalse(result.usedFallback());
    assertEquals(
        List.of("classApplied", "bloodGroup", "mobile"),
        result.lines().stream().map(l -> String.valueOf(l.get("key"))).toList());
    assertEquals("A+", result.lines().get(1).get("value"));
  }

  @Test
  void bloodGroupPrintsWhenPrioritizedWithinCap() {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(
        fields,
        form(
            field("admissionNo", "Admission No", true, 0),
            field("rollNo", "Roll", true, 1),
            field("classApplied", "Class", true, 2),
            field("mobile", "Mobile", true, 3),
            field("classGrade", "Grade", true, 4),
            field("sectionLetter", "Section", true, 5),
            field("schoolStudentId", "School ID", true, 6),
            field("gender", "Gender", true, 7),
            field("dateOfBirth", "DOB", true, 8),
            field("bloodGroup", "Blood Group", true, 9),
            field("guardianFullName", "Guardian", true, 10)));
    // Put Blood Group first so it survives MAX_ID_CARD_LINES among many filled fields.
    IdCardLineComposer.applyOverrides(
        fields,
        List.of(
            Map.of("key", "bloodGroup", "showOnIdCard", true, "idCardOrder", 0),
            Map.of("key", "classApplied", "showOnIdCard", true, "idCardOrder", 1),
            Map.of("key", "rollNo", "showOnIdCard", true, "idCardOrder", 2),
            Map.of("key", "mobile", "showOnIdCard", true, "idCardOrder", 3),
            Map.of("key", "gender", "showOnIdCard", true, "idCardOrder", 4),
            Map.of("key", "guardianFullName", "showOnIdCard", true, "idCardOrder", 5),
            Map.of("key", "admissionNo", "showOnIdCard", true, "idCardOrder", 6),
            Map.of("key", "schoolStudentId", "showOnIdCard", true, "idCardOrder", 7),
            Map.of("key", "dateOfBirth", "showOnIdCard", true, "idCardOrder", 8),
            Map.of("key", "classGrade", "showOnIdCard", true, "idCardOrder", 9),
            Map.of("key", "sectionLetter", "showOnIdCard", true, "idCardOrder", 10)));
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("bloodGroup", "B+");
    answers.put("classGrade", "Grade 9");
    answers.put("sectionLetter", "A");
    answers.put("rollNo", "101");
    answers.put("mobile", "9711675041");
    answers.put("gender", "Male");
    answers.put("guardianFullName", "Suman Thakur");
    answers.put("admissionNo", "ADM-1");
    answers.put("schoolStudentId", "SF-1");
    answers.put("dateOfBirth", "2009-03-10");
    IdCardLineComposer.ComposeResult result =
        IdCardLineComposer.compose(fields.values(), answers, Map.of("admissionNo", "ADM-1"));
    assertEquals("bloodGroup", result.lines().get(0).get("key"));
    assertEquals("B+", result.lines().get(0).get("value"));
    assertTrue(result.lines().size() <= IdCardLineOrder.MAX_ID_CARD_LINES);
  }

  @Test
  void applyOverridesDriveLivePanelDraft() {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(fields, form(field("admissionNo", "Admission No", true, null)));
    IdCardLineComposer.applyOverrides(
        fields,
        List.of(
            Map.of("key", "admissionNo", "showOnIdCard", false),
            Map.of(
                "key",
                "bloodGroup",
                "label",
                "Blood group",
                "showOnIdCard",
                true,
                "idCardOrder",
                0)));
    IdCardLineComposer.ComposeResult result =
        IdCardLineComposer.compose(
            fields.values(), Map.of(), IdCardLineComposer.sampleStudentValues());
    assertEquals(1, result.lines().size());
    assertEquals("bloodGroup", result.lines().get(0).get("key"));
  }

  @Test
  void applyOverridesReplaceAbsorbedOrderSoDragCanRaiseIndex() {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(
        fields,
        form(
            field("admissionNo", "Admission No", true, 0),
            field("bloodGroup", "Blood Group", true, 1)));
    // Panel drag: Blood Group first, Admission later (higher index than absorbed).
    IdCardLineComposer.applyOverrides(
        fields,
        List.of(
            Map.of("key", "bloodGroup", "showOnIdCard", true, "idCardOrder", 0),
            Map.of("key", "admissionNo", "showOnIdCard", true, "idCardOrder", 1)));
    IdCardLineComposer.ComposeResult result =
        IdCardLineComposer.compose(
            fields.values(), Map.of(), IdCardLineComposer.sampleStudentValues());
    assertEquals(
        List.of("bloodGroup", "admissionNo"),
        result.lines().stream().map(l -> String.valueOf(l.get("key"))).toList());
  }

  @Test
  void zeroEnabledFieldsUsesD6Fallback() {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(fields, form(field("email", "Email", false, null)));
    IdCardLineComposer.ComposeResult result =
        IdCardLineComposer.compose(
            fields.values(), Map.of(), IdCardLineComposer.sampleStudentValues());
    assertTrue(result.usedFallback());
    assertFalse(result.lines().isEmpty());
    assertEquals("classApplied", result.lines().get(0).get("key"));
  }

  @Test
  void unorderedKeepsClassFirstHeuristic() {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(
        fields,
        form(
            field("admissionNo", "Admission No", true, null),
            field("classApplied", "Class", true, null),
            field("mobile", "Mobile", true, null)));
    IdCardLineComposer.ComposeResult result =
        IdCardLineComposer.compose(
            fields.values(), Map.of(), IdCardLineComposer.sampleStudentValues());
    assertFalse(result.usedFallback());
    assertEquals("classApplied", result.lines().get(0).get("key"));
  }

  @Test
  void staffComposeHonorsEmployeeMasterOrder() {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(
        fields,
        form(
            field("employeeNo", "Employee No", true, 2),
            field("designation", "Designation", true, 0),
            field("department", "Department", true, 1),
            field("fullName", "Full Name", true, 9)));
    Map<String, Object> values = IdCardLineComposer.sampleStaffValues();
    IdCardLineComposer.ComposeResult result =
        IdCardLineComposer.compose(
            fields.values(), values, values, IdCardLineComposer.staffSafetyNetLines(values));
    assertFalse(result.usedFallback());
    assertEquals(
        List.of("designation", "department", "employeeNo"),
        result.lines().stream().map(l -> String.valueOf(l.get("key"))).toList());
  }

  @Test
  void staffZeroEnabledUsesStaffSafetyNetNotStudentFallback() {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(fields, form(field("email", "Email", false, null)));
    Map<String, Object> values = IdCardLineComposer.sampleStaffValues();
    IdCardLineComposer.ComposeResult result =
        IdCardLineComposer.compose(
            fields.values(), Map.of(), values, IdCardLineComposer.staffSafetyNetLines(values));
    assertTrue(result.usedFallback());
    assertEquals("designation", result.lines().get(0).get("key"));
    assertEquals("Teacher", result.lines().get(0).get("value"));
  }

  @Test
  void composeOmitsEmptyEnabledFields() {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(
        fields,
        form(
            field("admissionNo", "Admission No", true, 0),
            field("dateOfBirth", "Date of Birth", true, 1),
            field("bloodGroup", "Blood Group", true, 2),
            field("guardianFullName", "Guardian Name", true, 3),
            field("mobile", "Mobile", true, 4)));
    Map<String, Object> values = new LinkedHashMap<>();
    values.put("admissionNo", "ADM-1");
    values.put("mobile", "9310880575");
    // dob / blood / guardian intentionally missing
    IdCardLineComposer.ComposeResult result =
        IdCardLineComposer.compose(fields.values(), Map.of(), values);
    assertFalse(result.usedFallback());
    assertEquals(
        List.of("admissionNo", "mobile"),
        result.lines().stream().map(l -> String.valueOf(l.get("key"))).toList());
    assertTrue(
        result.lines().stream()
            .noneMatch(l -> "—".equals(String.valueOf(l.get("value")))));
  }

  @Test
  void dobAndDateOfBirthCollapseToOneLine() {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(
        fields,
        form(
            field("dob", "DOB", true, 0),
            field("dateOfBirth", "Date of Birth", true, 1),
            field("bloodGroup", "Blood Group", true, 2)));
    assertEquals(2, fields.size());
    assertTrue(fields.containsKey("dateOfBirth"));
    assertFalse(fields.containsKey("dob"));
    IdCardLineComposer.ComposeResult result =
        IdCardLineComposer.compose(
            fields.values(), Map.of(), IdCardLineComposer.sampleStudentValues());
    assertFalse(result.usedFallback());
    assertEquals(
        List.of("dateOfBirth", "bloodGroup"),
        result.lines().stream().map(l -> String.valueOf(l.get("key"))).toList());
  }

  @Test
  void overrideAliasesCollapseAndHonorOff() {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(
        fields,
        form(
            field("dob", "DOB", true, null),
            field("mobileNo", "Mobile No", true, null),
            field("admissionNo", "Admission No", true, null)));
    IdCardLineComposer.applyOverrides(
        fields,
        List.of(
            Map.of("key", "dateOfBirth", "showOnIdCard", false),
            Map.of("key", "mobile", "showOnIdCard", false),
            Map.of("key", "admissionNo", "showOnIdCard", true, "idCardOrder", 0)));
    IdCardLineComposer.ComposeResult result =
        IdCardLineComposer.compose(
            fields.values(), Map.of(), IdCardLineComposer.sampleStudentValues());
    assertEquals(1, result.lines().size());
    assertEquals("admissionNo", result.lines().get(0).get("key"));
  }

  @Test
  void guardianNameFieldResolvesFatherOrGuardiansArray() {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(
        fields,
        form(
            field("guardianName", "Guardian Name", true, 0),
            field("mobile", "Mobile", true, 1)));
    assertTrue(fields.containsKey("guardianFullName"));
    assertFalse(fields.containsKey("guardianName"));

    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("fatherName", "Suresh Kapoor");
    answers.put("mobile", "9876543210");
    IdCardLineComposer.ComposeResult fromFather =
        IdCardLineComposer.compose(fields.values(), answers, Map.of("mobile", "9876543210"));
    assertEquals("Suresh Kapoor", fromFather.lines().get(0).get("value"));
    assertEquals("guardianFullName", fromFather.lines().get(0).get("key"));

    Map<String, Object> withGuardians = new LinkedHashMap<>();
    withGuardians.put(
        "guardians",
        List.of(Map.of("fullName", "Rina Kapoor", "relation", "Mother", "isPrimary", true)));
    withGuardians.put("mobile", "9876543210");
    IdCardLineComposer.ComposeResult fromGuardians =
        IdCardLineComposer.compose(fields.values(), withGuardians, Map.of("mobile", "9876543210"));
    assertEquals("Rina Kapoor", fromGuardians.lines().get(0).get("value"));
  }

  @Test
  void parentAbsorbRemapsKeysAndSkipsCollisions() {
    Map<String, IdCardLineComposer.Field> fields = new LinkedHashMap<>();
    IdCardLineComposer.absorb(fields, form(field("admissionNo", "Admission No", true, null)));
    IdCardLineComposer.absorb(
        fields,
        form(
            field("fullName", "Guardian Name", true, 0),
            field("mobile", "Guardian Mobile", true, 1),
            field("userId", "Login", true, 2)),
        IdCardLineComposer.PARENT_TO_ID_CARD_KEY);
    assertTrue(fields.containsKey("guardianFullName"));
    assertTrue(fields.containsKey("guardianMobile"));
    assertFalse(fields.containsKey("fullName"));
    assertFalse(fields.containsKey("userId"));
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put(
        "guardians",
        List.of(Map.of("fullName", "Rohit Sharma", "mobile", "99999", "isPrimary", true)));
    Map<String, Object> values = new LinkedHashMap<>(IdCardLineComposer.sampleStudentValues());
    IdCardLineComposer.putGuardianIdCardValues(values, answers);
    IdCardLineComposer.ComposeResult result =
        IdCardLineComposer.compose(fields.values(), answers, values);
    assertFalse(result.usedFallback());
    assertEquals(
        List.of("guardianFullName", "guardianMobile", "admissionNo"),
        result.lines().stream().map(l -> String.valueOf(l.get("key"))).toList());
  }

  private static Map<String, Object> form(Map<String, Object>... fields) {
    return Map.of("sections", List.of(Map.of("id", "main", "fields", List.of((Object[]) fields))));
  }

  private static Map<String, Object> field(
      String key, String label, boolean showOnIdCard, Integer order) {
    Map<String, Object> f = new LinkedHashMap<>();
    f.put("key", key);
    f.put("label", label);
    f.put("type", "TEXTBOX");
    f.put("showOnIdCard", showOnIdCard);
    if (order != null) {
      f.put("idCardOrder", order);
    }
    return f;
  }
}
