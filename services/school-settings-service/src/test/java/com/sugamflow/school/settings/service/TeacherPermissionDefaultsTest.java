package com.sugamflow.school.settings.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class TeacherPermissionDefaultsTest {

  @Test
  void usesBaselineWhenUnset() {
    List<String> perms = TeacherPermissionDefaults.fromSettings(Map.of());
    assertTrue(perms.contains("MANAGE_CUSTOMERS"));
    assertTrue(perms.contains("MANAGE_ORDERS"));
  }

  @Test
  void respectsExplicitListAndDisableFlag() {
    assertEquals(
        List.of("MANAGE_FINANCE"),
        TeacherPermissionDefaults.fromSettings(
            Map.of(
                "applyTeacherDefaultsOnInvite",
                true,
                "defaultTeacherPermissions",
                List.of("MANAGE_FINANCE"),
                "teacherCanMarkAttendance",
                false,
                "teacherCanEnterMarks",
                false)));
    assertEquals(
        List.of(),
        TeacherPermissionDefaults.fromSettings(Map.of("applyTeacherDefaultsOnInvite", false)));
  }
}
