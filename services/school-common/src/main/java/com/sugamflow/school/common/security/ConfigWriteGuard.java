package com.sugamflow.school.common.security;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * Rejects POST/PUT/PATCH/DELETE on configuration paths unless the caller has a config-admin role
 * or {@link SchoolPermissions#MANAGE_INSTITUTION_SETTINGS}. Reads are never blocked. Each service
 * registers its own include/exclude path list; {@code enabled=false} is the operational kill switch.
 */
public class ConfigWriteGuard implements HandlerInterceptor {

  private static final Logger log = LoggerFactory.getLogger(ConfigWriteGuard.class);
  private static final Set<String> WRITE_METHODS = Set.of("POST", "PUT", "PATCH", "DELETE");

  private final AntPathMatcher matcher = new AntPathMatcher();
  private final List<String> includes;
  private final List<String> excludes;
  private final boolean enabled;

  public ConfigWriteGuard(List<String> includes, List<String> excludes, boolean enabled) {
    this.includes = List.copyOf(includes);
    this.excludes = excludes == null ? List.of() : List.copyOf(excludes);
    this.enabled = enabled;
  }

  public boolean guards(String method, String path) {
    if (!enabled || method == null || path == null) {
      return false;
    }
    if (!WRITE_METHODS.contains(method.toUpperCase(Locale.ROOT))) {
      return false;
    }
    if (excludes.stream().anyMatch(p -> matcher.match(p, path))) {
      return false;
    }
    return includes.stream().anyMatch(p -> matcher.match(p, path));
  }

  @Override
  public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
      throws IOException {
    String path = request.getRequestURI().substring(request.getContextPath().length());
    if (!guards(request.getMethod(), path)) {
      return true;
    }
    TenantScope scope = TenantContext.get().orElse(null);
    if (SchoolPermissions.canManageInstitutionSettings(scope)) {
      return true;
    }
    log.warn(
        "event=config_write_denied method={} path={} tenantId={} userId={} role={}",
        request.getMethod(),
        path,
        scope == null ? null : scope.organizationId(),
        scope == null ? null : scope.userId(),
        scope == null ? null : scope.roleCode());
    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
    response
        .getWriter()
        .write(
            "{\"success\":false,\"data\":{\"code\":\"FORBIDDEN\"},\"message\":\"Configuration"
                + " changes require an admin role or "
                + SchoolPermissions.MANAGE_INSTITUTION_SETTINGS
                + "\"}");
    return false;
  }
}
