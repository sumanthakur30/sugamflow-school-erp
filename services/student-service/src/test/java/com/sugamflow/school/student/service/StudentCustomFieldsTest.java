package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sugamflow.school.common.customfield.CustomFieldSpec;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.web.StudentException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class StudentCustomFieldsTest {

  private static final TenantScope ADMIN = new TenantScope("demo", "main", "2025-26", "u1", "SCHOOL_ADMIN");
  private static final TenantScope CLERK = new TenantScope("demo", "main", "2025-26", "u2", "OFFICE_STAFF");

  private static final CustomFieldSpec AADHAAR =
      CustomFieldSpec.fromMap(Map.of("key", "aadhaar", "label", "Aadhaar", "type", "AADHAAR", "required", true));
  private static final CustomFieldSpec HOUSE =
      CustomFieldSpec.fromMap(
          Map.of("key", "house", "label", "House", "type", "DROPDOWN", "options", List.of("Red", "Blue")));
  private static final List<CustomFieldSpec> DEFS = List.of(AADHAAR, HOUSE);

  @Test
  void createValidatesAndEnforcesRequiredWhenSubmitted() {
    Map<String, Object> stored =
        StudentCustomFields.prepareWrite(DEFS, Map.of(), Map.of("aadhaar", "1234 5678 9012", "house", "Red"), true, CLERK);
    assertEquals("123456789012", stored.get("cf_aadhaar"));
    assertEquals("Red", stored.get("cf_house"));

    StudentException missing =
        assertThrows(
            StudentException.class,
            () -> StudentCustomFields.prepareWrite(DEFS, Map.of(), Map.of("house", "Red"), true, CLERK));
    assertTrue(missing.getMessage().contains("Aadhaar is required"));
    assertThrows(
        StudentException.class,
        () -> StudentCustomFields.prepareWrite(DEFS, Map.of(), Map.of("aadhaar", "123", "house", "Red"), true, CLERK));
  }

  @Test
  void partialUpdateDoesNotRequireOtherFieldsAndKeepsStoredValues() {
    Map<String, Object> existing = Map.of("cf_aadhaar", "123456789012", "fullName", "Asha");
    Map<String, Object> stored =
        StudentCustomFields.prepareWrite(DEFS, existing, Map.of("house", "Blue"), false, CLERK);
    assertEquals("123456789012", stored.get("cf_aadhaar"));
    assertEquals("Blue", stored.get("cf_house"));
    assertFalse(stored.containsKey("fullName"));
  }

  @Test
  void clearingAnOptionalFieldRemovesItButClearingARequiredOneFails() {
    Map<String, Object> existing = Map.of("cf_aadhaar", "123456789012", "cf_house", "Red");
    Map<String, Object> cleared = new LinkedHashMap<>();
    cleared.put("house", "");
    assertFalse(StudentCustomFields.prepareWrite(DEFS, existing, cleared, false, ADMIN).containsKey("cf_house"));

    Map<String, Object> clearRequired = new LinkedHashMap<>();
    clearRequired.put("aadhaar", "");
    assertThrows(
        StudentException.class,
        () -> StudentCustomFields.prepareWrite(DEFS, existing, clearRequired, false, ADMIN));
  }

  @Test
  void roleWithoutViewAccessCannotOverwriteStoredSensitiveValueButCanFillAnEmptyOne() {
    Map<String, Object> existing = Map.of("cf_aadhaar", "123456789012");
    Map<String, Object> stored =
        StudentCustomFields.prepareWrite(DEFS, existing, Map.of("aadhaar", "999999999999"), false, CLERK);
    assertEquals("123456789012", stored.get("cf_aadhaar"));

    Map<String, Object> byAdmin =
        StudentCustomFields.prepareWrite(DEFS, existing, Map.of("aadhaar", "999999999999"), false, ADMIN);
    assertEquals("999999999999", byAdmin.get("cf_aadhaar"));

    Map<String, Object> fresh =
        StudentCustomFields.prepareWrite(DEFS, Map.of(), Map.of("aadhaar", "111122223333"), false, CLERK);
    assertEquals("111122223333", fresh.get("cf_aadhaar"));
  }

  @Test
  void maskedValuesRoundTrippedByTheUiNeverOverwriteTheStoredValue() {
    Map<String, Object> existing = Map.of("cf_aadhaar", "123456789012");
    Map<String, Object> stored =
        StudentCustomFields.prepareWrite(DEFS, existing, Map.of("aadhaar", "********9012"), false, ADMIN);
    assertEquals("123456789012", stored.get("cf_aadhaar"));
  }

  @Test
  void unavailableDefinitionsBlockWritesButNotReads() {
    assertThrows(
        StudentException.class,
        () -> StudentCustomFields.prepareWrite(null, Map.of(), Map.of("aadhaar", "123456789012"), true, ADMIN));
    assertEquals(
        Map.of("cf_aadhaar", "123456789012"),
        StudentCustomFields.prepareWrite(null, Map.of("cf_aadhaar", "123456789012"), Map.of(), false, ADMIN));
  }

  @Test
  void maskingAppliesToNonElevatedRolesOnly() {
    Map<String, Object> answers = Map.of("cf_aadhaar", "123456789012", "cf_house", "Red", "fullName", "Asha");
    Map<String, Object> asClerk = StudentCustomFields.maskAnswers(DEFS, answers, CLERK);
    assertEquals("********9012", asClerk.get("cf_aadhaar"));
    assertEquals("Red", asClerk.get("cf_house"));
    assertEquals("Asha", asClerk.get("fullName"));
    assertEquals("123456789012", StudentCustomFields.maskAnswers(DEFS, answers, ADMIN).get("cf_aadhaar"));
  }

  @Test
  void masksEverythingWhenDefinitionsAreUnavailableExceptForAdmins() {
    Map<String, Object> answers = Map.of("cf_aadhaar", "123456789012", "fullName", "Asha");
    assertEquals("********", StudentCustomFields.maskAnswers(null, answers, CLERK).get("cf_aadhaar"));
    assertEquals("Asha", StudentCustomFields.maskAnswers(null, answers, CLERK).get("fullName"));
    assertEquals("123456789012", StudentCustomFields.maskAnswers(null, answers, ADMIN).get("cf_aadhaar"));
  }

  @Test
  void studentsWithoutCustomValuesAreReturnedUntouched() {
    Map<String, Object> plain = Map.of("fullName", "Asha", "aadhaar", "123456789012");
    assertSame(plain, StudentCustomFields.maskAnswers(null, plain, CLERK));
    assertFalse(StudentCustomFields.hasCustomValues(plain));
  }
}
