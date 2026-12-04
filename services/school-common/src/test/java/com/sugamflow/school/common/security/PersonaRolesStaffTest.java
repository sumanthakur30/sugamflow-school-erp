package com.sugamflow.school.common.security;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sugamflow.school.common.tenant.TenantScope;
import org.junit.jupiter.api.Test;

class PersonaRolesStaffTest {

  private static TenantScope scope(String role) {
    return new TenantScope("demo-school", "main", "2025-26", "u1", role);
  }

  @Test
  void staffRolesAreNonBlankAndNotPortal() {
    for (String role : new String[] {"SHOP_OWNER", "TEACHER", "RECEPTION", "accountant", "STAFF"}) {
      assertTrue(PersonaRoles.isStaff(role), role);
      assertDoesNotThrow(() -> PersonaRoles.requireStaff(scope(role)));
    }
  }

  @Test
  void portalBlankAndMissingRolesAreNotStaff() {
    for (String role : new String[] {"PARENT", "guardian", "STUDENT", "", "  ", null}) {
      assertFalse(PersonaRoles.isStaff(role), String.valueOf(role));
      assertThrows(SecurityException.class, () -> PersonaRoles.requireStaff(scope(role)));
    }
    assertThrows(SecurityException.class, () -> PersonaRoles.requireStaff(null));
  }
}
