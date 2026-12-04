package com.sugamflow.school.common.tenant;

import java.util.Locale;
import java.util.Set;

/**
 * @param permissions upper-case codes from the gateway {@code X-Auth-Permissions} header (JWT
 *     {@code permissions} claim); empty for legacy tokens that carry no School permissions yet.
 */
public record TenantScope(
    String organizationId,
    String branchId,
    String academicSessionId,
    String userId,
    String roleCode,
    Set<String> permissions
) {

  public TenantScope {
    permissions = permissions == null ? Set.of() : Set.copyOf(permissions);
  }

  public TenantScope(
      String organizationId,
      String branchId,
      String academicSessionId,
      String userId,
      String roleCode) {
    this(organizationId, branchId, academicSessionId, userId, roleCode, Set.of());
  }

  public boolean hasPermission(String code) {
    return code != null && permissions.contains(code.trim().toUpperCase(Locale.ROOT));
  }
}
