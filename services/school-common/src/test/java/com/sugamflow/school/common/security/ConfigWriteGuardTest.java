package com.sugamflow.school.common.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class ConfigWriteGuardTest {

  private final ConfigWriteGuard guard =
      new ConfigWriteGuard(List.of("/api/rules", "/api/rules/**"), List.of("/api/rules/evaluate"), true);

  @AfterEach
  void clear() {
    TenantContext.clear();
  }

  private static void as(String role, Set<String> perms) {
    TenantContext.set(new TenantScope("demo-school", "main", "2025-26", "u1", role, perms));
  }

  private boolean call(String method, String path, MockHttpServletResponse response)
      throws Exception {
    MockHttpServletRequest request = new MockHttpServletRequest(method, path);
    return guard.preHandle(request, response, new Object());
  }

  @Test
  void deniesNonAdminWriteWith403Json() throws Exception {
    as("TEACHER", Set.of());
    MockHttpServletResponse response = new MockHttpServletResponse();
    assertFalse(call("PUT", "/api/rules/fee-concession", response));
    assertEquals(403, response.getStatus());
    assertTrue(response.getContentAsString().contains("MANAGE_INSTITUTION_SETTINGS"));
  }

  @Test
  void deniesWriteWhenNoTenantContextBound() throws Exception {
    MockHttpServletResponse response = new MockHttpServletResponse();
    assertFalse(call("POST", "/api/rules", response));
    assertEquals(403, response.getStatus());
  }

  @Test
  void allowsAdminRoleAndExplicitPermission() throws Exception {
    as("SHOP_OWNER", Set.of());
    assertTrue(call("POST", "/api/rules", new MockHttpServletResponse()));
    as("ACCOUNTANT", Set.of(SchoolPermissions.MANAGE_INSTITUTION_SETTINGS));
    assertTrue(call("DELETE", "/api/rules/r1", new MockHttpServletResponse()));
  }

  @Test
  void readsAndExcludedPathsStayOpen() throws Exception {
    as("TEACHER", Set.of());
    assertTrue(call("GET", "/api/rules", new MockHttpServletResponse()));
    assertTrue(call("POST", "/api/rules/evaluate", new MockHttpServletResponse()));
    assertTrue(call("POST", "/api/other", new MockHttpServletResponse()));
  }

  @Test
  void killSwitchDisablesGuard() throws Exception {
    as("TEACHER", Set.of());
    ConfigWriteGuard off = new ConfigWriteGuard(List.of("/api/rules/**"), List.of(), false);
    assertTrue(off.preHandle(new MockHttpServletRequest("PUT", "/api/rules/x"), new MockHttpServletResponse(), new Object()));
  }
}
