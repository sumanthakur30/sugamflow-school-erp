package com.sugamflow.school.admission.service;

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
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MeritSeatService {

  public static final Set<String> SEAT_STATUSES =
      Set.of("PENDING", "OFFERED", "WAITLISTED", "ALLOCATED", "DECLINED");

  private final AdmissionSeatPoolRepository poolRepository;
  private final AdmissionMeritAllocationRepository meritRepository;
  private final AdmissionApplicationRepository applicationRepository;
  private final ConfigEngineClient engines;

  public MeritSeatService(
      AdmissionSeatPoolRepository poolRepository,
      AdmissionMeritAllocationRepository meritRepository,
      AdmissionApplicationRepository applicationRepository,
      ConfigEngineClient engines) {
    this.poolRepository = poolRepository;
    this.meritRepository = meritRepository;
    this.applicationRepository = applicationRepository;
    this.engines = engines;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> desk(String classLabel) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);

    List<AdmissionSeatPoolEntity> pools = scopedPools(scope);
    List<Map<String, Object>> poolDtos = new ArrayList<>();
    for (AdmissionSeatPoolEntity pool : pools) {
      poolDtos.add(toPoolDto(pool, scope.organizationId()));
    }

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("featureEnabled", true);
    out.put("canManage", SchoolPermissions.canManageAdmissions(scope));
    out.put("pools", poolDtos);
    out.put("scoreKeys", MeritScoreResolver.SCORE_KEYS);

    final String requestedClass = blankToEmpty(classLabel);
    String selected = requestedClass;
    AdmissionSeatPoolEntity selectedPool = null;
    if (!requestedClass.isBlank()) {
      selectedPool =
          pools.stream()
              .filter(p -> p.getClassLabel().equalsIgnoreCase(requestedClass))
              .findFirst()
              .orElse(null);
      if (selectedPool == null) {
        // Still show candidates for the class even without a pool.
        out.put("selectedClass", requestedClass);
        out.put("selectedPool", null);
        out.put("candidates", candidatesForClass(scope, requestedClass, null));
        out.put(
            "summary",
            Map.of(
                "capacity",
                0,
                "allocated",
                0,
                "offered",
                0,
                "waitlisted",
                0,
                "remaining",
                0,
                "candidates",
                ((List<?>) out.get("candidates")).size()));
        return out;
      }
    } else if (!pools.isEmpty()) {
      selectedPool = pools.get(0);
      selected = selectedPool.getClassLabel();
    }

    if (selectedPool == null) {
      out.put("selectedClass", null);
      out.put("selectedPool", null);
      out.put("candidates", List.of());
      out.put(
          "summary",
          Map.of(
              "capacity",
              0,
              "allocated",
              0,
              "offered",
              0,
              "waitlisted",
              0,
              "remaining",
              0,
              "candidates",
              0));
      out.put(
          "emptyHint",
          "Create a seat pool for a class, then rank applications by merit score.");
      return out;
    }

    List<Map<String, Object>> candidates =
        candidatesForClass(scope, selectedPool.getClassLabel(), selectedPool);
    Map<String, Object> summary = poolSummary(selectedPool, scope.organizationId(), candidates.size());
    out.put("selectedClass", selectedPool.getClassLabel());
    out.put("selectedPool", toPoolDto(selectedPool, scope.organizationId()));
    out.put("candidates", candidates);
    out.put("summary", summary);
    return out;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listPools() {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    return scopedPools(scope).stream()
        .map(p -> toPoolDto(p, scope.organizationId()))
        .collect(Collectors.toList());
  }

  @Transactional
  public Map<String, Object> upsertPool(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    SchoolPermissions.requireManageAdmissions(scope);

    String classLabel = stringOr(body.get("classLabel"), "").trim();
    if (classLabel.isBlank()) {
      throw new AdmissionException("VALIDATION", "classLabel is required");
    }
    int capacity = intOr(body.get("capacity"), -1);
    if (capacity < 0) {
      throw new AdmissionException("VALIDATION", "capacity must be zero or greater");
    }

    String branch = blankToNull(scope.branchId());
    String session = blankToNull(scope.academicSessionId());
    AdmissionSeatPoolEntity entity =
        poolRepository
            .findByScopeAndClass(
                scope.organizationId(),
                branch == null ? "" : branch,
                session == null ? "" : session,
                classLabel)
            .orElseGet(
                () -> {
                  AdmissionSeatPoolEntity created = new AdmissionSeatPoolEntity();
                  created.setId(UUID.randomUUID());
                  created.setOrganizationId(scope.organizationId());
                  created.setBranchId(branch);
                  created.setAcademicSessionId(session);
                  created.setCreatedAt(Instant.now());
                  return created;
                });
    entity.setClassLabel(classLabel);
    entity.setCapacity(capacity);
    entity.setUpdatedAt(Instant.now());
    AdmissionSeatPoolEntity saved = poolRepository.save(entity);
    return toPoolDto(saved, scope.organizationId());
  }

  @Transactional
  public Map<String, Object> deletePool(UUID poolId) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    SchoolPermissions.requireManageAdmissions(scope);
    AdmissionSeatPoolEntity pool = requirePool(poolId, scope.organizationId());
    // Detach merit rows before delete (FK SET NULL also fine; explicit for clarity).
    List<AdmissionMeritAllocationEntity> rows =
        meritRepository.findByOrganizationIdAndPoolIdOrderByRankNoAsc(
            scope.organizationId(), pool.getId());
    for (AdmissionMeritAllocationEntity row : rows) {
      row.setPoolId(null);
      row.setUpdatedAt(Instant.now());
    }
    meritRepository.saveAll(rows);
    poolRepository.delete(pool);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("deleted", true);
    out.put("id", poolId.toString());
    return out;
  }

  @Transactional
  public Map<String, Object> setScore(UUID applicationId, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    SchoolPermissions.requireManageAdmissions(scope);

    AdmissionApplicationEntity app = requireApp(applicationId, scope.organizationId());
    BigDecimal score = MeritScoreResolver.parseNumber(body.get("score"));
    if (score == null && body.get("score") != null && !String.valueOf(body.get("score")).isBlank()) {
      throw new AdmissionException("VALIDATION", "score must be numeric");
    }

    Map<String, Object> answers =
        app.getAnswers() == null ? new LinkedHashMap<>() : new LinkedHashMap<>(app.getAnswers());
    if (score == null) {
      answers.remove("meritScore");
    } else {
      answers.put("meritScore", score);
    }
    app.setAnswers(answers);
    app.setUpdatedAt(Instant.now());
    applicationRepository.save(app);

    AdmissionMeritAllocationEntity merit = ensureMerit(app, findPoolForApp(scope, app).orElse(null));
    merit.setScore(score);
    merit.setScoreSource(score == null ? null : "meritScore");
    merit.setUpdatedAt(Instant.now());
    meritRepository.save(merit);

    return candidateDto(app, merit);
  }

  @Transactional
  public Map<String, Object> setSeatStatus(UUID applicationId, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    SchoolPermissions.requireManageAdmissions(scope);

    AdmissionApplicationEntity app = requireApp(applicationId, scope.organizationId());
    String status = stringOr(body.get("seatStatus"), "").trim().toUpperCase(Locale.ROOT);
    if (!SEAT_STATUSES.contains(status)) {
      throw new AdmissionException(
          "VALIDATION", "seatStatus must be one of " + String.join(", ", SEAT_STATUSES));
    }
    String note = blankToNull(stringOr(body.get("note"), null));

    Optional<AdmissionSeatPoolEntity> poolOpt = findPoolForApp(scope, app);
    AdmissionMeritAllocationEntity merit = ensureMerit(app, poolOpt.orElse(null));

    if ("ALLOCATED".equals(status) || "OFFERED".equals(status)) {
      AdmissionSeatPoolEntity pool =
          poolOpt.orElseThrow(
              () ->
                  new AdmissionException(
                      "POOL_REQUIRED",
                      "Create a seat pool for class "
                          + MeritScoreResolver.classLabel(app.getAnswers())
                          + " before offering or allocating."));
      long allocated = meritRepository.countAllocated(scope.organizationId(), pool.getId());
      long offered = meritRepository.countOffered(scope.organizationId(), pool.getId());
      boolean alreadyCounted =
          status.equalsIgnoreCase(merit.getSeatStatus())
              || ("ALLOCATED".equalsIgnoreCase(merit.getSeatStatus()) && "OFFERED".equals(status))
              || ("OFFERED".equalsIgnoreCase(merit.getSeatStatus()) && "ALLOCATED".equals(status));
      long used = allocated + offered;
      if (!alreadyCounted && used >= pool.getCapacity()) {
        throw new AdmissionException(
            "SEATS_FULL",
            "No remaining seats in pool "
                + pool.getClassLabel()
                + " (capacity "
                + pool.getCapacity()
                + "). Waitlist or raise capacity.");
      }
      merit.setPoolId(pool.getId());
    }

    merit.setSeatStatus(status);
    if (note != null) {
      merit.setNote(note);
    }
    merit.setUpdatedAt(Instant.now());
    meritRepository.save(merit);
    return candidateDto(app, merit);
  }

  /**
   * Rank eligible applications for a pool by score (desc) then createdAt (asc). Preserves ALLOCATED
   * and DECLINED; fills remaining capacity as OFFERED; rest WAITLISTED.
   */
  @Transactional
  public Map<String, Object> rankAndFill(UUID poolId) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    SchoolPermissions.requireManageAdmissions(scope);

    AdmissionSeatPoolEntity pool = requirePool(poolId, scope.organizationId());
    List<AdmissionApplicationEntity> apps =
        applicationRepository.findEligibleForMerit(
            scope.organizationId(),
            blankToEmpty(scope.branchId()),
            blankToEmpty(scope.branchId()).isBlank(),
            blankToEmpty(scope.academicSessionId()),
            blankToEmpty(scope.academicSessionId()).isBlank(),
            pool.getClassLabel(),
            false);

    Map<UUID, AdmissionMeritAllocationEntity> existing = new HashMap<>();
    for (AdmissionMeritAllocationEntity row :
        meritRepository.findByOrganizationIdAndApplicationIdIn(
            scope.organizationId(),
            apps.stream().map(AdmissionApplicationEntity::getId).collect(Collectors.toList()))) {
      existing.put(row.getApplicationId(), row);
    }

    record Ranked(AdmissionApplicationEntity app, BigDecimal score, String source, Instant created) {}

    List<Ranked> ranked = new ArrayList<>();
    for (AdmissionApplicationEntity app : apps) {
      AdmissionMeritAllocationEntity prior = existing.get(app.getId());
      MeritScoreResolver.ResolvedScore resolved = MeritScoreResolver.resolve(app.getAnswers());
      BigDecimal score = prior != null && prior.getScore() != null ? prior.getScore() : resolved.score();
      String source =
          prior != null && prior.getScore() != null
              ? stringOr(prior.getScoreSource(), "stored")
              : resolved.sourceKey();
      // Prefer answer override when present.
      if (app.getAnswers() != null && app.getAnswers().get("meritScore") != null) {
        BigDecimal override = MeritScoreResolver.parseNumber(app.getAnswers().get("meritScore"));
        if (override != null) {
          score = override;
          source = "meritScore";
        }
      }
      ranked.add(new Ranked(app, score, source, app.getCreatedAt()));
    }

    ranked.sort(
        Comparator.comparing(
                (Ranked r) -> r.score() == null ? BigDecimal.valueOf(-1) : r.score(),
                Comparator.reverseOrder())
            .thenComparing(Ranked::created, Comparator.nullsLast(Comparator.naturalOrder())));

    int seatsLeft = pool.getCapacity();
    // First pass: count already ALLOCATED against capacity.
    for (Ranked row : ranked) {
      AdmissionMeritAllocationEntity prior = existing.get(row.app().getId());
      if (prior != null && "ALLOCATED".equalsIgnoreCase(prior.getSeatStatus())) {
        seatsLeft = Math.max(0, seatsLeft - 1);
      }
    }

    int rank = 1;
    List<Map<String, Object>> candidates = new ArrayList<>();
    for (Ranked row : ranked) {
      AdmissionMeritAllocationEntity merit =
          existing.getOrDefault(row.app().getId(), newMerit(row.app(), pool));
      merit.setPoolId(pool.getId());
      merit.setScore(row.score());
      merit.setScoreSource(row.source());
      merit.setRankNo(rank++);
      String priorStatus = merit.getSeatStatus() == null ? "PENDING" : merit.getSeatStatus();
      if ("DECLINED".equalsIgnoreCase(priorStatus)) {
        merit.setSeatStatus("DECLINED");
      } else if ("ALLOCATED".equalsIgnoreCase(priorStatus)) {
        merit.setSeatStatus("ALLOCATED");
      } else if (seatsLeft > 0) {
        merit.setSeatStatus("OFFERED");
        seatsLeft--;
      } else {
        merit.setSeatStatus("WAITLISTED");
      }
      merit.setUpdatedAt(Instant.now());
      meritRepository.save(merit);
      existing.put(row.app().getId(), merit);
      candidates.add(candidateDto(row.app(), merit));
    }

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("pool", toPoolDto(pool, scope.organizationId()));
    out.put("candidates", candidates);
    out.put("summary", poolSummary(pool, scope.organizationId(), candidates.size()));
    out.put("ranked", candidates.size());
    return out;
  }

  private List<Map<String, Object>> candidatesForClass(
      TenantScope scope, String classLabel, AdmissionSeatPoolEntity pool) {
    List<AdmissionApplicationEntity> apps =
        applicationRepository.findEligibleForMerit(
            scope.organizationId(),
            blankToEmpty(scope.branchId()),
            blankToEmpty(scope.branchId()).isBlank(),
            blankToEmpty(scope.academicSessionId()),
            blankToEmpty(scope.academicSessionId()).isBlank(),
            classLabel,
            classLabel == null || classLabel.isBlank());

    Map<UUID, AdmissionMeritAllocationEntity> existing = new HashMap<>();
    if (!apps.isEmpty()) {
      for (AdmissionMeritAllocationEntity row :
          meritRepository.findByOrganizationIdAndApplicationIdIn(
              scope.organizationId(),
              apps.stream().map(AdmissionApplicationEntity::getId).collect(Collectors.toList()))) {
        existing.put(row.getApplicationId(), row);
      }
    }

    List<Map<String, Object>> rows = new ArrayList<>();
    for (AdmissionApplicationEntity app : apps) {
      AdmissionMeritAllocationEntity merit = existing.get(app.getId());
      if (merit == null) {
        MeritScoreResolver.ResolvedScore resolved = MeritScoreResolver.resolve(app.getAnswers());
        Map<String, Object> dto = candidateDto(app, null);
        dto.put("score", resolved.score());
        dto.put("scoreSource", resolved.sourceKey());
        dto.put("rank", null);
        dto.put("seatStatus", "PENDING");
        dto.put("seatStatusLabel", "Pending");
        rows.add(dto);
      } else {
        rows.add(candidateDto(app, merit));
      }
    }

    rows.sort(
        Comparator.comparing(
                (Map<String, Object> r) -> {
                  Object rank = r.get("rank");
                  return rank instanceof Number n ? n.intValue() : Integer.MAX_VALUE;
                })
            .thenComparing(
                r -> {
                  Object score = r.get("score");
                  if (score instanceof BigDecimal bd) {
                    return bd;
                  }
                  if (score instanceof Number n) {
                    return BigDecimal.valueOf(n.doubleValue());
                  }
                  return BigDecimal.valueOf(-1);
                },
                Comparator.reverseOrder()));
    return rows;
  }

  private AdmissionMeritAllocationEntity ensureMerit(
      AdmissionApplicationEntity app, AdmissionSeatPoolEntity pool) {
    return meritRepository
        .findByApplicationIdAndOrganizationId(app.getId(), app.getOrganizationId())
        .orElseGet(() -> meritRepository.save(newMerit(app, pool)));
  }

  private AdmissionMeritAllocationEntity newMerit(
      AdmissionApplicationEntity app, AdmissionSeatPoolEntity pool) {
    MeritScoreResolver.ResolvedScore resolved = MeritScoreResolver.resolve(app.getAnswers());
    AdmissionMeritAllocationEntity merit = new AdmissionMeritAllocationEntity();
    merit.setId(UUID.randomUUID());
    merit.setOrganizationId(app.getOrganizationId());
    merit.setApplicationId(app.getId());
    merit.setPoolId(pool == null ? null : pool.getId());
    merit.setScore(resolved.score());
    merit.setScoreSource(resolved.sourceKey());
    merit.setSeatStatus("PENDING");
    merit.setCreatedAt(Instant.now());
    merit.setUpdatedAt(Instant.now());
    return merit;
  }

  private Optional<AdmissionSeatPoolEntity> findPoolForApp(
      TenantScope scope, AdmissionApplicationEntity app) {
    String label = MeritScoreResolver.classLabel(app.getAnswers());
    if (label.isBlank()) {
      return Optional.empty();
    }
    return poolRepository.findByScopeAndClass(
        scope.organizationId(),
        blankToEmpty(scope.branchId()),
        blankToEmpty(scope.academicSessionId()),
        label);
  }

  private List<AdmissionSeatPoolEntity> scopedPools(TenantScope scope) {
    return poolRepository.findScoped(
        scope.organizationId(),
        blankToEmpty(scope.branchId()),
        blankToEmpty(scope.branchId()).isBlank(),
        blankToEmpty(scope.academicSessionId()),
        blankToEmpty(scope.academicSessionId()).isBlank());
  }

  private Map<String, Object> toPoolDto(AdmissionSeatPoolEntity pool, String orgId) {
    long allocated = meritRepository.countAllocated(orgId, pool.getId());
    long offered = meritRepository.countOffered(orgId, pool.getId());
    long waitlisted = meritRepository.countWaitlisted(orgId, pool.getId());
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", pool.getId().toString());
    dto.put("classLabel", pool.getClassLabel());
    dto.put("capacity", pool.getCapacity());
    dto.put("allocated", allocated);
    dto.put("offered", offered);
    dto.put("waitlisted", waitlisted);
    dto.put("remaining", Math.max(0, pool.getCapacity() - allocated - offered));
    dto.put("branchId", pool.getBranchId());
    dto.put("academicSessionId", pool.getAcademicSessionId());
    dto.put("updatedAt", pool.getUpdatedAt() == null ? null : pool.getUpdatedAt().toString());
    return dto;
  }

  private Map<String, Object> poolSummary(
      AdmissionSeatPoolEntity pool, String orgId, int candidateCount) {
    Map<String, Object> dto = toPoolDto(pool, orgId);
    Map<String, Object> summary = new LinkedHashMap<>();
    summary.put("capacity", dto.get("capacity"));
    summary.put("allocated", dto.get("allocated"));
    summary.put("offered", dto.get("offered"));
    summary.put("waitlisted", dto.get("waitlisted"));
    summary.put("remaining", dto.get("remaining"));
    summary.put("candidates", candidateCount);
    return summary;
  }

  private Map<String, Object> candidateDto(
      AdmissionApplicationEntity app, AdmissionMeritAllocationEntity merit) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("applicationId", app.getId().toString());
    dto.put("fullName", MeritScoreResolver.applicantName(app.getAnswers()));
    dto.put("mobile", MeritScoreResolver.mobile(app.getAnswers()));
    dto.put("classApplied", MeritScoreResolver.classLabel(app.getAnswers()));
    dto.put("applicationStatus", app.getStatus());
    dto.put("createdAt", app.getCreatedAt() == null ? null : app.getCreatedAt().toString());
    if (merit == null) {
      dto.put("meritId", null);
      dto.put("score", null);
      dto.put("scoreSource", null);
      dto.put("rank", null);
      dto.put("seatStatus", "PENDING");
      dto.put("seatStatusLabel", "Pending");
      dto.put("note", null);
      dto.put("poolId", null);
    } else {
      dto.put("meritId", merit.getId().toString());
      dto.put("score", merit.getScore());
      dto.put("scoreSource", merit.getScoreSource());
      dto.put("rank", merit.getRankNo());
      dto.put("seatStatus", merit.getSeatStatus());
      dto.put("seatStatusLabel", seatStatusLabel(merit.getSeatStatus()));
      dto.put("note", merit.getNote());
      dto.put("poolId", merit.getPoolId() == null ? null : merit.getPoolId().toString());
    }
    return dto;
  }

  private static String seatStatusLabel(String status) {
    return switch (stringOr(status, "").toUpperCase(Locale.ROOT)) {
      case "OFFERED" -> "Offered";
      case "WAITLISTED" -> "Waitlisted";
      case "ALLOCATED" -> "Allocated";
      case "DECLINED" -> "Declined";
      default -> "Pending";
    };
  }

  private AdmissionSeatPoolEntity requirePool(UUID id, String orgId) {
    return poolRepository
        .findByIdAndOrganizationId(id, orgId)
        .orElseThrow(() -> new AdmissionException("NOT_FOUND", "Seat pool not found"));
  }

  private AdmissionApplicationEntity requireApp(UUID id, String orgId) {
    return applicationRepository
        .findByIdAndOrganizationId(id, orgId)
        .orElseThrow(() -> new AdmissionException("NOT_FOUND", "Application not found"));
  }

  private void requireFeature(TenantScope scope) {
    if (!engines.isFeatureEnabled(scope, AdmissionApplicationService.FEATURE_ADMISSION)) {
      throw new AdmissionException(
          "FEATURE_DISABLED", "FEATURE_ADMISSION is off for this subscription plan.");
    }
  }

  private static String blankToEmpty(String value) {
    return value == null ? "" : value.trim();
  }

  private static String blankToNull(String value) {
    if (value == null) {
      return null;
    }
    String trimmed = value.trim();
    return trimmed.isEmpty() ? null : trimmed;
  }

  private static String stringOr(Object value, String fallback) {
    if (value == null) {
      return fallback;
    }
    String text = String.valueOf(value);
    return text.isBlank() ? fallback : text;
  }

  private static int intOr(Object value, int fallback) {
    if (value == null) {
      return fallback;
    }
    if (value instanceof Number number) {
      return number.intValue();
    }
    try {
      return Integer.parseInt(String.valueOf(value).trim());
    } catch (NumberFormatException ex) {
      return fallback;
    }
  }
}
