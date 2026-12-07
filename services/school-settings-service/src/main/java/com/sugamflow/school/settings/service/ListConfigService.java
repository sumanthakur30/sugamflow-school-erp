package com.sugamflow.school.settings.service;

import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.model.listconfig.EffectiveListConfig;
import com.sugamflow.school.settings.model.listconfig.ListColumnDef;
import com.sugamflow.school.settings.model.listconfig.ListPageDef;
import com.sugamflow.school.settings.model.listconfig.SchoolListConfigSaveRequest;
import com.sugamflow.school.settings.persistence.entity.ListColumnRegistryEntity;
import com.sugamflow.school.settings.persistence.entity.ListPageRegistryEntity;
import com.sugamflow.school.settings.persistence.entity.ListViewConfigEntity;
import com.sugamflow.school.settings.persistence.repo.ListColumnRegistryRepository;
import com.sugamflow.school.settings.persistence.repo.ListPageRegistryRepository;
import com.sugamflow.school.settings.persistence.repo.ListViewConfigRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Page/column registry and effective list-config resolution (Phase 2).
 *
 * <p>Phase 2 resolves SYSTEM defaults + optional SCHOOL override. Campus/role/user layers land in
 * Phase 4.
 */
@Service
public class ListConfigService {

  public static final String SCOPE_SCHOOL = "SCHOOL";
  public static final String PAGE_ADMISSION_APPLICATIONS = "admission.applications";
  public static final String DENSITY_COMPACT = "COMPACT";
  public static final String DENSITY_COMFORTABLE = "COMFORTABLE";
  public static final String DENSITY_SPACIOUS = "SPACIOUS";
  private static final Set<String> DENSITIES =
      Set.of(DENSITY_COMPACT, DENSITY_COMFORTABLE, DENSITY_SPACIOUS);
  private static final Set<String> ALIGNS = Set.of("left", "center", "right");
  private static final Set<Integer> PAGE_SIZES = Set.of(10, 25, 50, 100, 200);

  private final ListPageRegistryRepository pages;
  private final ListColumnRegistryRepository columns;
  private final ListViewConfigRepository views;

  public ListConfigService(
      ListPageRegistryRepository pages,
      ListColumnRegistryRepository columns,
      ListViewConfigRepository views) {
    this.pages = pages;
    this.columns = columns;
    this.views = views;
  }

  public List<ListPageDef> listPages(String moduleKey) {
    List<ListPageRegistryEntity> rows =
        moduleKey == null || moduleKey.isBlank()
            ? pages.findByActiveTrueOrderByModuleKeyAscTitleAsc()
            : pages.findByActiveTrueAndModuleKeyOrderByTitleAsc(moduleKey.trim());
    return rows.stream().map(this::toPageSummary).collect(Collectors.toCollection(ArrayList::new));
  }

  public ListPageDef getPage(String pageKey) {
    ListPageRegistryEntity page = requirePage(pageKey);
    ListPageDef def = toPageSummary(page);
    def.setColumns(
        columns.findByPageKeyOrderByDefaultSequenceAsc(page.getPageKey()).stream()
            .map(this::toColumnFromRegistry)
            .collect(Collectors.toCollection(ArrayList::new)));
    return def;
  }

  public EffectiveListConfig effective(String pageKey, TenantScope scope) {
    ListPageRegistryEntity page = requirePage(pageKey);
    List<ListColumnRegistryEntity> catalog =
        columns.findByPageKeyOrderByDefaultSequenceAsc(page.getPageKey());

    Map<String, ListColumnDef> byKey = new LinkedHashMap<>();
    for (ListColumnRegistryEntity row : catalog) {
      ListColumnDef col = toColumnFromRegistry(row);
      byKey.put(col.getKey(), col);
    }

    String resolvedFrom = "SYSTEM";
    String sortBy = page.getDefaultSortBy();
    String sortDir = page.getDefaultSortDir() == null ? "DESC" : page.getDefaultSortDir();
    int pageSize = page.getDefaultPageSize() > 0 ? page.getDefaultPageSize() : 50;
    String density = DENSITY_COMFORTABLE;
    boolean customized = false;
    List<Map<String, Object>> filters = listFromPayload(page.getPayload(), "filters");
    List<Map<String, Object>> actions = listFromPayload(page.getPayload(), "actions");

    if (scope != null && scope.organizationId() != null && !scope.organizationId().isBlank()) {
      Optional<ListViewConfigEntity> school =
          views
              .findByOrganizationIdAndPageKeyAndScopeKindAndBranchIdIsNullAndRoleCodeIsNullAndUserIdIsNull(
                  scope.organizationId(), page.getPageKey(), SCOPE_SCHOOL);
      if (school.isPresent()) {
        applySchoolOverride(byKey, school.get());
        resolvedFrom = SCOPE_SCHOOL;
        customized = true;
        if (school.get().getSortBy() != null && !school.get().getSortBy().isBlank()) {
          sortBy = school.get().getSortBy();
        }
        if (school.get().getSortDir() != null && !school.get().getSortDir().isBlank()) {
          sortDir = school.get().getSortDir().toUpperCase(Locale.ROOT);
        }
        if (school.get().getPageSize() != null && school.get().getPageSize() > 0) {
          pageSize = school.get().getPageSize();
        }
        density = densityFromPayload(school.get().getPayload());
        if (school.get().getFilters() != null) {
          filters = school.get().getFilters();
        }
        if (school.get().getActions() != null) {
          actions = school.get().getActions();
        }
      }
    }

    // Mandatory columns always visible.
    for (ListColumnDef col : byKey.values()) {
      if (col.isMandatory()) {
        col.setVisible(true);
      }
    }

    List<ListColumnDef> ordered =
        byKey.values().stream()
            .sorted(Comparator.comparingInt(ListColumnDef::getSequence))
            .collect(Collectors.toCollection(ArrayList::new));

    EffectiveListConfig out = new EffectiveListConfig();
    out.setPageKey(page.getPageKey());
    out.setTitle(page.getTitle());
    out.setRoutePath(page.getRoutePath());
    out.setFeatureFlag(page.getFeatureFlag());
    out.setColumns(ordered);
    out.setFilters(filters);
    out.setActions(actions);
    out.setSortBy(sortBy);
    out.setSortDir(sortDir);
    out.setPageSize(pageSize);
    out.setDensity(density);
    out.setCustomized(customized);
    out.setSupportsExport(page.isSupportsExport());
    out.setResolvedFrom(resolvedFrom);
    out.setPermissions(buildPermissions(scope, page));
    return out;
  }

  /** School-scoped editor load (same as effective for Phase 3). */
  public EffectiveListConfig getSchoolConfig(String pageKey, TenantScope scope) {
    return effective(pageKey, scope);
  }

  @Transactional
  public EffectiveListConfig saveSchoolConfig(
      String pageKey, TenantScope scope, SchoolListConfigSaveRequest body) {
    requireConfigAdmin(scope);
    ListPageRegistryEntity page = requirePage(pageKey);
    String org = requireOrg(scope);
    SchoolListConfigSaveRequest req = body == null ? new SchoolListConfigSaveRequest() : body;

    ListViewConfigEntity entity =
        views
            .findByOrganizationIdAndPageKeyAndScopeKindAndBranchIdIsNullAndRoleCodeIsNullAndUserIdIsNull(
                org, page.getPageKey(), SCOPE_SCHOOL)
            .orElseGet(ListViewConfigEntity::new);
    entity.setOrganizationId(org);
    entity.setBranchId(null);
    entity.setRoleCode(null);
    entity.setUserId(null);
    entity.setPageKey(page.getPageKey());
    entity.setScopeKind(SCOPE_SCHOOL);
    entity.setColumns(sanitizeColumnOverrides(page.getPageKey(), req.getColumns()));
    entity.setSortBy(blankToNull(req.getSortBy()));
    entity.setSortDir(normalizeSortDir(req.getSortDir()));
    entity.setPageSize(normalizePageSize(req.getPageSize()));
    Map<String, Object> payload =
        entity.getPayload() == null ? new LinkedHashMap<>() : new LinkedHashMap<>(entity.getPayload());
    payload.put("density", normalizeDensity(req.getDensity()));
    entity.setPayload(payload);
    entity.setLocked(false);
    entity.setUpdatedAt(Instant.now());
    views.save(entity);
    return effective(pageKey, scope);
  }

  @Transactional
  public EffectiveListConfig resetSchoolConfig(String pageKey, TenantScope scope) {
    requireConfigAdmin(scope);
    ListPageRegistryEntity page = requirePage(pageKey);
    String org = requireOrg(scope);
    views
        .findByOrganizationIdAndPageKeyAndScopeKindAndBranchIdIsNullAndRoleCodeIsNullAndUserIdIsNull(
            org, page.getPageKey(), SCOPE_SCHOOL)
        .ifPresent(views::delete);
    return effective(pageKey, scope);
  }

  private Map<String, Object> buildPermissions(TenantScope scope, ListPageRegistryEntity page) {
    Map<String, Object> perms = new LinkedHashMap<>();
    boolean canConfigure = SchoolPermissions.canManageInstitutionSettings(scope);
    boolean canExport =
        page.isSupportsExport()
            && (SchoolPermissions.canManageInstitutionSettings(scope)
                || SchoolPermissions.canManageAdmissions(scope)
                || (scope != null && scope.hasPermission(SchoolPermissions.EXPORT_SENSITIVE_DATA)));
    perms.put("configure", canConfigure);
    perms.put("export", canExport);
    return perms;
  }

  private void applySchoolOverride(
      Map<String, ListColumnDef> byKey, ListViewConfigEntity school) {
    if (school.getColumns() == null) {
      return;
    }
    for (Map<String, Object> override : school.getColumns()) {
      if (override == null) {
        continue;
      }
      Object keyObj = override.get("key");
      if (keyObj == null) {
        continue;
      }
      String key = String.valueOf(keyObj);
      ListColumnDef col = byKey.get(key);
      if (col == null) {
        continue;
      }
      if (override.get("visible") instanceof Boolean visible) {
        if (!col.isMandatory()) {
          col.setVisible(visible);
        }
      }
      if (override.get("sequence") instanceof Number seq) {
        col.setSequence(seq.intValue());
      }
      if (override.get("label") instanceof String label && !label.isBlank()) {
        col.setLabel(label);
      }
      if (override.get("locked") instanceof Boolean locked) {
        col.setLocked(locked);
      }
      if (override.get("width") instanceof String width && !width.isBlank()) {
        col.setWidth(width.trim());
      }
      if (override.get("align") instanceof String align) {
        String normalized = align.trim().toLowerCase(Locale.ROOT);
        if (ALIGNS.contains(normalized)) {
          col.setAlign(normalized);
        }
      }
    }
  }

  private List<Map<String, Object>> sanitizeColumnOverrides(
      String pageKey, List<Map<String, Object>> raw) {
    Map<String, ListColumnRegistryEntity> catalog =
        columns.findByPageKeyOrderByDefaultSequenceAsc(pageKey).stream()
            .collect(
                Collectors.toMap(
                    ListColumnRegistryEntity::getColumnKey,
                    c -> c,
                    (a, b) -> a,
                    LinkedHashMap::new));
    List<Map<String, Object>> out = new ArrayList<>();
    if (raw == null) {
      return out;
    }
    for (Map<String, Object> row : raw) {
      if (row == null || row.get("key") == null) {
        continue;
      }
      String key = String.valueOf(row.get("key")).trim();
      ListColumnRegistryEntity def = catalog.get(key);
      if (def == null) {
        continue;
      }
      Map<String, Object> clean = new LinkedHashMap<>();
      clean.put("key", key);
      if (row.get("visible") instanceof Boolean visible) {
        clean.put("visible", def.isMandatory() || visible);
      }
      if (row.get("sequence") instanceof Number seq) {
        clean.put("sequence", seq.intValue());
      }
      if (row.get("label") instanceof String label && !label.isBlank()) {
        clean.put("label", label.trim());
      }
      if (row.get("width") instanceof String width && !width.isBlank()) {
        clean.put("width", width.trim().substring(0, Math.min(width.trim().length(), 32)));
      }
      if (row.get("align") instanceof String align) {
        String normalized = align.trim().toLowerCase(Locale.ROOT);
        if (ALIGNS.contains(normalized)) {
          clean.put("align", normalized);
        }
      }
      out.add(clean);
    }
    return out;
  }

  private static void requireConfigAdmin(TenantScope scope) {
    if (!SchoolPermissions.canManageInstitutionSettings(scope)) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN,
          "List configuration changes require an admin role or "
              + SchoolPermissions.MANAGE_INSTITUTION_SETTINGS);
    }
  }

  private static String requireOrg(TenantScope scope) {
    if (scope == null || scope.organizationId() == null || scope.organizationId().isBlank()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Organization context required");
    }
    return scope.organizationId();
  }

  private static String normalizeDensity(String density) {
    if (density == null || density.isBlank()) {
      return DENSITY_COMFORTABLE;
    }
    String upper = density.trim().toUpperCase(Locale.ROOT);
    return DENSITIES.contains(upper) ? upper : DENSITY_COMFORTABLE;
  }

  private static String densityFromPayload(Map<String, Object> payload) {
    if (payload == null || !(payload.get("density") instanceof String density)) {
      return DENSITY_COMFORTABLE;
    }
    return normalizeDensity(density);
  }

  private static String normalizeSortDir(String sortDir) {
    if (sortDir == null || sortDir.isBlank()) {
      return null;
    }
    String upper = sortDir.trim().toUpperCase(Locale.ROOT);
    return "ASC".equals(upper) || "DESC".equals(upper) ? upper : null;
  }

  private static Integer normalizePageSize(Integer pageSize) {
    if (pageSize == null || pageSize <= 0) {
      return null;
    }
    return PAGE_SIZES.contains(pageSize) ? pageSize : null;
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }

  private ListPageRegistryEntity requirePage(String pageKey) {
    return pages
        .findByPageKey(pageKey)
        .filter(ListPageRegistryEntity::isActive)
        .orElseThrow(
            () ->
                new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "Unknown list page: " + pageKey));
  }

  private ListPageDef toPageSummary(ListPageRegistryEntity page) {
    ListPageDef def = new ListPageDef();
    def.setPageKey(page.getPageKey());
    def.setModuleKey(page.getModuleKey());
    def.setRoutePath(page.getRoutePath());
    def.setTitle(page.getTitle());
    def.setFeatureFlag(page.getFeatureFlag());
    def.setDefaultSortBy(page.getDefaultSortBy());
    def.setDefaultSortDir(page.getDefaultSortDir());
    def.setDefaultPageSize(page.getDefaultPageSize());
    def.setSupportsExport(page.isSupportsExport());
    def.setActive(page.isActive());
    def.setPayload(page.getPayload() == null ? new LinkedHashMap<>() : page.getPayload());
    return def;
  }

  private ListColumnDef toColumnFromRegistry(ListColumnRegistryEntity row) {
    ListColumnDef col = new ListColumnDef();
    col.setKey(row.getColumnKey());
    col.setLabel(row.getLabelDefault());
    col.setDataType(row.getDataType());
    col.setSortable(row.isSortable());
    col.setFilterable(row.isFilterable());
    col.setSensitive(row.isSensitive());
    col.setSource(row.getSource());
    col.setFormFieldKey(row.getFormFieldKey());
    col.setVisible(row.isDefaultVisible());
    col.setSequence(row.getDefaultSequence());
    col.setMandatory(row.isMandatory());
    col.setLocked(false);
    Map<String, Object> payload =
        row.getPayload() == null ? new LinkedHashMap<>() : new LinkedHashMap<>(row.getPayload());
    col.setPayload(payload);
    Object kind = payload.get("kind");
    if (kind != null) {
      col.setKind(String.valueOf(kind));
    } else if ("FORM".equalsIgnoreCase(row.getSource())) {
      col.setKind("meta");
    }
    return col;
  }

  @SuppressWarnings("unchecked")
  private static List<Map<String, Object>> listFromPayload(
      Map<String, Object> payload, String key) {
    if (payload == null || !(payload.get(key) instanceof List<?> raw)) {
      return new ArrayList<>();
    }
    List<Map<String, Object>> out = new ArrayList<>();
    for (Object item : raw) {
      if (item instanceof Map<?, ?> map) {
        Map<String, Object> copy = new LinkedHashMap<>();
        map.forEach((k, v) -> copy.put(String.valueOf(k), v));
        out.add(copy);
      }
    }
    return out;
  }
}
