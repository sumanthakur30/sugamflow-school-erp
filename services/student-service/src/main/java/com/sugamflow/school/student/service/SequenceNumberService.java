package com.sugamflow.school.student.service;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.persistence.entity.SequenceCounterEntity;
import com.sugamflow.school.student.persistence.entity.SequenceRuleEntity;
import com.sugamflow.school.student.persistence.repo.SequenceCounterRepository;
import com.sugamflow.school.student.persistence.repo.SequenceRuleRepository;
import com.sugamflow.school.student.web.StudentException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SequenceNumberService {

  private static final Set<String> ADMIN_ROLES =
      Set.of("SHOP_OWNER", "SUPER_ADMIN", "ADMIN", "PRINCIPAL", "OWNER");

  private final SequenceRuleRepository rules;
  private final SequenceCounterRepository counters;

  public SequenceNumberService(SequenceRuleRepository rules, SequenceCounterRepository counters) {
    this.rules = rules;
    this.counters = counters;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listRules() {
    TenantScope scope = TenantContext.require();
    List<Map<String, Object>> out = new ArrayList<>();
    for (SequenceKey key : SequenceKey.catalog()) {
      out.add(toView(resolveRule(scope, key), key, scope.branchId()));
    }
    return out;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> getRule(String sequenceKeyWire) {
    SequenceKey key = requireKey(sequenceKeyWire);
    TenantScope scope = TenantContext.require();
    return toView(resolveRule(scope, key), key, scope.branchId());
  }

  @Transactional(readOnly = true)
  public Map<String, Object> preview(String sequenceKeyWire, String branchOverride, long sampleSeq) {
    SequenceKey key = requireKey(sequenceKeyWire);
    TenantScope scope = TenantContext.require();
    ResolvedRule resolved = resolveRule(scope, key);
    String branch = branchOverride != null && !branchOverride.isBlank() ? branchOverride : scope.branchId();
    String formatted =
        SequenceNumberFormat.preview(resolved.entity(), branch, sampleSeq, LocalDate.now());
    return Map.of(
        "sequenceKey",
        key.wireName(),
        "branchId",
        SequenceNumberFormat.branchLabel(branch),
        "sampleSequence",
        Math.max(1, sampleSeq),
        "preview",
        formatted);
  }

  @Transactional
  public Map<String, Object> upsertRule(String sequenceKeyWire, Map<String, Object> body) {
    requireAdmin();
    SequenceKey key = requireKey(sequenceKeyWire);
    TenantScope scope = TenantContext.require();
    String org = scope.organizationId();
    String branch = blankToNull(scope.branchId());
    String session = blankToNull(scope.academicSessionId());

    SequenceRuleEntity entity =
        rules
            .findExactScope(org, branch, session, key.wireName())
            .orElseGet(
                () -> {
                  SequenceRuleEntity fresh = new SequenceRuleEntity();
                  fresh.setId(UUID.randomUUID());
                  fresh.setOrganizationId(org);
                  fresh.setBranchId(branch);
                  fresh.setAcademicSessionId(session);
                  fresh.setSequenceKey(key.wireName());
                  applyDefaults(fresh, key);
                  return fresh;
                });

    applyPatch(entity, key, body == null ? Map.of() : body);
    entity.setUpdatedAt(Instant.now());
    entity.setSamplePreview(
        SequenceNumberFormat.preview(entity, scope.branchId(), 1, LocalDate.now()));
    rules.save(entity);

    ResolvedRule resolved = new ResolvedRule(entity, scopeTier(branch, session));
    return toView(resolved, key, scope.branchId());
  }

  @Transactional
  public Map<String, Object> nextValue(String sequenceKeyWire, String branchOverride) {
    requireAdmin();
    SequenceKey key = requireKey(sequenceKeyWire);
    TenantScope scope = TenantContext.require();
    ResolvedRule resolved = resolveRule(scope, key);
    if (!resolved.entity().isEnabled()) {
      throw new StudentException("SEQUENCE_DISABLED", "Sequence rule is disabled for " + key.wireName());
    }

    String branch = branchOverride != null && !branchOverride.isBlank() ? branchOverride : scope.branchId();
    LocalDate today = LocalDate.now();
    String stem = SequenceNumberFormat.stem(resolved.entity(), branch, today);
    String counterBranch = blankToNull(branch);
    String counterSession =
        resolved.entity().isResetEachSession() ? blankToNull(scope.academicSessionId()) : null;

    SequenceCounterEntity counter =
        counters
            .findForAllocation(
                scope.organizationId(), counterBranch, counterSession, key.wireName(), stem)
            .orElseGet(
                () -> newCounter(scope.organizationId(), counterBranch, counterSession, key, stem));

    long allocated = counter.getNextValue();
    counter.setNextValue(allocated + 1);
    counter.setUpdatedAt(Instant.now());
    counters.save(counter);

    String formatted = SequenceNumberFormat.format(resolved.entity(), branch, allocated, today);
    return Map.of(
        "sequenceKey",
        key.wireName(),
        "value",
        formatted,
        "sequence",
        allocated,
        "stem",
        stem);
  }

  private SequenceCounterEntity newCounter(
      String org, String branch, String session, SequenceKey key, String stem) {
    SequenceCounterEntity counter = new SequenceCounterEntity();
    counter.setId(UUID.randomUUID());
    counter.setOrganizationId(org);
    counter.setBranchId(branch);
    counter.setAcademicSessionId(session);
    counter.setSequenceKey(key.wireName());
    counter.setStem(stem);
    counter.setNextValue(1L);
    counter.setUpdatedAt(Instant.now());
    return counter;
  }

  private ResolvedRule resolveRule(TenantScope scope, SequenceKey key) {
    String org = scope.organizationId();
    String branch = blankToNull(scope.branchId());
    String session = blankToNull(scope.academicSessionId());

    List<SequenceRuleEntity> candidates =
        session == null
            ? rules.findInheritanceCandidatesWithoutSession(org, branch, key.wireName())
            : rules.findInheritanceCandidates(org, branch, session, key.wireName());

    SequenceRuleEntity sessionHit = null;
    SequenceRuleEntity branchHit = null;
    SequenceRuleEntity orgHit = null;

    for (SequenceRuleEntity entity : candidates) {
      boolean sameBranch =
          (branch == null && entity.getBranchId() == null)
              || (branch != null && branch.equals(entity.getBranchId()));
      boolean sameSession =
          (session == null && entity.getAcademicSessionId() == null)
              || (session != null && session.equals(entity.getAcademicSessionId()));
      if (sameBranch && sameSession && session != null) {
        sessionHit = entity;
      } else if (sameBranch && entity.getAcademicSessionId() == null) {
        branchHit = entity;
      } else if (entity.getBranchId() == null && entity.getAcademicSessionId() == null) {
        orgHit = entity;
      }
    }

    if (sessionHit != null) {
      return new ResolvedRule(sessionHit, "SESSION");
    }
    if (branchHit != null) {
      return new ResolvedRule(branchHit, "BRANCH");
    }
    if (orgHit != null) {
      return new ResolvedRule(orgHit, "ORG");
    }
    SequenceRuleEntity defaults = SequenceNumberFormat.defaultRule(key);
    defaults.setOrganizationId(org);
    defaults.setBranchId(branch);
    defaults.setAcademicSessionId(session);
    return new ResolvedRule(defaults, "DEFAULT");
  }

  private static Map<String, Object> toView(ResolvedRule resolved, SequenceKey key, String branchId) {
    SequenceRuleEntity entity = resolved.entity();
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("sequenceKey", key.wireName());
    out.put("prefix", entity.getPrefix());
    out.put("separator", entity.getSeparator());
    out.put("yearDigits", entity.getYearDigits());
    out.put("includeBranch", entity.isIncludeBranch());
    out.put("zeroPadWidth", entity.getZeroPadWidth());
    out.put("resetEachSession", entity.isResetEachSession());
    out.put("enabled", entity.isEnabled());
    out.put("resolvedFrom", resolved.tier());
    out.put(
        "samplePreview",
        SequenceNumberFormat.preview(entity, branchId, 1, LocalDate.now()));
    if (entity.getId() != null) {
      out.put("id", entity.getId().toString());
    }
    out.put("organizationId", entity.getOrganizationId());
    out.put("branchId", entity.getBranchId());
    out.put("academicSessionId", entity.getAcademicSessionId());
    out.put("updatedAt", entity.getUpdatedAt());
    return out;
  }

  private static void applyDefaults(SequenceRuleEntity entity, SequenceKey key) {
    SequenceRuleEntity defaults = SequenceNumberFormat.defaultRule(key);
    entity.setPrefix(defaults.getPrefix());
    entity.setSeparator(defaults.getSeparator());
    entity.setYearDigits(defaults.getYearDigits());
    entity.setIncludeBranch(defaults.isIncludeBranch());
    entity.setZeroPadWidth(defaults.getZeroPadWidth());
    entity.setResetEachSession(defaults.isResetEachSession());
    entity.setEnabled(defaults.isEnabled());
  }

  private static void applyPatch(SequenceRuleEntity entity, SequenceKey key, Map<String, Object> body) {
    if (body.containsKey("prefix")) {
      String prefix = stringOr(body.get("prefix"), key.defaultPrefix());
      entity.setPrefix(SequenceNumberFormat.normalizedPrefix(prefix));
    }
    if (body.containsKey("separator")) {
      entity.setSeparator(trimSeparator(stringOr(body.get("separator"), "-")));
    }
    if (body.containsKey("yearDigits")) {
      entity.setYearDigits(clamp(intOr(body.get("yearDigits"), 4), 0, 4));
    }
    if (body.containsKey("includeBranch")) {
      entity.setIncludeBranch(bool(body.get("includeBranch"), true));
    }
    if (body.containsKey("zeroPadWidth")) {
      entity.setZeroPadWidth(clamp(intOr(body.get("zeroPadWidth"), 4), 1, 8));
    }
    if (body.containsKey("resetEachSession")) {
      entity.setResetEachSession(bool(body.get("resetEachSession"), true));
    }
    if (body.containsKey("enabled")) {
      entity.setEnabled(bool(body.get("enabled"), true));
    }
  }

  private static SequenceKey requireKey(String wire) {
    return SequenceKey.parse(wire)
        .orElseThrow(
            () ->
                new StudentException(
                    "UNKNOWN_SEQUENCE_KEY",
                    "Unknown sequence key: " + wire
                        + ". Expected one of ENQUIRY, REGISTRATION, ADMISSION, SR, ROLL, RECEIPT."));
  }

  private static void requireAdmin() {
    TenantScope scope = TenantContext.require();
    String role = scope.roleCode() == null ? "" : scope.roleCode().trim().toUpperCase(Locale.ROOT);
    if (!ADMIN_ROLES.contains(role)) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN, "Sequence rule changes require a school admin role.");
    }
  }

  private static String scopeTier(String branch, String session) {
    if (session != null) {
      return "SESSION";
    }
    if (branch != null) {
      return "BRANCH";
    }
    return "ORG";
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }

  private static String stringOr(Object raw, String fallback) {
    if (raw == null) {
      return fallback;
    }
    String text = String.valueOf(raw).trim();
    return text.isEmpty() ? fallback : text;
  }

  private static int intOr(Object raw, int fallback) {
    if (raw instanceof Number number) {
      return number.intValue();
    }
    if (raw == null || String.valueOf(raw).isBlank()) {
      return fallback;
    }
    try {
      return Integer.parseInt(String.valueOf(raw).trim());
    } catch (NumberFormatException ex) {
      return fallback;
    }
  }

  private static boolean bool(Object raw, boolean fallback) {
    if (raw instanceof Boolean flag) {
      return flag;
    }
    if (raw == null) {
      return fallback;
    }
    return !"false".equalsIgnoreCase(String.valueOf(raw).trim());
  }

  private static int clamp(int value, int min, int max) {
    return Math.min(max, Math.max(min, value));
  }

  private static String trimSeparator(String raw) {
    if (raw == null || raw.isBlank()) {
      return "-";
    }
    String trimmed = raw.trim();
    return trimmed.length() > 3 ? trimmed.substring(0, 3) : trimmed;
  }

  private record ResolvedRule(SequenceRuleEntity entity, String tier) {}
}