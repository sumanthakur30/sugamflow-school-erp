package com.sugamflow.school.ruleengine.config;

import com.sugamflow.school.common.security.ConfigWriteGuard;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Rule create/update is institution configuration. {@code POST /api/rules/evaluate} is a read used
 * by admission/fee/transport/... on behalf of any staff role and must stay open.
 */
@Configuration
public class ConfigWriteGuardConfig implements WebMvcConfigurer {

  public static final List<String> GUARDED_PATHS = List.of("/api/rules", "/api/rules/**");
  public static final List<String> OPEN_PATHS = List.of("/api/rules/evaluate");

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
