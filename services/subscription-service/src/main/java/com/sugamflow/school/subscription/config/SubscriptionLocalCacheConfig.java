package com.sugamflow.school.subscription.config;

import com.sugamflow.school.subscription.cache.CaffeineSubscriptionCacheSupport;
import com.sugamflow.school.subscription.cache.NoOpSubscriptionCacheSupport;
import com.sugamflow.school.subscription.cache.SubscriptionCacheSupport;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(SubscriptionCacheProperties.class)
@ConditionalOnProperty(
    prefix = "subscription.cache",
    name = "enabled",
    havingValue = "false",
    matchIfMissing = true)
public class SubscriptionLocalCacheConfig {

  @Bean
  public SubscriptionCacheSupport subscriptionLocalCacheSupport(
      SubscriptionCacheProperties properties) {
    if (properties.isLocalEnabled()
        && properties.getTtlSeconds() > 0
        && properties.getLocalMaxSize() > 0) {
      return new CaffeineSubscriptionCacheSupport(
          properties.getTtlSeconds(), properties.getLocalMaxSize());
    }
    return new NoOpSubscriptionCacheSupport();
  }
}
