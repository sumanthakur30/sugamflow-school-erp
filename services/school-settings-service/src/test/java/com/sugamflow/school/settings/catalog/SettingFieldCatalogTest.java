package com.sugamflow.school.settings.catalog;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sugamflow.school.settings.service.SettingsConfigService;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;

class SettingFieldCatalogTest {

  @Test
  void everyModuleKeyHasCatalogEntry() {
    for (String moduleKey : SettingsConfigService.MODULE_KEYS) {
      assertTrue(SettingFieldCatalog.all().containsKey(moduleKey), "missing catalog for " + moduleKey);
    }
  }

  @Test
  void expandedModulesExposeExpectedKeys() {
    assertFieldKey("attendance", "enableAttendanceRules");
    assertFieldKey("attendance", "punchInTime");
    assertFieldKey("attendance", "punchOutTime");
    assertFieldKey("attendance", "punchOutMinGapMinutes");
    assertFieldKey("attendance", "lateTitle");
    assertFieldKey("attendance", "markLateAfter");
    assertFieldKey("attendance", "lateCutoffTime");
    assertFieldKey("attendance", "halfDayTitle");
    assertFieldKey("attendance", "markHalfDayAfter");
    assertFieldKey("attendance", "autoAbsentStudentAfter");
    assertFieldKey("attendance", "autoAbsentStaffAfter");
    assertFieldKey("attendance", "rosterNotificationChannels");
    assertFieldKey("attendance", "notifyStudentEnabled");
    assertFieldKey("attendance", "notifyParentEnabled");
    assertFieldKey("attendance", "notifyStaffEnabled");
    assertFieldKey("attendance", "absentAutoAlert");
    assertFieldKey("exam", "defaultMaxMarks");
    assertFieldKey("exam", "copyMarksheetFromPreviousSession");
    assertFieldKey("admission", "generateEnquiryNo");
    assertFieldKey("admission", "generateRegistrationNo");
    assertFieldKey("printing", "marksheetShowWatermark");
    assertFieldKey("printing", "admissionFormShowLogo");
    assertFieldKey("printing", "admissionFormShowName");
    assertFieldKey("printing", "admissionFormShowAddress");
    assertFieldKey("printing", "admissionFormShowWatermark");
    assertFieldKey("masters", "feeFrequencies");
    assertFieldKey("security", "gatePassOtpRequired");
    assertFieldKey("offline", "enabled");
    assertFieldKey("ai", "aiAttendance");
    assertFieldKey("parent_portal", "enabled");
    assertFieldKey("navigation", "showRecentlyVisited");
    assertEquals(0, SettingFieldCatalog.fieldsFor("dashboard").size());
  }

  @Test
  void navigationShowRecentlyVisitedDefaultsOn() {
    assertEquals(
        List.of(),
        SettingFieldCatalog.validate("navigation", Map.of("showRecentlyVisited", true)));
    assertEquals(
        List.of(),
        SettingFieldCatalog.validate("navigation", Map.of("showRecentlyVisited", false)));
    assertEquals(
        1, SettingFieldCatalog.validate("navigation", Map.of("showRecentlyVisited", "yes")).size());
    assertTrue(SettingFieldCatalog.isAtDefaults("navigation", Map.of("showRecentlyVisited", true)));
    assertFalse(
        SettingFieldCatalog.isAtDefaults("navigation", Map.of("showRecentlyVisited", false)));
  }

  @Test
  void attendanceAs1TimesAndChannelsValidate() {
    assertEquals(List.of(), SettingFieldCatalog.validate("attendance", Map.of("punchInTime", "08:00")));
    assertEquals(List.of(), SettingFieldCatalog.validate("attendance", Map.of("markLateAfter", "08:00")));
    assertEquals(List.of(), SettingFieldCatalog.validate("attendance", Map.of("autoAbsentStaffAfter", "")));
    assertEquals(List.of(), SettingFieldCatalog.validate("attendance", Map.of("autoAbsentStaffAfter", "10:00")));
    assertEquals(
        List.of(),
        SettingFieldCatalog.validate(
            "attendance", Map.of("rosterNotificationChannels", List.of("SMS", "IN_APP"))));
    assertEquals(1, SettingFieldCatalog.validate("attendance", Map.of("punchInTime", "8:00")).size());
    assertEquals(1, SettingFieldCatalog.validate("attendance", Map.of("markHalfDayAfter", "25:00")).size());
    assertEquals(1, SettingFieldCatalog.validate("attendance", Map.of("punchOutMinGapMinutes", -1)).size());
  }

  private static void assertFieldKey(String moduleKey, String key) {
    boolean found =
        SettingFieldCatalog.fieldsFor(moduleKey).stream().anyMatch(f -> key.equals(f.key()));
    assertTrue(found, moduleKey + " should define " + key);
  }

  @Test
  void everyDefaultPassesItsOwnValidationAndKeysAreUniquePerModule() {
    for (Map.Entry<String, List<SettingField>> e : SettingFieldCatalog.all().entrySet()) {
      assertTrue(SettingsConfigService.MODULE_KEYS.contains(e.getKey()), "unknown module " + e.getKey());
      Map<String, Object> defaults = new LinkedHashMap<>();
      Set<String> seen = new HashSet<>();
      for (SettingField f : e.getValue()) {
        assertTrue(seen.add(f.key()), "duplicate key " + e.getKey() + "." + f.key());
        assertEquals(e.getKey(), f.moduleKey());
        assertNotNull(f.defaultValue(), e.getKey() + "." + f.key());
        defaults.put(f.key(), f.defaultValue());
      }
      assertEquals(List.of(), SettingFieldCatalog.validate(e.getKey(), defaults), e.getKey());
      assertTrue(SettingFieldCatalog.isAtDefaults(e.getKey(), defaults));
    }
  }

  @Test
  void rejectsWrongTypesAndOutOfRangeValues() {
    assertEquals(1, SettingFieldCatalog.validate("admission", Map.of("generateAdmissionNo", "yes")).size());
    assertEquals(1, SettingFieldCatalog.validate("admission", Map.of("admissionNoWidth", 0)).size());
    assertEquals(1, SettingFieldCatalog.validate("admission", Map.of("admissionNoWidth", 9)).size());
    assertEquals(1, SettingFieldCatalog.validate("admission", Map.of("admissionNoSeparator", "a b")).size());
    assertEquals(1, SettingFieldCatalog.validate("admission", Map.of("admissionNoPrefix", "AB CD")).size());
    assertEquals(1, SettingFieldCatalog.validate("admission", Map.of("admissionNoSeparator", "")).size());
    assertEquals(1, SettingFieldCatalog.validate("admission", Map.of("admissionNoYearDigits", 3)).size());
    assertEquals(1, SettingFieldCatalog.validate("admission", Map.of("admissionNoYearDigits", 2.5)).size());
    assertEquals(1, SettingFieldCatalog.validate("attendance", Map.of("minConfidence", 1.5)).size());
    assertEquals(1, SettingFieldCatalog.validate("fee", Map.of("defaultCurrency", "inr")).size());
    assertEquals(1, SettingFieldCatalog.validate("fee", Map.of("defaultGstRate", 40)).size());
    assertEquals(1, SettingFieldCatalog.validate("attendance", Map.of("rosterAlertStatuses", List.of(1))).size());
    assertEquals(1, SettingFieldCatalog.validate("lms", Map.of("externalBaseUrl", "not a url")).size());
  }

  @Test
  void acceptsValidValuesAndIgnoresKeysItDoesNotKnow() {
    Map<String, Object> ok = new LinkedHashMap<>();
    ok.put("admissionNoPrefix", "DPS");
    ok.put("admissionNoSeparator", "/");
    ok.put("admissionNoYearDigits", 2);
    ok.put("admissionNoWidth", 6);
    ok.put("formKey", "anything_the_developer_set");
    ok.put("someFutureKey", Map.of("nested", true));
    assertEquals(List.of(), SettingFieldCatalog.validate("admission", ok));
    assertEquals(List.of(), SettingFieldCatalog.validate("not_a_module", Map.of("x", 1)));
    assertEquals(List.of(), SettingFieldCatalog.validate("fee", null));
    assertEquals(List.of(), SettingFieldCatalog.validate("lms", Map.of("externalBaseUrl", "")));
    assertEquals(List.of(), SettingFieldCatalog.validate("lms", Map.of("externalBaseUrl", "https://x.example/y")));
  }

  @Test
  void defaultsDetectionComparesNumbersAndListsByValue() {
    assertTrue(SettingFieldCatalog.isAtDefaults("attendance", Map.of("minConfidence", 0.8)));
    assertTrue(SettingFieldCatalog.isAtDefaults("fee", Map.of("defaultGstRate", 0.0, "gstEnabled", true)));
    assertTrue(
        SettingFieldCatalog.isAtDefaults(
            "attendance", Map.of("rosterAlertStatuses", List.of("LATE", "ABSENT"))));
    assertFalse(SettingFieldCatalog.isAtDefaults("fee", Map.of("lateFeeEnabled", false)));
    assertFalse(SettingFieldCatalog.isAtDefaults("admission", Map.of("admissionNoPrefix", "DPS")));
    assertTrue(SettingFieldCatalog.isAtDefaults("admission", Map.of()));
  }
}
