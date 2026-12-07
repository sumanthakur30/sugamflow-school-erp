package com.sugamflow.school.settings.catalog;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sugamflow.school.common.tenant.TenantScope;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

class SettingsCategoryCatalogTest {

  private static TenantScope scope(String role, String... permissions) {
    return new TenantScope("demo-school", "main", null, "u1", role, Set.of(permissions));
  }

  private static Set<String> keysFor(TenantScope scope) {
    return SettingsCategoryCatalog.visibleTo(scope).stream()
        .map(SettingsCategory::key)
        .collect(Collectors.toSet());
  }

  @Test
  void hasTwentyFiveUniqueCategories() {
    List<SettingsCategory> all = SettingsCategoryCatalog.all();
    assertEquals(25, all.size());
    assertEquals(25, new HashSet<>(all.stream().map(SettingsCategory::key).toList()).size());
  }

  @Test
  void institutionIncludesNavigationModule() {
    SettingsCategory institution =
        SettingsCategoryCatalog.all().stream()
            .filter(c -> "institution".equals(c.key()))
            .findFirst()
            .orElseThrow();
    assertTrue(institution.modules().contains("navigation"));
  }

  @Test
  void ownersAndAdminsSeeEveryCategory() {
    for (String role : new String[] {"SHOP_OWNER", "Shop Owner", "ADMIN", "SUPER_ADMIN", "SCHOOL_ADMIN"}) {
      assertEquals(25, keysFor(scope(role)).size(), role);
    }
  }

  @Test
  void principalSeesOperationalCategoriesButNotOwnerOnlyOnes() {
    Set<String> keys = keysFor(scope("PRINCIPAL"));
    assertTrue(
        keys.containsAll(
            Set.of(
                "institution",
                "fee",
                "admission",
                "portals",
                "campus_security",
                "list_tables",
                "form_layouts")));
    for (String ownerOnly :
        new String[] {
          "subscription", "security_audit", "localization", "forms_fields", "workflows_rules", "printing_branding"
        }) {
      assertFalse(keys.contains(ownerOnly), ownerOnly);
    }
  }

  @Test
  void otherRolesOnlySeeWhatTheirRoleOrPermissionsAllow() {
    assertEquals(Set.of("academic", "attendance", "exam", "lms"), keysFor(scope("TEACHER")));
    assertEquals(Set.of("fee"), keysFor(scope("ACCOUNTANT")));
    assertEquals(Set.of("admission", "student"), keysFor(scope("RECEPTION")));
    assertEquals(Set.of(), keysFor(scope("PARENT")));
    assertEquals(Set.of(), keysFor(scope("STUDENT")));
    assertEquals(Set.of(), keysFor(null));
  }

  @Test
  void permissionGrantsOpenTheMatchingCategory() {
    assertEquals(Set.of("staff_payroll"), keysFor(scope("CLERK", "MANAGE_PAYROLL")));
    assertTrue(keysFor(scope("CLERK", "MANAGE_INSTITUTION_SETTINGS")).contains("fee"));
    assertFalse(keysFor(scope("CLERK", "MANAGE_INSTITUTION_SETTINGS")).contains("subscription"));
  }
}
