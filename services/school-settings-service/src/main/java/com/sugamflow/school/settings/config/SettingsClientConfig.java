package com.sugamflow.school.settings.config;

import java.util.List;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.client.RestClientCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Scope;
import org.springframework.web.client.RestClient;

@Configuration
@EnableConfigurationProperties(SettingsProperties.class)
public class SettingsClientConfig {

  /**
   * Prototype builder so parallel dashboard hops do not share a mutable builder. Applies every
   * {@link RestClientCustomizer} (school-common connect/read timeouts) explicitly because this bean
   * replaces Boot's auto-configured builder.
   */
  @Bean
  @Scope("prototype")
  RestClient.Builder restClientBuilder(List<RestClientCustomizer> customizers) {
    RestClient.Builder builder = RestClient.builder();
    for (RestClientCustomizer customizer : customizers) {
      customizer.customize(builder);
    }
    return builder;
  }
}
