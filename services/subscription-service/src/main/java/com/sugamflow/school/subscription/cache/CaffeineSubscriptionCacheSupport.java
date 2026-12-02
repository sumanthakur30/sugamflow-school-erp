package com.sugamflow.school.subscription.cache;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.github.benmanes.caffeine.cache.Ticker;
import com.sugamflow.school.subscription.model.SubscriptionPlan;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Bounded in-process Caffeine cache for plans and entitlements when Redis is disabled. */
public class CaffeineSubscriptionCacheSupport implements SubscriptionCacheSupport {

  private static final Logger log = LoggerFactory.getLogger(CaffeineSubscriptionCacheSupport.class);
  private static final String PLANS_KEY = "all";

  private final Cache<String, List<SubscriptionPlan>> plansCache;
  private final Cache<String, SubscriptionPlan> planCache;
  private final Cache<String, Map<String, Object>> entitlementsCache;

  public CaffeineSubscriptionCacheSupport(long ttlSeconds, long maxSize) {
    this(ttlSeconds, maxSize, Ticker.systemTicker());
  }

  public CaffeineSubscriptionCacheSupport(long ttlSeconds, long maxSize, Ticker ticker) {
    Duration ttl = Duration.ofSeconds(Math.max(1, ttlSeconds));
    long boundedMax = Math.max(1, maxSize);
    this.plansCache = Caffeine.newBuilder().maximumSize(1).expireAfterWrite(ttl).ticker(ticker).build();
    this.planCache =
        Caffeine.newBuilder().maximumSize(boundedMax).expireAfterWrite(ttl).ticker(ticker).build();
    this.entitlementsCache =
        Caffeine.newBuilder().maximumSize(boundedMax).expireAfterWrite(ttl).ticker(ticker).build();
  }

  @Override
  public List<SubscriptionPlan> getPlans(Supplier<List<SubscriptionPlan>> loader) {
    List<SubscriptionPlan> cached = plansCache.getIfPresent(PLANS_KEY);
    if (cached != null) {
      return cached;
    }
    List<SubscriptionPlan> loaded = loader.get();
    if (loaded != null) {
      plansCache.put(PLANS_KEY, loaded);
    }
    return loaded;
  }

  @Override
  public SubscriptionPlan getPlan(String planId, Supplier<SubscriptionPlan> loader) {
    if (planId == null) {
      return loader.get();
    }
    SubscriptionPlan cached = planCache.getIfPresent(planId);
    if (cached != null) {
      return cached;
    }
    SubscriptionPlan loaded = loader.get();
    if (loaded != null) {
      planCache.put(planId, loaded);
    }
    return loaded;
  }

  @Override
  public Map<String, Object> getEntitlements(
      String organizationId, Supplier<Map<String, Object>> loader) {
    if (organizationId == null) {
      return loader.get();
    }
    Map<String, Object> cached = entitlementsCache.getIfPresent(organizationId);
    if (cached != null) {
      return cached;
    }
    Map<String, Object> loaded = loader.get();
    if (loaded != null) {
      entitlementsCache.put(organizationId, loaded);
    }
    return loaded;
  }

  @Override
  public void evictPlan(String planId) {
    if (planId != null) {
      planCache.invalidate(planId);
    }
    evictPlansList();
  }

  @Override
  public void evictPlansList() {
    plansCache.invalidate(PLANS_KEY);
  }

  @Override
  public void evictEntitlements(String organizationId) {
    if (organizationId != null) {
      entitlementsCache.invalidate(organizationId);
    }
  }

  @Override
  public void evictAllEntitlements() {
    entitlementsCache.invalidateAll();
  }

  @Override
  public void evictAll() {
    plansCache.invalidateAll();
    planCache.invalidateAll();
    entitlementsCache.invalidateAll();
    log.debug("Cleared all subscription Caffeine caches");
  }
}
