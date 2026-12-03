package com.sugamflow.school.subscription.cache;

import com.sugamflow.school.subscription.model.SubscriptionPlan;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

/** Fallback when both Redis and local Caffeine caching are disabled — always loads from supplier. */
public class NoOpSubscriptionCacheSupport implements SubscriptionCacheSupport {

  @Override
  public List<SubscriptionPlan> getPlans(Supplier<List<SubscriptionPlan>> loader) {
    return loader.get();
  }

  @Override
  public SubscriptionPlan getPlan(String planId, Supplier<SubscriptionPlan> loader) {
    return loader.get();
  }

  @Override
  public Map<String, Object> getEntitlements(
      String organizationId, Supplier<Map<String, Object>> loader) {
    return loader.get();
  }

  @Override
  public void evictPlan(String planId) {
    // no-op
  }

  @Override
  public void evictPlansList() {
    // no-op
  }

  @Override
  public void evictEntitlements(String organizationId) {
    // no-op
  }

  @Override
  public void evictAllEntitlements() {
    // no-op
  }

  @Override
  public void evictAll() {
    // no-op
  }
}