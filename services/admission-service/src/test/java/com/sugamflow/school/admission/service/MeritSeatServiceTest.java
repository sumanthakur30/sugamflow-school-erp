package com.sugamflow.school.admission.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.admission.integration.ConfigEngineClient;
import com.sugamflow.school.admission.persistence.entity.AdmissionApplicationEntity;
import com.sugamflow.school.admission.persistence.entity.AdmissionMeritAllocationEntity;
import com.sugamflow.school.admission.persistence.entity.AdmissionSeatPoolEntity;
import com.sugamflow.school.admission.persistence.repo.AdmissionApplicationRepository;
import com.sugamflow.school.admission.persistence.repo.AdmissionMeritAllocationRepository;
import com.sugamflow.school.admission.persistence.repo.AdmissionSeatPoolRepository;
import com.sugamflow.school.admission.web.AdmissionException;
import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class MeritSeatServiceTest {

  @Mock private AdmissionSeatPoolRepository poolRepository;
  @Mock private AdmissionMeritAllocationRepository meritRepository;
  @Mock private AdmissionApplicationRepository applicationRepository;
  @Mock private ConfigEngineClient engines;

  @InjectMocks private MeritSeatService service;

  private final UUID poolId = UUID.randomUUID();
  private final UUID appHighId = UUID.randomUUID();
  private final UUID appLowId = UUID.randomUUID();

  @BeforeEach
  void setTenant() {
    TenantContext.set(
        new TenantScope(
            "demo-school",
            "main",
            "2025-26",
            "admin",
            "ADMIN",
            Set.of(SchoolPermissions.MANAGE_ADMISSIONS)));
    when(engines.isFeatureEnabled(any(), eq(AdmissionApplicationService.FEATURE_ADMISSION)))
        .thenReturn(true);
  }

  @AfterEach
  void clearTenant() {
    TenantContext.clear();
  }

  @Test
  void deskEmptyWhenNoPools() {
    when(poolRepository.findScoped(eq("demo-school"), eq("main"), eq(false), eq("2025-26"), eq(false)))
        .thenReturn(List.of());
    Map<String, Object> desk = service.desk(null);
    assertTrue(((List<?>) desk.get("pools")).isEmpty());
    assertEquals(0, ((Map<?, ?>) desk.get("summary")).get("capacity"));
    assertTrue(desk.containsKey("emptyHint"));
  }

  @Test
  void upsertPoolCreatesNew() {
    when(poolRepository.findByScopeAndClass("demo-school", "main", "2025-26", "Nursery"))
        .thenReturn(Optional.empty());
    when(poolRepository.save(any()))
        .thenAnswer(
            inv -> {
              AdmissionSeatPoolEntity e = inv.getArgument(0);
              if (e.getId() == null) {
                e.setId(poolId);
              }
              return e;
            });
    when(meritRepository.countAllocated(any(), any())).thenReturn(0L);
    when(meritRepository.countOffered(any(), any())).thenReturn(0L);
    when(meritRepository.countWaitlisted(any(), any())).thenReturn(0L);

    Map<String, Object> dto = service.upsertPool(Map.of("classLabel", "Nursery", "capacity", 2));
    assertEquals("Nursery", dto.get("classLabel"));
    assertEquals(2, dto.get("capacity"));
  }

  @Test
  void rankAndFillOffersThenWaitlists() {
    AdmissionSeatPoolEntity pool = pool("Nursery", 1);
    when(poolRepository.findByIdAndOrganizationId(poolId, "demo-school"))
        .thenReturn(Optional.of(pool));

    AdmissionApplicationEntity high = app(appHighId, "Asha", "Nursery", "95", Instant.parse("2026-01-01T00:00:00Z"));
    AdmissionApplicationEntity low = app(appLowId, "Ravi", "Nursery", "70", Instant.parse("2026-01-02T00:00:00Z"));
    when(applicationRepository.findEligibleForMerit(
            eq("demo-school"),
            eq("main"),
            eq(false),
            eq("2025-26"),
            eq(false),
            eq("Nursery"),
            eq(false)))
        .thenReturn(List.of(high, low));
    when(meritRepository.findByOrganizationIdAndApplicationIdIn(eq("demo-school"), any()))
        .thenReturn(List.of());
    when(meritRepository.save(any()))
        .thenAnswer(
            inv -> {
              AdmissionMeritAllocationEntity e = inv.getArgument(0);
              if (e.getId() == null) {
                e.setId(UUID.randomUUID());
              }
              return e;
            });
    when(meritRepository.countAllocated(any(), any())).thenReturn(0L);
    when(meritRepository.countOffered(any(), any())).thenReturn(1L);
    when(meritRepository.countWaitlisted(any(), any())).thenReturn(1L);

    Map<String, Object> result = service.rankAndFill(poolId);
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> candidates = (List<Map<String, Object>>) result.get("candidates");
    assertEquals(2, candidates.size());
    assertEquals("OFFERED", candidates.get(0).get("seatStatus"));
    assertEquals("Asha", candidates.get(0).get("fullName"));
    assertEquals(1, candidates.get(0).get("rank"));
    assertEquals("WAITLISTED", candidates.get(1).get("seatStatus"));
    assertEquals("Ravi", candidates.get(1).get("fullName"));
  }

  @Test
  void setSeatStatusRejectsWhenSeatsFull() {
    AdmissionApplicationEntity application =
        app(appLowId, "Ravi", "Nursery", "70", Instant.parse("2026-01-02T00:00:00Z"));
    when(applicationRepository.findByIdAndOrganizationId(appLowId, "demo-school"))
        .thenReturn(Optional.of(application));
    AdmissionSeatPoolEntity pool = pool("Nursery", 1);
    when(poolRepository.findByScopeAndClass("demo-school", "main", "2025-26", "Nursery"))
        .thenReturn(Optional.of(pool));
    AdmissionMeritAllocationEntity prior = new AdmissionMeritAllocationEntity();
    prior.setId(UUID.randomUUID());
    prior.setOrganizationId("demo-school");
    prior.setApplicationId(appLowId);
    prior.setPoolId(poolId);
    prior.setSeatStatus("WAITLISTED");
    when(meritRepository.findByApplicationIdAndOrganizationId(appLowId, "demo-school"))
        .thenReturn(Optional.of(prior));
    when(meritRepository.countAllocated("demo-school", poolId)).thenReturn(0L);
    when(meritRepository.countOffered("demo-school", poolId)).thenReturn(1L);

    AdmissionException ex =
        assertThrows(
            AdmissionException.class,
            () -> service.setSeatStatus(appLowId, Map.of("seatStatus", "OFFERED")));
    assertEquals("SEATS_FULL", ex.getCode());
  }

  @Test
  void setScoreWritesMeritOverride() {
    AdmissionApplicationEntity application =
        app(appHighId, "Asha", "Nursery", "80", Instant.now());
    when(applicationRepository.findByIdAndOrganizationId(appHighId, "demo-school"))
        .thenReturn(Optional.of(application));
    when(applicationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
    when(poolRepository.findByScopeAndClass("demo-school", "main", "2025-26", "Nursery"))
        .thenReturn(Optional.empty());
    when(meritRepository.findByApplicationIdAndOrganizationId(appHighId, "demo-school"))
        .thenReturn(Optional.empty());
    when(meritRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> dto = service.setScore(appHighId, Map.of("score", "99"));
    assertEquals(new BigDecimal("99"), dto.get("score"));
    ArgumentCaptor<AdmissionApplicationEntity> cap =
        ArgumentCaptor.forClass(AdmissionApplicationEntity.class);
    verify(applicationRepository).save(cap.capture());
    assertEquals(new BigDecimal("99"), cap.getValue().getAnswers().get("meritScore"));
  }

  private AdmissionSeatPoolEntity pool(String classLabel, int capacity) {
    AdmissionSeatPoolEntity pool = new AdmissionSeatPoolEntity();
    pool.setId(poolId);
    pool.setOrganizationId("demo-school");
    pool.setBranchId("main");
    pool.setAcademicSessionId("2025-26");
    pool.setClassLabel(classLabel);
    pool.setCapacity(capacity);
    pool.setCreatedAt(Instant.now());
    pool.setUpdatedAt(Instant.now());
    return pool;
  }

  private AdmissionApplicationEntity app(
      UUID id, String name, String classLabel, String percentage, Instant createdAt) {
    AdmissionApplicationEntity entity = new AdmissionApplicationEntity();
    entity.setId(id);
    entity.setOrganizationId("demo-school");
    entity.setBranchId("main");
    entity.setAcademicSessionId("2025-26");
    entity.setFormKey("admission_form");
    entity.setWorkflowKey("admission");
    entity.setStatus("IN_PROGRESS");
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("fullName", name);
    answers.put("classApplied", classLabel);
    answers.put("previousPercentage", percentage);
    answers.put("mobile", "9999900001");
    entity.setAnswers(answers);
    entity.setHistory(new ArrayList<>());
    entity.setDocuments(new ArrayList<>());
    entity.setMatchedActions(new ArrayList<>());
    entity.setNotificationIntents(new ArrayList<>());
    entity.setCreatedAt(createdAt);
    entity.setUpdatedAt(createdAt);
    return entity;
  }
}
