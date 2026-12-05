package com.sugamflow.school.student.service;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.persistence.entity.CertificateNumberSeriesCounterEntity;
import com.sugamflow.school.student.persistence.entity.CertificateNumberSeriesEntity;
import com.sugamflow.school.student.persistence.repo.CertificateNumberSeriesCounterRepository;
import com.sugamflow.school.student.persistence.repo.CertificateNumberSeriesRepository;
import com.sugamflow.school.student.web.StudentException;
import java.time.Instant;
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

/**
 * CM-3 certificate numbering series. Allocates {@code PREFIX[-SESSION]-SEQ} under a pessimistic
 * lock so concurrent issues cannot share a sequence. Historical timestamp references are untouched.
 */
@Service
public class CertificateNumberSeriesService {

  private static final Set<String> ADMIN_ROLES =
      Set.of("SHOP_OWNER", "SUPER_ADMIN", "ADMIN", "PRINCIPAL", "OWNER");

  private static final List<SeedSpec> DEFAULT_SERIES =
      List.of(
          new SeedSpec("BNF", "BNF"),
          new SeedSpec("CHR", "CHR"),
          new SeedSpec("TC", "TC"),
          new SeedSpec("ID", "ID"),
          new SeedSpec("CRT", "CRT"));

  private final CertificateNumberSeriesRepository series;
  private final CertificateNumberSeriesCounterRepository counters;

  public CertificateNumberSeriesService(
      CertificateNumberSeriesRepository series, CertificateNumberSeriesCounterRepository counters) {
    this.series = series;
    this.counters = counters;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> list() {
    TenantScope scope = TenantContext.require();
    ensureDefaults(scope.organizationId());
    List<Map<String, Object>> out = new ArrayList<>();
    for (CertificateNumberSeriesEntity row :
        series.findByOrganizationIdOrderBySeriesKeyAsc(scope.organizationId())) {
      out.add(toDto(row, scope.academicSessionId()));
    }
    return out;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> get(String seriesKey) {
    TenantScope scope = TenantContext.require();
    CertificateNumberSeriesEntity row = requireOwned(scope.organizationId(), seriesKey);
    return toDto(row, scope.academicSessionId());
  }

  @Transactional
  public Map<String, Object> upsert(String seriesKeyWire, Map<String, Object> body) {
    requireAdmin();
    TenantScope scope = TenantContext.require();
    String org = scope.organizationId();
    String seriesKey = normalizeKey(seriesKeyWire);
    if (seriesKey.isBlank()) {
      throw new StudentException("VALIDATION", "seriesKey is required");
    }

    CertificateNumberSeriesEntity row =
        series
            .findByOrganizationIdAndSeriesKey(org, seriesKey)
            .orElseGet(() -> newDefault(org, seriesKey, CertificateNumberFormat.defaultPrefix(seriesKey)));

    Map<String, Object> patch = body == null ? Map.of() : body;
    if (patch.containsKey("prefix")) {
      row.setPrefix(CertificateNumberFormat.normalizedPrefix(stringOr(patch.get("prefix"), row.getPrefix())));
    }
    if (patch.containsKey("includeSession")) {
      row.setIncludeSession(bool(patch.get("includeSession"), row.isIncludeSession()));
    }
    if (patch.containsKey("padWidth")) {
      row.setPadWidth(clamp(intOr(patch.get("padWidth"), row.getPadWidth()), 1, 8));
    }
    if (patch.containsKey("nextSeq")) {
      long next = longOr(patch.get("nextSeq"), row.getNextSeq());
      if (next < 1L) {
        throw new StudentException("VALIDATION", "nextSeq must be >= 1");
      }
      row.setNextSeq(next);
      if (row.isIncludeSession()) {
        String session = CertificateNumberFormat.sessionToken(scope.academicSessionId());
        if (!session.isBlank()) {
          CertificateNumberSeriesCounterEntity counter =
              counters
                  .findByOrganizationIdAndSeriesKeyAndAcademicSessionId(org, seriesKey, session)
                  .orElseGet(() -> newCounter(org, seriesKey, session, next));
          counter.setNextSeq(next);
          counter.setUpdatedAt(Instant.now());
          counters.save(counter);
        }
      }
    }
    row.setUpdatedAt(Instant.now());
    return toDto(series.save(row), scope.academicSessionId());
  }

  /**
   * Allocate the next reference number for a document type. Uses the org series row (created with
   * seed defaults on first use). Concurrent callers serialize on the series/counter lock.
   */
  @Transactional
  public String allocateForDocumentType(String documentType) {
    TenantScope scope = TenantContext.require();
    String seriesKey = CertificateNumberFormat.seriesKeyForDocumentType(documentType);
    return allocate(scope.organizationId(), seriesKey, scope.academicSessionId()).referenceNo();
  }

  @Transactional
  public Allocation allocate(String organizationId, String seriesKeyWire, String academicSessionId) {
    String seriesKey = normalizeKey(seriesKeyWire);
    if (seriesKey.isBlank()) {
      throw new StudentException("VALIDATION", "seriesKey is required");
    }
    ensureSeries(organizationId, seriesKey);

    CertificateNumberSeriesEntity locked =
        series
            .findForAllocation(organizationId, seriesKey)
            .orElseThrow(
                () -> new StudentException("NOT_FOUND", "Numbering series not found: " + seriesKey));

    long seq;
    Instant now = Instant.now();
    if (locked.isIncludeSession()) {
      String session = CertificateNumberFormat.sessionToken(academicSessionId);
      if (session.isBlank()) {
        session = "NONE";
      }
      String sessionKey = session;
      CertificateNumberSeriesCounterEntity counter =
          counters
              .findForAllocation(organizationId, seriesKey, sessionKey)
              .orElseGet(
                  () -> newCounter(organizationId, seriesKey, sessionKey, locked.getNextSeq()));
      seq = Math.max(1L, counter.getNextSeq());
      counter.setNextSeq(seq + 1);
      counter.setUpdatedAt(now);
      counters.save(counter);
    } else {
      seq = Math.max(1L, locked.getNextSeq());
      locked.setNextSeq(seq + 1);
    }
    locked.setUpdatedAt(now);
    series.save(locked);

    String referenceNo =
        CertificateNumberFormat.format(
            locked.getPrefix(),
            locked.isIncludeSession(),
            academicSessionId,
            seq,
            locked.getPadWidth());
    return new Allocation(seriesKey, locked.getPrefix(), seq, referenceNo);
  }

  private void ensureDefaults(String organizationId) {
    for (SeedSpec seed : DEFAULT_SERIES) {
      ensureSeries(organizationId, seed.seriesKey());
    }
  }

  private void ensureSeries(String organizationId, String seriesKey) {
    if (series.findByOrganizationIdAndSeriesKey(organizationId, seriesKey).isPresent()) {
      return;
    }
    series.save(
        newDefault(organizationId, seriesKey, CertificateNumberFormat.defaultPrefix(seriesKey)));
  }

  private CertificateNumberSeriesEntity requireOwned(String organizationId, String seriesKeyWire) {
    String seriesKey = normalizeKey(seriesKeyWire);
    ensureSeries(organizationId, seriesKey);
    return series
        .findByOrganizationIdAndSeriesKey(organizationId, seriesKey)
        .orElseThrow(() -> new StudentException("NOT_FOUND", "Numbering series not found: " + seriesKey));
  }

  private CertificateNumberSeriesEntity newDefault(String org, String seriesKey, String prefix) {
    Instant now = Instant.now();
    CertificateNumberSeriesEntity row = new CertificateNumberSeriesEntity();
    row.setId(UUID.randomUUID());
    row.setOrganizationId(org);
    row.setSeriesKey(seriesKey);
    row.setPrefix(CertificateNumberFormat.normalizedPrefix(prefix));
    row.setIncludeSession(true);
    row.setPadWidth(4);
    row.setNextSeq(1L);
    row.setCreatedAt(now);
    row.setUpdatedAt(now);
    return row;
  }

  private CertificateNumberSeriesCounterEntity newCounter(
      String org, String seriesKey, String session, long nextSeq) {
    CertificateNumberSeriesCounterEntity counter = new CertificateNumberSeriesCounterEntity();
    counter.setId(UUID.randomUUID());
    counter.setOrganizationId(org);
    counter.setSeriesKey(seriesKey);
    counter.setAcademicSessionId(session);
    counter.setNextSeq(Math.max(1L, nextSeq));
    counter.setUpdatedAt(Instant.now());
    return counter;
  }

  private Map<String, Object> toDto(CertificateNumberSeriesEntity row, String academicSessionId) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", row.getId().toString());
    dto.put("organizationId", row.getOrganizationId());
    dto.put("seriesKey", row.getSeriesKey());
    dto.put("prefix", row.getPrefix());
    dto.put("includeSession", row.isIncludeSession());
    dto.put("padWidth", row.getPadWidth());
    long effectiveNext = row.getNextSeq();
    if (row.isIncludeSession()) {
      String session = CertificateNumberFormat.sessionToken(academicSessionId);
      if (!session.isBlank()) {
        effectiveNext =
            counters
                .findByOrganizationIdAndSeriesKeyAndAcademicSessionId(
                    row.getOrganizationId(), row.getSeriesKey(), session)
                .map(CertificateNumberSeriesCounterEntity::getNextSeq)
                .orElse(row.getNextSeq());
      }
    }
    dto.put("nextSeq", effectiveNext);
    dto.put(
        "sample",
        CertificateNumberFormat.format(
            row.getPrefix(),
            row.isIncludeSession(),
            academicSessionId,
            effectiveNext,
            row.getPadWidth()));
    dto.put("createdAt", row.getCreatedAt().toString());
    dto.put("updatedAt", row.getUpdatedAt().toString());
    return dto;
  }

  private static void requireAdmin() {
    TenantScope scope = TenantContext.require();
    String role = scope.roleCode() == null ? "" : scope.roleCode().trim().toUpperCase(Locale.ROOT);
    if (!ADMIN_ROLES.contains(role)) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN, "Certificate numbering changes require a school admin role.");
    }
  }

  private static String normalizeKey(String raw) {
    if (raw == null) {
      return "";
    }
    return raw.trim().toUpperCase(Locale.ROOT).replace(' ', '_');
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

  private static long longOr(Object raw, long fallback) {
    if (raw instanceof Number number) {
      return number.longValue();
    }
    if (raw == null || String.valueOf(raw).isBlank()) {
      return fallback;
    }
    try {
      return Long.parseLong(String.valueOf(raw).trim());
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
    String text = String.valueOf(raw).trim();
    if (text.isEmpty()) {
      return fallback;
    }
    return !"false".equalsIgnoreCase(text) && !"0".equals(text);
  }

  private static int clamp(int value, int min, int max) {
    return Math.min(max, Math.max(min, value));
  }

  public record Allocation(String seriesKey, String prefix, long sequence, String referenceNo) {}

  private record SeedSpec(String seriesKey, String prefix) {}
}
