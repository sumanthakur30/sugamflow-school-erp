package com.sugamflow.school.reportbuilder.service;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.reportbuilder.integration.ConfigEngineClient;
import com.sugamflow.school.reportbuilder.persistence.entity.CertificateTypeEntity;
import com.sugamflow.school.reportbuilder.persistence.repo.CertificateTypeRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * CM-1 Certificate Types shell — thin org metadata over existing {@code report_template} layouts.
 * Does not fork designer JSON; {@code templateKey} points at report-builder templates.
 */
@Service
public class CertificateTypeService {

  public static final String STATUS_DRAFT = "DRAFT";
  public static final String STATUS_PUBLISHED = "PUBLISHED";
  public static final String STATUS_ARCHIVED = "ARCHIVED";

  private static final List<SeedSpec> SEEDS =
      List.of(
          new SeedSpec("bonafide", "Bonafide Certificate", "Academic", "bonafide", "BNF"),
          new SeedSpec(
              "character_certificate",
              "Character Certificate",
              "Academic",
              "character_certificate",
              "CHR"),
          new SeedSpec(
              "transfer_certificate",
              "Transfer Certificate",
              "Exit",
              "transfer_certificate",
              "TC"),
          new SeedSpec("id_card", "ID Card", "Identity", "id_card", "ID"),
          new SeedSpec("staff_id_card", "Staff ID Card", "Identity", "staff_id_card", "ID"));

  private final CertificateTypeRepository repo;
  private final ReportTemplateService templates;
  private final ConfigEngineClient engines;
  private final CertificateTypeThumbnailRenderer thumbnails;

  public CertificateTypeService(
      CertificateTypeRepository repo,
      ReportTemplateService templates,
      ConfigEngineClient engines,
      CertificateTypeThumbnailRenderer thumbnails) {
    this.repo = repo;
    this.templates = templates;
    this.engines = engines;
    this.thumbnails = thumbnails;
  }

  @Transactional
  public Map<String, Object> list(String q, String status, int page, int size) {
    return list(q, status, null, page, size);
  }

  /** Optional {@code category} filter (e.g. Identity for the ID Cards desk). */
  @Transactional
  public Map<String, Object> list(String q, String status, String category, int page, int size) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    String org = scope.organizationId();
    ensureSeeds(org);

    String query = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
    String statusFilter = normalizeStatusFilter(status);
    String categoryFilter = normalizeCategoryFilter(category);

    List<CertificateTypeEntity> all = repo.findByOrganizationIdOrderByUpdatedAtDesc(org);
    List<CertificateTypeEntity> filtered = new ArrayList<>();
    for (CertificateTypeEntity row : all) {
      if (statusFilter != null && !statusFilter.equalsIgnoreCase(row.getStatus())) {
        continue;
      }
      if (categoryFilter != null && !categoryFilter.equalsIgnoreCase(row.getCategory())) {
        continue;
      }
      if (!query.isEmpty() && !matchesQuery(row, query)) {
        continue;
      }
      filtered.add(row);
    }

    int pageSize = Math.min(Math.max(size, 1), 100);
    int pageIndex = Math.max(page, 0);
    int from = Math.min(pageIndex * pageSize, filtered.size());
    int to = Math.min(from + pageSize, filtered.size());
    List<Map<String, Object>> items = new ArrayList<>();
    for (CertificateTypeEntity row : filtered.subList(from, to)) {
      ensureThumbnail(org, row);
      items.add(toDto(row));
    }

    int total = filtered.size();
    int totalPages = pageSize == 0 ? 0 : (int) Math.ceil(total / (double) pageSize);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("items", items);
    out.put("total", total);
    out.put("totalElements", total);
    out.put("page", pageIndex);
    out.put("size", pageSize);
    out.put("totalPages", totalPages);
    out.put("hasNext", pageIndex + 1 < totalPages);
    out.put("featureEnabled", true);
    out.put("themes", CertificateThemeCatalog.themes());
    return out;
  }

  /** DOC-3 theme catalog for Certificate Types UI (Classic / Formal). */
  @Transactional(readOnly = true)
  public List<Map<String, Object>> listThemes() {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    return CertificateThemeCatalog.themes();
  }

  @Transactional(readOnly = true)
  public Map<String, Object> get(String typeKey) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    CertificateTypeEntity row = requireOwned(scope.organizationId(), typeKey);
    return toDto(row);
  }

  @Transactional
  public Map<String, Object> create(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    String org = scope.organizationId();
    ensureSeeds(org);

    String typeKey = normalizeKey(stringOr(body.get("typeKey"), stringOr(body.get("key"), "")));
    if (typeKey.isBlank()) {
      throw new IllegalArgumentException("typeKey is required");
    }
    if (repo.existsByOrganizationIdAndTypeKey(org, typeKey)) {
      throw new IllegalArgumentException("Certificate type already exists: " + typeKey);
    }

    String title = stringOr(body.get("title"), humanize(typeKey));
    if (title.isBlank()) {
      throw new IllegalArgumentException("title is required");
    }
    String category = stringOr(body.get("category"), "Other");
    String status = normalizeWritableStatus(stringOr(body.get("status"), STATUS_DRAFT));
    String theme = stringOr(body.get("theme"), CertificateThemeCatalog.CLASSIC);
    String templateKey =
        body.containsKey("templateKey")
            ? normalizeKey(stringOr(body.get("templateKey"), typeKey))
            : CertificateThemeCatalog.resolveTemplateKey(typeKey, theme);
    if (templateKey.isBlank()) {
      templateKey = typeKey;
    }

    String cloneFrom =
        normalizeKey(
            stringOr(
                body.get("cloneFromTemplateKey"),
                stringOr(body.get("cloneFrom"), "")));
    if (cloneFrom.isBlank() && CertificateThemeCatalog.isFormalKey(templateKey)) {
      cloneFrom = CertificateThemeCatalog.stripFormalSuffix(typeKey);
    }
    ensureTemplateExists(org, templateKey, title, cloneFrom);

    Instant now = Instant.now();
    CertificateTypeEntity row = new CertificateTypeEntity();
    row.setId(UUID.randomUUID());
    row.setOrganizationId(org);
    row.setTypeKey(typeKey);
    row.setTitle(title.trim());
    row.setCategory(category.trim().isEmpty() ? "Other" : category.trim());
    row.setStatus(status);
    row.setTemplateKey(templateKey);
    String providedThumb = blankToNull(stringOr(body.get("thumbnailBase64"), ""));
    row.setThumbnailBase64(
        providedThumb != null
            ? providedThumb
            : generateThumbnail(org, templateKey, cloneFrom));
    row.setNumberingSeriesId(blankToNull(stringOr(body.get("numberingSeriesId"), "")));
    row.setCreatedAt(now);
    row.setUpdatedAt(now);
    return toDto(repo.save(row));
  }

  @Transactional
  public Map<String, Object> update(String typeKey, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    CertificateTypeEntity row = requireOwned(scope.organizationId(), typeKey);
    if (STATUS_ARCHIVED.equalsIgnoreCase(row.getStatus())
        && body != null
        && body.get("status") == null) {
      throw new IllegalArgumentException("Archived certificate type cannot be edited; restore status first");
    }

    if (body != null) {
      if (body.containsKey("title")) {
        String title = stringOr(body.get("title"), "").trim();
        if (title.isBlank()) {
          throw new IllegalArgumentException("title is required");
        }
        row.setTitle(title);
      }
      if (body.containsKey("category")) {
        String category = stringOr(body.get("category"), "Other").trim();
        row.setCategory(category.isEmpty() ? "Other" : category);
      }
      if (body.containsKey("status")) {
        row.setStatus(normalizeWritableStatus(stringOr(body.get("status"), row.getStatus())));
      }
      if (body.containsKey("theme") && !body.containsKey("templateKey")) {
        String theme = stringOr(body.get("theme"), CertificateThemeCatalog.CLASSIC);
        String templateKey =
            CertificateThemeCatalog.resolveTemplateKey(row.getTypeKey(), theme);
        ensureTemplateExists(
            scope.organizationId(),
            templateKey,
            row.getTitle(),
            CertificateThemeCatalog.stripFormalSuffix(row.getTypeKey()));
        row.setTemplateKey(templateKey);
        String thumb = generateThumbnail(scope.organizationId(), templateKey);
        if (thumb != null) {
          row.setThumbnailBase64(thumb);
        }
      }
      if (body.containsKey("templateKey")) {
        String templateKey = normalizeKey(stringOr(body.get("templateKey"), row.getTemplateKey()));
        if (templateKey.isBlank()) {
          throw new IllegalArgumentException("templateKey is required");
        }
        ensureTemplateExists(scope.organizationId(), templateKey, row.getTitle());
        row.setTemplateKey(templateKey);
      }
      if (body.containsKey("thumbnailBase64")) {
        row.setThumbnailBase64(blankToNull(stringOr(body.get("thumbnailBase64"), "")));
      }
      if (body.containsKey("numberingSeriesId")) {
        row.setNumberingSeriesId(blankToNull(stringOr(body.get("numberingSeriesId"), "")));
      }
    }
    row.setUpdatedAt(Instant.now());
    return toDto(repo.save(row));
  }

  @Transactional
  public Map<String, Object> archive(String typeKey) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    CertificateTypeEntity row = requireOwned(scope.organizationId(), typeKey);
    row.setStatus(STATUS_ARCHIVED);
    row.setUpdatedAt(Instant.now());
    return toDto(repo.save(row));
  }

  /** Active (non-archived) types for issue pickers — used by later slices. */
  @Transactional
  public List<Map<String, Object>> listIssueable() {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    ensureSeeds(scope.organizationId());
    return repo.findByOrganizationIdOrderByUpdatedAtDesc(scope.organizationId()).stream()
        .filter(r -> STATUS_PUBLISHED.equalsIgnoreCase(r.getStatus()))
        .sorted(Comparator.comparing(CertificateTypeEntity::getTitle, String.CASE_INSENSITIVE_ORDER))
        .map(this::toDto)
        .toList();
  }

  private void ensureSeeds(String org) {
    if (repo.countByOrganizationId(org) > 0) {
      return;
    }
    Instant now = Instant.now();
    for (SeedSpec seed : SEEDS) {
      if (repo.existsByOrganizationIdAndTypeKey(org, seed.typeKey())) {
        continue;
      }
      // Touch global/org templates so designer deep-links resolve.
      templates.get(org, seed.templateKey());
      CertificateTypeEntity row = new CertificateTypeEntity();
      row.setId(UUID.randomUUID());
      row.setOrganizationId(org);
      row.setTypeKey(seed.typeKey());
      row.setTitle(seed.title());
      row.setCategory(seed.category());
      row.setStatus(STATUS_PUBLISHED);
      row.setTemplateKey(seed.templateKey());
      row.setNumberingSeriesId(seed.prefix()); // CM-3 series_key (BNF/CHR/TC/ID)
      row.setThumbnailBase64(generateThumbnail(org, seed.templateKey()));
      row.setCreatedAt(now);
      row.setUpdatedAt(now);
      repo.save(row);
    }
  }

  /** Lazy backfill for pre-IC-2 rows (and Identity clones) missing a design thumb. */
  private void ensureThumbnail(String org, CertificateTypeEntity row) {
    if (row == null || (row.getThumbnailBase64() != null && !row.getThumbnailBase64().isBlank())) {
      return;
    }
    String thumb = generateThumbnail(org, row.getTemplateKey());
    if (thumb == null) {
      return;
    }
    row.setThumbnailBase64(thumb);
    row.setUpdatedAt(Instant.now());
    repo.save(row);
  }

  private String generateThumbnail(String org, String templateKey) {
    return generateThumbnail(org, templateKey, "");
  }

  private String generateThumbnail(String org, String templateKey, String fallbackTemplateKey) {
    if (templateKey == null || templateKey.isBlank()) {
      return null;
    }
    try {
      Map<String, Object> template = templates.get(org, templateKey);
      if ((template == null || template.isEmpty())
          && fallbackTemplateKey != null
          && !fallbackTemplateKey.isBlank()) {
        template = templates.get(org, fallbackTemplateKey);
      }
      if (template == null || template.isEmpty()) {
        return null;
      }
      return thumbnails.renderBase64Png(template);
    } catch (RuntimeException ex) {
      return null;
    }
  }

  private void ensureTemplateExists(String org, String templateKey, String title) {
    ensureTemplateExists(org, templateKey, title, "");
  }

  /**
   * Ensures a report_template row exists for {@code templateKey}. When {@code cloneFrom} is set and
   * that template exists, its layout is copied (Identity ID card clones use {@code id_card}).
   */
  private void ensureTemplateExists(
      String org, String templateKey, String title, String cloneFrom) {
    Map<String, Object> existing = templates.get(org, templateKey);
    if (existing != null) {
      return;
    }
    Map<String, Object> base = null;
    if (cloneFrom != null && !cloneFrom.isBlank()) {
      base = templates.get(org, cloneFrom);
    }
    if (base == null) {
      base = templates.get(org, "certificate");
    }
    Map<String, Object> payload = new LinkedHashMap<>();
    if (base != null) {
      payload.putAll(base);
    } else {
      payload.put(
          "layout", Map.of("width", 794, "height", 1123, "units", "px", "paper", "A4"));
      payload.put(
          "elements",
          List.of(
              Map.of(
                  "type",
                  "heading",
                  "text",
                  title,
                  "x",
                  40,
                  "y",
                  60,
                  "fontSize",
                  18,
                  "width",
                  500,
                  "height",
                  28)));
    }
    payload.put("templateKey", templateKey);
    payload.put("name", title);
    payload.put("organizationId", org);
    templates.save(org, templateKey, payload);
  }

  private static String normalizeCategoryFilter(String category) {
    if (category == null || category.isBlank() || "ALL".equalsIgnoreCase(category.trim())) {
      return null;
    }
    return category.trim();
  }

  private CertificateTypeEntity requireOwned(String org, String typeKey) {
    String key = normalizeKey(typeKey);
    return repo.findByOrganizationIdAndTypeKey(org, key)
        .orElseThrow(() -> new IllegalArgumentException("Certificate type not found: " + key));
  }

  private void requireFeature(TenantScope scope) {
    if (!engines.isFeatureEnabled(scope, ReportTemplateService.FEATURE_REPORT_BUILDER)) {
      throw new IllegalStateException(
          "FEATURE_REPORT_BUILDER is off for this subscription plan.");
    }
  }

  private static boolean matchesQuery(CertificateTypeEntity row, String query) {
    return contains(row.getTitle(), query)
        || contains(row.getTypeKey(), query)
        || contains(row.getCategory(), query)
        || contains(row.getTemplateKey(), query)
        || contains(row.getStatus(), query);
  }

  private static boolean contains(String value, String query) {
    return value != null && value.toLowerCase(Locale.ROOT).contains(query);
  }

  private static String normalizeStatusFilter(String status) {
    if (status == null || status.isBlank() || "ALL".equalsIgnoreCase(status.trim())) {
      return null;
    }
    String s = status.trim().toUpperCase(Locale.ROOT);
    if (STATUS_DRAFT.equals(s) || STATUS_PUBLISHED.equals(s) || STATUS_ARCHIVED.equals(s)) {
      return s;
    }
    throw new IllegalArgumentException("status must be DRAFT, PUBLISHED, ARCHIVED, or ALL");
  }

  private static String normalizeWritableStatus(String raw) {
    String s = raw == null ? STATUS_DRAFT : raw.trim().toUpperCase(Locale.ROOT);
    if (STATUS_DRAFT.equals(s) || STATUS_PUBLISHED.equals(s) || STATUS_ARCHIVED.equals(s)) {
      return s;
    }
    throw new IllegalArgumentException("status must be DRAFT, PUBLISHED, or ARCHIVED");
  }

  private static String normalizeKey(String raw) {
    if (raw == null) {
      return "";
    }
    return raw.trim().toLowerCase(Locale.ROOT).replace(' ', '_');
  }

  private static String humanize(String key) {
    String[] parts = key.split("_");
    StringBuilder sb = new StringBuilder();
    for (String part : parts) {
      if (part.isBlank()) {
        continue;
      }
      if (sb.length() > 0) {
        sb.append(' ');
      }
      sb.append(Character.toUpperCase(part.charAt(0)));
      if (part.length() > 1) {
        sb.append(part.substring(1));
      }
    }
    return sb.toString();
  }

  private static String stringOr(Object value, String fallback) {
    if (value == null) {
      return fallback;
    }
    String s = String.valueOf(value).trim();
    return s.isEmpty() || "null".equalsIgnoreCase(s) ? fallback : s;
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value;
  }

  private Map<String, Object> toDto(CertificateTypeEntity row) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", row.getId() == null ? null : row.getId().toString());
    dto.put("organizationId", row.getOrganizationId());
    dto.put("typeKey", row.getTypeKey());
    dto.put("key", row.getTypeKey());
    dto.put("title", row.getTitle());
    dto.put("category", row.getCategory());
    dto.put("status", row.getStatus());
    dto.put("templateKey", row.getTemplateKey());
    dto.put("theme", CertificateThemeCatalog.inferTheme(row.getTemplateKey()));
    dto.put("themesSupported", !CertificateThemeCatalog.isIdentityKey(row.getTypeKey()));
    dto.put("thumbnailBase64", row.getThumbnailBase64());
    dto.put("numberingSeriesId", row.getNumberingSeriesId());
    dto.put("createdAt", row.getCreatedAt() == null ? null : row.getCreatedAt().toString());
    dto.put("updatedAt", row.getUpdatedAt() == null ? null : row.getUpdatedAt().toString());
    dto.put(
        "designerPath",
        "/admin/reports?template=" + row.getTemplateKey());
    return dto;
  }

  private record SeedSpec(
      String typeKey, String title, String category, String templateKey, String prefix) {}
}
