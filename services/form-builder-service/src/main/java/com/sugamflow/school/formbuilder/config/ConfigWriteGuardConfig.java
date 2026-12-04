package com.sugamflow.school.formbuilder.config;

import com.sugamflow.school.common.security.ConfigWriteGuard;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Form definition create/update is institution configuration; form reads stay open. */
@Configuration
public class ConfigWriteGuardConfig implements WebMvcConfigurer {

  public static final List<String> GUARDED_PATHS = List.of("/api/forms", "/api/forms/**");

  private final boolean enabled;

  public ConfigWriteGuardConfig(
      @Value("${school.security.config-write-guard.enabled:true}") boolean enabled) {
    this.enabled = enabled;
  }

  /** Dry-run validation stores nothing, so any signed-in role may call it. */
  public static final List<String> OPEN_WRITE_PATHS = List.of("/api/forms/custom-fields/validate");

  public static ConfigWriteGuard guard(boolean enabled) {
    return new ConfigWriteGuard(GUARDED_PATHS, OPEN_WRITE_PATHS, enabled);
  }

  @Override
  public void addInterceptors(InterceptorRegistry registry) {
    registry.addInterceptor(guard(enabled));
  }
}
