package com.sugamflow.school.workflow.config;

import com.sugamflow.school.common.security.ConfigWriteGuard;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Workflow blueprint create/update is institution configuration; reads stay open. */
@Configuration
public class ConfigWriteGuardConfig implements WebMvcConfigurer {

  public static final List<String> GUARDED_PATHS = List.of("/api/workflows", "/api/workflows/**");

  /** Runtime start/decide/sync are operational approvals — not blueprint configuration writes. */
  public static final List<String> EXCLUDED_PATHS =
      List.of("/api/workflows/runtime", "/api/workflows/runtime/**");

  private final boolean enabled;

  public ConfigWriteGuardConfig(
      @Value("${school.security.config-write-guard.enabled:true}") boolean enabled) {
    this.enabled = enabled;
  }

  public static ConfigWriteGuard guard(boolean enabled) {
    return new ConfigWriteGuard(GUARDED_PATHS, EXCLUDED_PATHS, enabled);
  }

  @Override
  public void addInterceptors(InterceptorRegistry registry) {
    registry.addInterceptor(guard(enabled));
  }
}
