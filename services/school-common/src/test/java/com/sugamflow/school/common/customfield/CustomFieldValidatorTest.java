package com.sugamflow.school.common.customfield;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sugamflow.school.common.tenant.TenantScope;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;

class CustomFieldValidatorTest {

  private static final TenantScope ADMIN =
      new TenantScope("demo", "main", "2025-26", "u1", "SCHOOL_ADMIN");
  private static final TenantScope CLERK =
      new TenantScope("demo", "main", "2025-26", "u2", "OFFICE_STAFF");

  private static CustomFieldSpec spec(String key, CustomFieldType type) {
    return spec(key, type, false, List.of());
  }

  private static CustomFieldSpec spec(
      String key, CustomFieldType type, boolean required, List<String> options) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("key", key);
    m.put("label", "Field " + key);
    m.put("type", type.name());
    m.put("required", required);
    m.put("options", options);
    return CustomFieldSpec.fromMap(m);
  }

  private static CustomFieldValidator.Result run(CustomFieldSpec spec, Object value) {
    Map<String, Object> values = new LinkedHashMap<>();
    values.put(spec.key(), value);
    return CustomFieldValidator.validate(List.of(spec), values, ADMIN);
  }

  @Test
  void catalogHasFourteenTypes() {
    assertEquals(14, CustomFieldType.values().length);
    assertEquals(14, CustomFieldType.names().size());
  }

  @Test
  void textAndLongTextEnforceLength() {
    assertEquals("hello", run(spec("note", CustomFieldType.TEXT), "  hello ").accepted().get("note"));
    assertFalse(run(spec("note", CustomFieldType.TEXT), "x".repeat(256)).ok());
    assertTrue(run(spec("note", CustomFieldType.LONG_TEXT), "x".repeat(2000)).ok());
    assertFalse(run(spec("note", CustomFieldType.LONG_TEXT), "x".repeat(2001)).ok());
  }

  @Test
  void numberRequiresWholeNumberAndHonoursRange() {
    CustomFieldSpec ranged =
        CustomFieldSpec.fromMap(
            Map.of("key", "siblings", "label", "Siblings", "type", "NUMBER", "minValue", 0, "maxValue", 5));
    assertEquals(3L, run(ranged, "3").accepted().get("siblings"));
    assertFalse(run(ranged, "2.5").ok());
    assertFalse(run(ranged, 6).ok());
    assertFalse(run(ranged, "abc").ok());
  }

  @Test
  void decimalAcceptsFractions() {
    assertEquals(2.5, run(spec("height", CustomFieldType.DECIMAL), "2.5").accepted().get("height"));
    assertFalse(run(spec("height", CustomFieldType.DECIMAL), "tall").ok());
  }

  @Test
  void dateMustBeIso() {
    assertEquals("2020-02-29", run(spec("d", CustomFieldType.DATE), "2020-02-29").accepted().get("d"));
    assertFalse(run(spec("d", CustomFieldType.DATE), "2021-02-29").ok());
    assertFalse(run(spec("d", CustomFieldType.DATE), "29/02/2020").ok());
  }

  @Test
  void phoneAndEmail() {
    assertTrue(run(spec("p", CustomFieldType.PHONE), "+91 98765 43210").ok());
    assertFalse(run(spec("p", CustomFieldType.PHONE), "12").ok());
    assertTrue(run(spec("e", CustomFieldType.EMAIL), "a@b.in").ok());
    assertFalse(run(spec("e", CustomFieldType.EMAIL), "not-an-email").ok());
  }

  @Test
  void dropdownAndMultiSelectUseOptions() {
    CustomFieldSpec dd = spec("house", CustomFieldType.DROPDOWN, false, List.of("Red", "Blue"));
    assertTrue(run(dd, "Red").ok());
    assertFalse(run(dd, "Green").ok());
    CustomFieldSpec ms = spec("clubs", CustomFieldType.MULTI_SELECT, false, List.of("Art", "Chess"));
    assertEquals(List.of("Art", "Chess"), run(ms, List.of("Art", "Chess", "Art")).accepted().get("clubs"));
    assertFalse(run(ms, List.of("Art", "Golf")).ok());
    assertFalse(run(ms, "Art").ok());
  }

  @Test
  void yesNoAcceptsBooleansAndWords() {
    assertEquals(true, run(spec("b", CustomFieldType.YES_NO), "Yes").accepted().get("b"));
    assertEquals(false, run(spec("b", CustomFieldType.YES_NO), false).accepted().get("b"));
    assertFalse(run(spec("b", CustomFieldType.YES_NO), "maybe").ok());
  }

  @Test
  void governmentIdsAreNormalizedToDigits() {
    assertEquals(
        "123456789012", run(spec("aadhaar", CustomFieldType.AADHAAR), "1234 5678 9012").accepted().get("aadhaar"));
    assertFalse(run(spec("aadhaar", CustomFieldType.AADHAAR), "12345").ok());
    assertTrue(run(spec("pen", CustomFieldType.PEN), "12345678901").ok());
    assertFalse(run(spec("pen", CustomFieldType.PEN), "1234567890").ok());
    assertTrue(run(spec("apaar", CustomFieldType.APAAR), "123-456-789-012").ok());
    assertFalse(run(spec("apaar", CustomFieldType.APAAR), "12345678901A").ok());
    assertTrue(run(spec("samagra", CustomFieldType.SAMAGRA_ID), "12345678").ok());
    assertTrue(run(spec("samagra", CustomFieldType.SAMAGRA_ID), "123456789").ok());
    assertFalse(run(spec("samagra", CustomFieldType.SAMAGRA_ID), "1234567").ok());
  }

  @Test
  void requiredFieldsAreEnforcedOnlyWhenVisible() {
    CustomFieldSpec need = spec("must", CustomFieldType.TEXT, true, List.of());
    assertFalse(CustomFieldValidator.validate(List.of(need), Map.of(), ADMIN).ok());

    CustomFieldSpec conditional =
        CustomFieldSpec.fromMap(
            Map.of(
                "key", "bus_stop",
                "label", "Bus stop",
                "type", "TEXT",
                "required", true,
                "visibleWhenKey", "uses_bus",
                "visibleWhenValues", List.of("true")));
    CustomFieldSpec trigger = spec("uses_bus", CustomFieldType.YES_NO);

    CustomFieldValidator.Result hidden =
        CustomFieldValidator.validate(List.of(trigger, conditional), Map.of("uses_bus", false), ADMIN);
    assertTrue(hidden.ok());
    assertTrue(hidden.ignored().contains("bus_stop"));

    CustomFieldValidator.Result shown =
        CustomFieldValidator.validate(List.of(trigger, conditional), Map.of("uses_bus", "yes"), CLERK);
    assertTrue(shown.errors().containsKey("bus_stop"));
  }

  @Test
  void editRolesBlockOtherRolesButNotAdmins() {
    CustomFieldSpec locked =
        CustomFieldSpec.fromMap(
            Map.of("key", "medical", "label", "Medical", "type", "TEXT", "editRoles", List.of("nurse")));
    Map<String, Object> values = Map.of("medical", "asthma");
    CustomFieldValidator.Result clerk = CustomFieldValidator.validate(List.of(locked), values, CLERK);
    assertTrue(clerk.accepted().isEmpty());
    assertEquals(List.of("medical"), clerk.ignored());
    assertEquals("asthma", CustomFieldValidator.validate(List.of(locked), values, ADMIN).accepted().get("medical"));
    TenantScope nurse = new TenantScope("demo", "main", "2025-26", "u3", "Nurse");
    assertEquals("asthma", CustomFieldValidator.validate(List.of(locked), values, nurse).accepted().get("medical"));
  }

  @Test
  void definitionChecksCatchBadKeysOptionsAndSelfReference() {
    assertFalse(CustomFieldValidator.validateDefinition(spec("Bad Key", CustomFieldType.TEXT), Set.of()).isEmpty());
    assertFalse(
        CustomFieldValidator.validateDefinition(spec("house", CustomFieldType.DROPDOWN), Set.of()).isEmpty());
    CustomFieldSpec selfRef =
        CustomFieldSpec.fromMap(
            Map.of("key", "loop", "label", "L", "type", "TEXT", "visibleWhenKey", "loop", "visibleWhenValues", List.of("x")));
    assertFalse(CustomFieldValidator.validateDefinition(selfRef, Set.of("loop")).isEmpty());
    CustomFieldSpec badPattern =
        CustomFieldSpec.fromMap(Map.of("key", "code", "label", "C", "type", "TEXT", "pattern", "(["));
    assertFalse(CustomFieldValidator.validateDefinition(badPattern, Set.of()).isEmpty());
    assertTrue(CustomFieldValidator.validateDefinition(spec("house", CustomFieldType.DROPDOWN, false, List.of("Red")), Set.of()).isEmpty());
  }

  @Test
  void governmentIdsDefaultToSensitiveAndMaskedForNonElevatedRoles() {
    CustomFieldSpec aadhaar = spec("aadhaar", CustomFieldType.AADHAAR);
    CustomFieldSpec pen = spec("pen", CustomFieldType.PEN);
    CustomFieldSpec note = spec("note", CustomFieldType.TEXT);
    assertTrue(aadhaar.sensitive());
    assertFalse(note.sensitive());

    Map<String, Object> values =
        Map.of("aadhaar", "123456789012", "pen", "12345678901", "note", "hello");
    Map<String, Object> asClerk = CustomFieldMasker.mask(List.of(aadhaar, pen, note), values, CLERK);
    assertEquals("********9012", asClerk.get("aadhaar"));
    assertEquals("********8901", asClerk.get("pen"));
    assertEquals("hello", asClerk.get("note"));

    Map<String, Object> asAdmin = CustomFieldMasker.mask(List.of(aadhaar, pen, note), values, ADMIN);
    assertEquals("123456789012", asAdmin.get("aadhaar"));
  }

  @Test
  void viewRolesUnmaskAndAnswerPrefixIsHandled() {
    CustomFieldSpec apaar =
        CustomFieldSpec.fromMap(
            Map.of("key", "apaar", "label", "APAAR", "type", "APAAR", "viewRoles", List.of("registrar")));
    Map<String, Object> answers = Map.of("cf_apaar", "123456789012", "fullName", "Asha");
    TenantScope registrar = new TenantScope("demo", "main", "2025-26", "u4", "Registrar");
    assertEquals("123456789012", CustomFieldMasker.maskAnswers(List.of(apaar), answers, registrar).get("cf_apaar"));
    Map<String, Object> masked = CustomFieldMasker.maskAnswers(List.of(apaar), answers, CLERK);
    assertEquals("********9012", masked.get("cf_apaar"));
    assertEquals("Asha", masked.get("fullName"));
    assertEquals("********9012", CustomFieldMasker.maskAnswers(List.of(apaar), answers, null).get("cf_apaar"));
  }

  @Test
  void nonGovernmentSensitiveFieldIsFullyMasked() {
    CustomFieldSpec secret =
        CustomFieldSpec.fromMap(Map.of("key", "diagnosis", "label", "Diagnosis", "type", "TEXT", "sensitive", true));
    assertEquals("********", CustomFieldMasker.mask(List.of(secret), Map.of("diagnosis", "asthma"), CLERK).get("diagnosis"));
  }
}
