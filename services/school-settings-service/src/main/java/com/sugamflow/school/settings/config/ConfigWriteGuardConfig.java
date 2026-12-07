package com.sugamflow.school.settings.config;

import com.sugamflow.school.common.security.ConfigWriteGuard;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Institution configuration writes. Offline sync, portal bootstrap and internal provisioning stay
 * open to their existing callers; branches keep their own elevated-role check.
 */
@Configuration
public class ConfigWriteGuardConfig implements WebMvcConfigurer {

  public static final List<String> GUARDED_PATHS =
      List.of(
          "/api/config/modules/**",
          "/api/config/menus",
          "/api/config/menus/**",
          "/api/config/localization",
          "/api/config/localization/**",
          "/api/config/institution",
          "/api/config/institution/**",
          "/api/config/design-studio/**",
          "/api/config/ui/**",
          "/api/config/lists/**",
          "/api/config/form-layouts/**");

  public static final List<String> OPEN_PATHS =
      List.of(
          "/api/config/offline/**",
          "/api/config/provision",
          "/api/config/portals/**",
          // Each signed-in user may pin their own favorites / recent pages.
          "/api/config/ui/nav-prefs",
          // Phase 7 — personal list prefs + saved views (owner-scoped in service).
          "/api/config/lists/config/*/me",
          "/api/config/lists/views/**",
          // Phase 4 — personal form-layout prefs (owner-scoped in service).
          "/api/config/form-layouts/config/*/me");

  private final boolean enabled;

  public ConfigWriteGuardConfig(
      @Value("${school.security.config-write-guard.enabled:true}") boolean enabled) {
    this.enabled = enabled;
  }

  public static ConfigWriteGuard guard(boolean enabled) {
    return new ConfigWriteGuard(GUARDED_PATHS, OPEN_PATHS, enabled);
  }

  @Override
  public void addInterceptors(InterceptorRegistry registry) {
    registry.addInterceptor(guard(enabled));
  }
}
