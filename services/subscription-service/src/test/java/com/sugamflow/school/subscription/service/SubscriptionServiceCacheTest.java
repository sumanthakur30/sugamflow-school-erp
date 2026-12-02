package com.sugamflow.school.subscription.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.sugamflow.school.subscription.cache.CaffeineSubscriptionCacheSupport;
import com.sugamflow.school.subscription.cache.NoOpSubscriptionCacheSupport;
import com.sugamflow.school.subscription.cache.SubscriptionCacheSupport;
import com.sugamflow.school.subscription.config.SubscriptionCacheProperties;
import com.sugamflow.school.subscription.config.SubscriptionEntitlementsProperties;
import com.sugamflow.school.subscription.config.SubscriptionLocalCacheConfig;
import com.sugamflow.school.subscription.model.SubscriptionPlan;
import com.sugamflow.school.subscription.persistence.entity.PlanFeatureEntity;
import com.sugamflow.school.subscription.persistence.entity.PlanModuleEntity;
import com.sugamflow.school.subscription.persistence.entity.SubscriptionPlanEntity;
import com.sugamflow.school.subscription.persistence.entity.TenantSubscriptionEntity;
import com.sugamflow.school.subscription.persistence.repo.PlanFeatureRepository;
import com.sugamflow.school.subscription.persistence.repo.PlanLimitRepository;
import com.sugamflow.school.subscription.persistence.repo.PlanModuleRepository;
import com.sugamflow.school.subscription.persistence.repo.SubscriptionPlanRepository;
import com.sugamflow.school.subscription.persistence.repo.TenantSubscriptionRepository;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;

class SubscriptionServiceCacheTest {

  private SubscriptionPlanEntity starterEntity() {
    SubscriptionPlanEntity entity = new SubscriptionPlanEntity();
    entity.setId("starter");
    entity.setCode("STARTER");
    entity.setName("Starter");
    entity.setPlanType("SCHOOL");
    entity.setActive(true);
    entity.setFeatureFlagsJson(Map.of("FEATURE_ATTENDANCE", true));
    entity.setLimitsJson(Map.of("MAX_STUDENTS", 500));
    return entity;
  }

  @Test
  void cachesPlansAndEntitlementsSkipsProjectionQueriesInJsonModeAndEvictsOnWrite() {
    SubscriptionPlanRepository planRepo = mock(SubscriptionPlanRepository.class);
    TenantSubscriptionRepository tenantSubRepo = mock(TenantSubscriptionRepository.class);
    PlanProjectionService projectionService = mock(PlanProjectionService.class);
    PlanFeatureRepository featureRepo = mock(PlanFeatureRepository.class);
    PlanLimitRepository limitRepo = mock(PlanLimitRepository.class);
    PlanModuleRepository moduleRepo = mock(PlanModuleRepository.class);
    SubscriptionLifecycleService lifecycleService = mock(SubscriptionLifecycleService.class);

    AtomicLong nanos = new AtomicLong(0);
    CaffeineSubscriptionCacheSupport cache =
        new CaffeineSubscriptionCacheSupport(60L, 2000L, nanos::get);

    SubscriptionEntitlementsProperties entProps = new SubscriptionEntitlementsProperties();
    entProps.setReadMode("json");

    SubscriptionService service =
        new SubscriptionService(
            planRepo,
            tenantSubRepo,
            projectionService,
            featureRepo,
            limitRepo,
            moduleRepo,
            lifecycleService,
            cache,
            entProps);

    SubscriptionPlanEntity starter = starterEntity();
    TenantSubscriptionEntity tenantSub = new TenantSubscriptionEntity();
    tenantSub.setOrganizationId("ORG-1");
    tenantSub.setPlanId("starter");

    PlanModuleEntity mod = new PlanModuleEntity();
    mod.setPlanId("starter");
    mod.setModuleCode("SCHOOL_ATTENDANCE");
    mod.setEnabled(true);

    when(tenantSubRepo.findById("ORG-1")).thenReturn(Optional.of(tenantSub));
    when(planRepo.findById("starter")).thenReturn(Optional.of(starter));
    when(moduleRepo.findByPlanIdOrderByModuleCodeAsc("starter")).thenReturn(List.of(mod));

    Map<String, Object> first = service.entitlements("ORG-1");
    Map<String, Object> second = service.entitlements("ORG-1");
    Map<String, Object> flag = service.flag("ORG-1", "FEATURE_ATTENDANCE");

    assertEquals("starter", first.get("planId"));
    assertEquals("json", first.get("entitlementSource"));
    assertEquals(first, second);
    assertEquals(Boolean.TRUE, flag.get("enabled"));

    // Only 1 DB round-trip on miss; 0 on repeated calls; 0 unused projection queries in JSON mode.
    verify(tenantSubRepo, times(1)).findById("ORG-1");
    verify(planRepo, times(1)).findById("starter");
    verify(moduleRepo, times(1)).findByPlanIdOrderByModuleCodeAsc("starter");
    verifyNoInteractions(featureRepo, limitRepo);

    // TTL expiry triggers fresh load.
    nanos.addAndGet(Duration.ofSeconds(61).toNanos());
    service.entitlements("ORG-1");
    verify(tenantSubRepo, times(2)).findById("ORG-1");

    // Assign plan evicts ORG-1 entitlements so next read reloads immediately.
    when(planRepo.existsById("starter")).thenReturn(true);
    when(tenantSubRepo.save(any())).thenReturn(tenantSub);
    service.assignPlan("ORG-1", "starter");
    service.entitlements("ORG-1");
    verify(tenantSubRepo, times(4)).findById("ORG-1"); // +1 in assignPlan, +1 reload after evict

    // savePlan evicts plan + all entitlements.
    when(planRepo.saveAndFlush(any())).thenReturn(starter);
    SubscriptionPlan model = new SubscriptionPlan();
    model.setId("starter");
    model.setCode("STARTER");
    model.setName("Starter");
    model.setPlanType("SCHOOL");
    model.setActive(true);
    model.setFeatureFlags(Map.of("FEATURE_ATTENDANCE", true));
    model.setLimits(Map.of("MAX_STUDENTS", 500L));
    service.savePlan(model);
    service.entitlements("ORG-1");
    verify(tenantSubRepo, times(5)).findById("ORG-1");
  }

  @Test
  void queriesProjectionRepositoriesInDualMode() {
    SubscriptionPlanRepository planRepo = mock(SubscriptionPlanRepository.class);
    TenantSubscriptionRepository tenantSubRepo = mock(TenantSubscriptionRepository.class);
    PlanProjectionService projectionService = mock(PlanProjectionService.class);
    PlanFeatureRepository featureRepo = mock(PlanFeatureRepository.class);
    PlanLimitRepository limitRepo = mock(PlanLimitRepository.class);
    PlanModuleRepository moduleRepo = mock(PlanModuleRepository.class);
    SubscriptionLifecycleService lifecycleService = mock(SubscriptionLifecycleService.class);

    SubscriptionEntitlementsProperties entProps = new SubscriptionEntitlementsProperties();
    entProps.setReadMode("dual");

    SubscriptionService service =
        new SubscriptionService(
            planRepo,
            tenantSubRepo,
            projectionService,
            featureRepo,
            limitRepo,
            moduleRepo,
            lifecycleService,
            new NoOpSubscriptionCacheSupport(),
            entProps);

    SubscriptionPlanEntity starter = starterEntity();
    PlanFeatureEntity pf = new PlanFeatureEntity();
    pf.setPlanId("starter");
    pf.setFeatureCode("FEATURE_WEBSITE");
    pf.setEnabled(true);

    when(tenantSubRepo.findById("ORG-2")).thenReturn(Optional.empty());
    when(planRepo.findById("starter")).thenReturn(Optional.of(starter));
    when(featureRepo.findByPlanIdOrderByFeatureCodeAsc("starter")).thenReturn(List.of(pf));
    when(limitRepo.findByPlanIdOrderByLimitCodeAsc("starter")).thenReturn(List.of());
    when(moduleRepo.findByPlanIdOrderByModuleCodeAsc("starter")).thenReturn(List.of());

    Map<String, Object> result = service.entitlements("ORG-2");
    assertEquals("dual", result.get("entitlementSource"));
    @SuppressWarnings("unchecked")
    Map<String, Boolean> flags = (Map<String, Boolean>) result.get("featureFlags");
    assertTrue(Boolean.TRUE.equals(flags.get("FEATURE_WEBSITE")));
    verify(featureRepo, times(1)).findByPlanIdOrderByFeatureCodeAsc("starter");
    verify(limitRepo, times(1)).findByPlanIdOrderByLimitCodeAsc("starter");
  }

  @Test
  void localCacheConfigSwitchesToNoOpWhenDisabledForRollback() {
    SubscriptionLocalCacheConfig config = new SubscriptionLocalCacheConfig();

    SubscriptionCacheProperties enabledProps = new SubscriptionCacheProperties();
    enabledProps.setLocalEnabled(true);
    enabledProps.setTtlSeconds(60);
    enabledProps.setLocalMaxSize(2000);
    SubscriptionCacheSupport active = config.subscriptionLocalCacheSupport(enabledProps);
    assertInstanceOf(CaffeineSubscriptionCacheSupport.class, active);

    SubscriptionCacheProperties disabledProps = new SubscriptionCacheProperties();
    disabledProps.setLocalEnabled(false);
    SubscriptionCacheSupport rollback = config.subscriptionLocalCacheSupport(disabledProps);
    assertInstanceOf(NoOpSubscriptionCacheSupport.class, rollback);
  }

  @Test
  void smokeBenchmark_measuresBeforeAndAfterRepositoryCallCountAndLatency() {
    SubscriptionPlanRepository planRepo = mock(SubscriptionPlanRepository.class);
    TenantSubscriptionRepository tenantSubRepo = mock(TenantSubscriptionRepository.class);
    PlanProjectionService projectionService = mock(PlanProjectionService.class);
    PlanFeatureRepository featureRepo = mock(PlanFeatureRepository.class);
    PlanLimitRepository limitRepo = mock(PlanLimitRepository.class);
    PlanModuleRepository moduleRepo = mock(PlanModuleRepository.class);
    SubscriptionLifecycleService lifecycleService = mock(SubscriptionLifecycleService.class);

    SubscriptionEntitlementsProperties entProps = new SubscriptionEntitlementsProperties();
    entProps.setReadMode("json");

    SubscriptionPlanEntity starter = starterEntity();
    TenantSubscriptionEntity tenantSub = new TenantSubscriptionEntity();
    tenantSub.setOrganizationId("ORG-SMOKE");
    tenantSub.setPlanId("starter");

    when(tenantSubRepo.findById("ORG-SMOKE")).thenReturn(Optional.of(tenantSub));
    when(planRepo.findById("starter")).thenReturn(Optional.of(starter));
    when(moduleRepo.findByPlanIdOrderByModuleCodeAsc("starter")).thenReturn(List.of());

    SubscriptionService uncached = new SubscriptionService(
        planRepo, tenantSubRepo, projectionService, featureRepo, limitRepo, moduleRepo,
        lifecycleService, new NoOpSubscriptionCacheSupport(), entProps);
    SubscriptionService cached = new SubscriptionService(
        planRepo, tenantSubRepo, projectionService, featureRepo, limitRepo, moduleRepo,
        lifecycleService, new CaffeineSubscriptionCacheSupport(60L, 2000L, System::nanoTime), entProps);

    int iterations = 50;
    uncached.entitlements("ORG-SMOKE");
    clearInvocations(tenantSubRepo, planRepo, moduleRepo);

    long beforeStart = System.nanoTime();
    for (int i = 0; i < iterations; i++) {
      uncached.entitlements("ORG-SMOKE");
    }
    long beforeElapsedNs = System.nanoTime() - beforeStart;
    verify(tenantSubRepo, times(iterations)).findById("ORG-SMOKE");
    verify(planRepo, times(iterations)).findById("starter");
    verify(moduleRepo, times(iterations)).findByPlanIdOrderByModuleCodeAsc("starter");

    clearInvocations(tenantSubRepo, planRepo, moduleRepo);
    long afterStart = System.nanoTime();
    for (int i = 0; i < iterations; i++) {
      cached.entitlements("ORG-SMOKE");
    }
    long afterElapsedNs = System.nanoTime() - afterStart;
    verify(tenantSubRepo, times(1)).findById("ORG-SMOKE");
    verify(planRepo, times(1)).findById("starter");
    verify(moduleRepo, times(1)).findByPlanIdOrderByModuleCodeAsc("starter");

    System.out.printf(
        "SMOKE_METRIC component=subscription-service:entitlements iterations=%d before_db_calls=%d before_total_ms=%.2f after_db_calls=%d after_total_ms=%.2f%n",
        iterations, iterations * 3, beforeElapsedNs / 1_000_000.0, 3, afterElapsedNs / 1_000_000.0);
  }
}
