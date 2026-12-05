package com.sugamflow.school.settings.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sugamflow.school.settings.catalog.SettingFieldCatalog;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class AttendanceSettingsDefaultsTest {

  @Test
  void seedsAs1KeysAndPassesCatalogValidation() {
    Map<String, Object> settings = new LinkedHashMap<>();
    assertTrue(SettingsConfigService.applyAttendanceDefaults(settings));

    assertEquals(true, settings.get("enableAttendanceRules"));
    assertEquals("08:00", settings.get("punchInTime"));
    assertEquals("15:00", settings.get("punchOutTime"));
    assertEquals(5, settings.get("punchOutMinGapMinutes"));
    assertEquals("Late mark", settings.get("lateTitle"));
    assertEquals("08:00", settings.get("markLateAfter"));
    assertEquals("08:00", settings.get("lateCutoffTime"));
    assertEquals("Half Day", settings.get("halfDayTitle"));
    assertEquals("11:00", settings.get("markHalfDayAfter"));
    assertEquals("10:00", settings.get("autoAbsentStudentAfter"));
    assertEquals("", settings.get("autoAbsentStaffAfter"));
    assertEquals(List.of("SMS", "IN_APP"), settings.get("rosterNotificationChannels"));
    assertEquals(false, settings.get("notifyStudentEnabled"));
    assertEquals(true, settings.get("notifyParentEnabled"));
    assertEquals(false, settings.get("notifyStaffEnabled"));
    assertEquals(240, settings.get("halfDayThresholdMinutes"));
    assertEquals(30, settings.get("escalationMinutes"));

    assertEquals(List.of(), SettingFieldCatalog.validate("attendance", settings));
    assertFalse(SettingsConfigService.applyAttendanceDefaults(settings));
  }

  @Test
  void preservesExistingLateCutoffAndCopiesAlias() {
    Map<String, Object> settings = new LinkedHashMap<>();
    settings.put("lateCutoffTime", "09:15");
    assertTrue(SettingsConfigService.applyAttendanceDefaults(settings));
    assertEquals("09:15", settings.get("lateCutoffTime"));
    assertEquals("09:15", settings.get("markLateAfter"));
  }

  @Test
  void copiesMarkLateAfterIntoLegacyCutoffWhenMissing() {
    Map<String, Object> settings = new LinkedHashMap<>();
    settings.put("markLateAfter", "08:30");
    assertTrue(SettingsConfigService.syncMarkLateAfterAlias(settings));
    assertEquals("08:30", settings.get("lateCutoffTime"));
    assertEquals("08:30", settings.get("markLateAfter"));
  }

  @Test
  void doesNotOverwriteWhenBothLateAliasesPresent() {
    Map<String, Object> settings = new LinkedHashMap<>();
    settings.put("lateCutoffTime", "09:15");
    settings.put("markLateAfter", "08:00");
    assertFalse(SettingsConfigService.syncMarkLateAfterAlias(settings));
    assertEquals("09:15", settings.get("lateCutoffTime"));
    assertEquals("08:00", settings.get("markLateAfter"));
  }

  @Test
  void normalizeOnSaveForcesLateAliasesEqual() {
    Map<String, Object> settings = new LinkedHashMap<>();
    settings.put("markLateAfter", "08:00");
    settings.put("lateCutoffTime", "09:15");
    SettingsConfigService.normalizeAttendanceLateAliasOnSave(settings);
    assertEquals("08:00", settings.get("markLateAfter"));
    assertEquals("08:00", settings.get("lateCutoffTime"));
  }

  @Test
  void upgradesLegacySmsEmailChannelsOnly() {
    Map<String, Object> legacy = new LinkedHashMap<>();
    legacy.put("rosterNotificationChannels", List.of("SMS", "EMAIL"));
    assertTrue(SettingsConfigService.applyAttendanceDefaults(legacy));
    assertEquals(List.of("SMS", "EMAIL", "IN_APP"), legacy.get("rosterNotificationChannels"));

    Map<String, Object> custom = new LinkedHashMap<>();
    custom.put("rosterNotificationChannels", List.of("WHATSAPP"));
    SettingsConfigService.applyAttendanceDefaults(custom);
    assertEquals(List.of("WHATSAPP"), custom.get("rosterNotificationChannels"));
  }
}
