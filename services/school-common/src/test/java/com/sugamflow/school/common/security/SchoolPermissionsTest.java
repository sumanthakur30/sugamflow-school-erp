package com.sugamflow.school.common.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sugamflow.school.common.tenant.TenantScope;
import java.util.Set;
import org.junit.jupiter.api.Test;

class SchoolPermissionsTest {

  private static TenantScope scope(String role, Set<String> perms) {
    return new TenantScope("demo-school", "main", "2025-26", "u1", role, perms);
  }

  @Test
  void parsesCommaAndWhitespaceSeparatedHeaderToUpperCase() {
    assertEquals(
        Set.of("MANAGE_INSTITUTION_SETTINGS", "COLLECT_FEE", "MARK_ATTENDANCE"),
        SchoolPermissions.parse(" manage_institution_settings, COLLECT_FEE ,,mark_attendance "));
    assertEquals(Set.of("A", "B"), SchoolPermissions.parse("a b"));
  }

  @Test
  void blankOrMissingHeaderIsEmpty() {
    assertTrue(SchoolPermissions.parse(null).isEmpty());
    assertTrue(SchoolPermissions.parse("   ").isEmpty());
    assertTrue(SchoolPermissions.parse(",").isEmpty());
  }

  @Test
  void legacyFiveArgScopeHasNoPermissions() {
    TenantScope legacy = new TenantScope("demo-school", "main", "2025-26", "u1", "TEACHER");
    assertTrue(legacy.permissions().isEmpty());
    assertFalse(legacy.hasPermission("MARK_ATTENDANCE"));
  }

  @Test
  void scopePermissionLookupIsCaseInsensitiveAndImmutable() {
    TenantScope s = scope("TEACHER", Set.of("MARK_ATTENDANCE"));
    assertTrue(s.hasPermission("mark_attendance"));
    assertFalse(s.hasPermission(null));
    assertThrows(UnsupportedOperationException.class, () -> s.permissions().add("X"));
  }

  @Test
  void everyExistingAdminRoleKeepsConfigAccess() {
    for (String role :
        new String[] {
          "SHOP_OWNER", "SUPER_ADMIN", "ADMIN", "PRINCIPAL", "OWNER", "SCHOOL_OWNER", "SCHOOL_ADMIN",
          "shop owner", "Shop-Owner"
        }) {
      assertTrue(
          SchoolPermissions.canManageInstitutionSettings(scope(role, Set.of())), "role " + role);
    }
  }

  @Test
  void nonAdminRolesNeedTheExplicitPermission() {
    for (String role : new String[] {"TEACHER", "ACCOUNTANT", "RECEPTION", "PARENT", "STUDENT", "", null}) {
      assertFalse(SchoolPermissions.canManageInstitutionSettings(scope(role, Set.of())), "role " + role);
    }
    assertTrue(
        SchoolPermissions.canManageInstitutionSettings(
            scope("ACCOUNTANT", Set.of(SchoolPermissions.MANAGE_INSTITUTION_SETTINGS))));
    assertFalse(
        SchoolPermissions.canManageInstitutionSettings(scope("ACCOUNTANT", Set.of("COLLECT_FEE"))));
    assertFalse(SchoolPermissions.canManageInstitutionSettings(null));
  }

  @Test
  void requireThrowsSecurityExceptionForNonAdmin() {
    assertThrows(
        SecurityException.class,
        () -> SchoolPermissions.requireInstitutionSettingsWrite(scope("TEACHER", Set.of())));
    SchoolPermissions.requireInstitutionSettingsWrite(scope("PRINCIPAL", Set.of()));
  }
}
