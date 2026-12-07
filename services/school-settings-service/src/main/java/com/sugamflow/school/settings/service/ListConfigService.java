package com.sugamflow.school.settings.service;

import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.integration.AuditClient;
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
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Page/column registry and effective list-config resolution.
 *
 * <p>Phase 4 resolves SYSTEM → SCHOOL → CAMPUS → ROLE → USER (most specific wins for unlocked
 * prefs). Mandatory columns and permissions always win; locked columns/views block lower scopes.
 */
@Service
public class ListConfigService {

  public static final String SCOPE_SYSTEM = "SYSTEM";
  public static final String SCOPE_SCHOOL = "SCHOOL";
  public static final String SCOPE_CAMPUS = "CAMPUS";
  public static final String SCOPE_ROLE = "ROLE";
  public static final String SCOPE_USER = "USER";
  public static final String PAGE_ADMISSION_APPLICATIONS = "admission.applications";
  public static final String PAGE_STUDENTS_DIRECTORY = "students.directory";
  public static final String PAGE_STAFF_DIRECTORY = "staff.directory";
  public static final String PAGE_ADMISSION_LEADS = "admission.leads";
  public static final String PAGE_STUDENTS_MASTER = "students.master";
  public static final String PAGE_ATTENDANCE_RECORDS = "attendance.records";
  public static final String ENTITY_LIST_VIEW_CONFIG = "LIST_VIEW_CONFIG";
  public static final String DENSITY_COMPACT = "COMPACT";
  public static final String DENSITY_COMFORTABLE = "COMFORTABLE";
  public static final String DENSITY_SPACIOUS = "SPACIOUS";
  private static final Set<String> DENSITIES =
      Set.of(DENSITY_COMPACT, DENSITY_COMFORTABLE, DENSITY_SPACIOUS);
  private static final Set<String> ALIGNS = Set.of("left", "center", "right");
  /** Includes 20 for Leads/Inquiry desk default page size. */
  private static final Set<Integer> PAGE_SIZES = Set.of(10, 20, 25, 50, 100, 200);
  private static final Set<String> ADMIN_SCOPES = Set.of(SCOPE_SCHOOL, SCOPE_CAMPUS, SCOPE_ROLE);
  private static final Set<String> ACTION_NEEDS_ADMISSIONS =
      Set.of("edit", "print", "download", "export");

  private final ListPageRegistryRepository pages;
  private final ListColumnRegistryRepository columns;
  private final ListViewConfigRepository views;
  private final AuditClient auditClient;

  public ListConfigService(
      ListPageRegistryRepository pages,
      ListColumnRegistryRepository columns,
      ListViewConfigRepository views,
      AuditClient auditClient) {
    this.pages = pages;
    this.columns = columns;
    this.views = views;
    this.auditClient = auditClient;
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

  /** Full inheritance for the caller's tenant / branch / role / user. */
  public EffectiveListConfig effective(String pageKey, TenantScope scope) {
    return resolve(pageKey, scope, SCOPE_USER, null, null, true);
  }

  /** Editor load for SCHOOL / CAMPUS / ROLE (stops chain at edit scope). */
  public EffectiveListConfig getScopedConfig(
      String pageKey, TenantScope scope, String scopeKind, String branchId, String roleCode) {
    String kind = normalizeAdminScope(scopeKind);
    String branch = SCOPE_CAMPUS.equals(kind) ? requireBranch(scope, branchId) : null;
    String role = SCOPE_ROLE.equals(kind) ? requireRoleCode(scope, roleCode) : null;
    EffectiveListConfig out = resolve(pageKey, scope, kind, branch, role, false);
    out.setEditScope(kind);
    out.setEditBranchId(branch);
    out.setEditRoleCode(role);
    return out;
  }

  @Transactional
  public EffectiveListConfig saveScopedConfig(
      String pageKey,
      TenantScope scope,
      String scopeKind,
      String branchId,
      String roleCode,
      SchoolListConfigSaveRequest body) {
    requireConfigAdmin(scope);
    ListPageRegistryEntity page = requirePage(pageKey);
    String org = requireOrg(scope);
    String kind = normalizeAdminScope(scopeKind);
    String branch = SCOPE_CAMPUS.equals(kind) ? requireBranch(scope, branchId) : null;
    String role = SCOPE_ROLE.equals(kind) ? requireRoleCode(scope, roleCode) : null;
    SchoolListConfigSaveRequest req = body == null ? new SchoolListConfigSaveRequest() : body;

    // Parent merge for lock enforcement while sanitizing.
    EffectiveListConfig parents =
        resolve(pageKey, scope, parentScope(kind), branch, role, false);

    Optional<ListViewConfigEntity> existing = findScoped(org, page.getPageKey(), kind, branch, role);
    Map<String, Object> oldSnapshot = existing.map(this::snapshotOverride).orElse(null);
    ListViewConfigEntity entity = existing.orElseGet(ListViewConfigEntity::new);
    entity.setOrganizationId(org);
    entity.setBranchId(branch);
    entity.setRoleCode(role);
    entity.setUserId(null);
    entity.setPageKey(page.getPageKey());
    entity.setScopeKind(kind);
    entity.setColumns(
        sanitizeColumnOverrides(page.getPageKey(), req.getColumns(), parents, true));
    entity.setSortBy(blankToNull(req.getSortBy()));
    entity.setSortDir(normalizeSortDir(req.getSortDir()));
    entity.setPageSize(normalizePageSize(req.getPageSize()));
    Map<String, Object> payload =
        entity.getPayload() == null ? new LinkedHashMap<>() : new LinkedHashMap<>(entity.getPayload());
    payload.put("density", normalizeDensity(req.getDensity()));
    entity.setPayload(payload);
    entity.setLocked(Boolean.TRUE.equals(req.getLocked()));
    entity.setUpdatedAt(Instant.now());
    views.save(entity);
    auditClient.recordChange(
        ENTITY_LIST_VIEW_CONFIG,
        auditEntityKey(page.getPageKey(), kind, branch, role),
        oldSnapshot,
        snapshotOverride(entity),
        "List table config saved (" + kind + ")");
    return getScopedConfig(pageKey, scope, kind, branch, role);
  }

  @Transactional
  public EffectiveListConfig resetScopedConfig(
      String pageKey, TenantScope scope, String scopeKind, String branchId, String roleCode) {
    requireConfigAdmin(scope);
    ListPageRegistryEntity page = requirePage(pageKey);
    String org = requireOrg(scope);
    String kind = normalizeAdminScope(scopeKind);
    String branch = SCOPE_CAMPUS.equals(kind) ? requireBranch(scope, branchId) : null;
    String role = SCOPE_ROLE.equals(kind) ? requireRoleCode(scope, roleCode) : null;
    Optional<ListViewConfigEntity> existing = findScoped(org, page.getPageKey(), kind, branch, role);
    Map<String, Object> oldSnapshot = existing.map(this::snapshotOverride).orElse(null);
    existing.ifPresent(views::delete);
    if (oldSnapshot != null) {
      Map<String, Object> cleared = new LinkedHashMap<>();
      cleared.put("cleared", true);
      cleared.put("pageKey", page.getPageKey());
      cleared.put("scopeKind", kind);
      auditClient.recordChange(
          ENTITY_LIST_VIEW_CONFIG,
          auditEntityKey(page.getPageKey(), kind, branch, role),
          oldSnapshot,
          cleared,
          "List table config reset to inheritance (" + kind + ")");
    }
    return getScopedConfig(pageKey, scope, kind, branch, role);
  }

  /** Stable audit key: {@code pageKey|SCOPE|branchOr-|roleOr-}. */
  public static String auditEntityKey(
      String pageKey, String scopeKind, String branchId, String roleCode) {
    return String.join(
        "|",
        pageKey == null ? "" : pageKey,
        scopeKind == null ? SCOPE_SCHOOL : scopeKind,
        branchId == null || branchId.isBlank() ? "-" : branchId,
        roleCode == null || roleCode.isBlank() ? "-" : roleCode);
  }

  private Map<String, Object> snapshotOverride(ListViewConfigEntity entity) {
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("pageKey", entity.getPageKey());
    out.put("scopeKind", entity.getScopeKind());
    out.put("branchId", entity.getBranchId());
    out.put("roleCode", entity.getRoleCode());
    out.put("columns", entity.getColumns() == null ? List.of() : entity.getColumns());
    out.put("sortBy", entity.getSortBy());
    out.put("sortDir", entity.getSortDir());
    out.put("pageSize", entity.getPageSize());
    out.put("locked", entity.isLocked());
    out.put(
        "density",
        densityFromPayload(entity.getPayload() == null ? Map.of() : entity.getPayload()));
    return out;
  }

  /** School-scoped editor load (Phase 3 compatibility). */
  public EffectiveListConfig getSchoolConfig(String pageKey, TenantScope scope) {
    return getScopedConfig(pageKey, scope, SCOPE_SCHOOL, null, null);
  }

  @Transactional
  public EffectiveListConfig saveSchoolConfig(
      String pageKey, TenantScope scope, SchoolListConfigSaveRequest body) {
    return saveScopedConfig(pageKey, scope, SCOPE_SCHOOL, null, null, body);
  }

  @Transactional
  public EffectiveListConfig resetSchoolConfig(String pageKey, TenantScope scope) {
    return resetScopedConfig(pageKey, scope, SCOPE_SCHOOL, null, null);
  }

  /** User prefs for non-locked fields (thin USER layer). Saved views are Phase 7. */
  public EffectiveListConfig getUserConfig(String pageKey, TenantScope scope) {
    EffectiveListConfig out = effective(pageKey, scope);
    out.setEditScope(SCOPE_USER);
    return out;
  }

  @Transactional
  public EffectiveListConfig saveUserConfig(
      String pageKey, TenantScope scope, SchoolListConfigSaveRequest body) {
    requireSignedIn(scope);
    ListPageRegistryEntity page = requirePage(pageKey);
    String org = requireOrg(scope);
    String userId = requireUser(scope);
    SchoolListConfigSaveRequest req = body == null ? new SchoolListConfigSaveRequest() : body;

    EffectiveListConfig parents =
        resolve(pageKey, scope, SCOPE_ROLE, null, null, false);

    ListViewConfigEntity entity =
        findScoped(org, page.getPageKey(), SCOPE_USER, null, null, userId)
            .orElseGet(ListViewConfigEntity::new);
    entity.setOrganizationId(org);
    entity.setBranchId(null);
    entity.setRoleCode(null);
    entity.setUserId(userId);
    entity.setPageKey(page.getPageKey());
    entity.setScopeKind(SCOPE_USER);
    entity.setColumns(
        sanitizeColumnOverrides(page.getPageKey(), req.getColumns(), parents, false));
    if (!parents.isViewLocked()) {
      entity.setSortBy(blankToNull(req.getSortBy()));
      entity.setSortDir(normalizeSortDir(req.getSortDir()));
      entity.setPageSize(normalizePageSize(req.getPageSize()));
      Map<String, Object> payload = new LinkedHashMap<>();
      payload.put("density", normalizeDensity(req.getDensity()));
      entity.setPayload(payload);
    }
    entity.setLocked(false);
    entity.setUpdatedAt(Instant.now());
    views.save(entity);
    return getUserConfig(pageKey, scope);
  }

  @Transactional
  public EffectiveListConfig resetUserConfig(String pageKey, TenantScope scope) {
    requireSignedIn(scope);
    ListPageRegistryEntity page = requirePage(pageKey);
    String org = requireOrg(scope);
    String userId = requireUser(scope);
    findScoped(org, page.getPageKey(), SCOPE_USER, null, null, userId).ifPresent(views::delete);
    return getUserConfig(pageKey, scope);
  }

  private EffectiveListConfig resolve(
      String pageKey,
      TenantScope scope,
      String stopAtScope,
      String campusBranchOverride,
      String roleOverride,
      boolean includeUser) {
    ListPageRegistryEntity page = requirePage(pageKey);
    List<ListColumnRegistryEntity> catalog =
        columns.findByPageKeyOrderByDefaultSequenceAsc(page.getPageKey());

    Map<String, ListColumnDef> byKey = new LinkedHashMap<>();
    for (ListColumnRegistryEntity row : catalog) {
      ListColumnDef col = toColumnFromRegistry(row);
      col.setInheritedFrom(SCOPE_SYSTEM);
      byKey.put(col.getKey(), col);
    }

    String sortBy = page.getDefaultSortBy();
    String sortDir = page.getDefaultSortDir() == null ? "DESC" : page.getDefaultSortDir();
    int pageSize = page.getDefaultPageSize() > 0 ? page.getDefaultPageSize() : 50;
    String density = DENSITY_COMFORTABLE;
    boolean customized = false;
    boolean viewLocked = false;
    List<Map<String, Object>> filters = listFromPayload(page.getPayload(), "filters");
    List<Map<String, Object>> actions = listFromPayload(page.getPayload(), "actions");
    List<String> chain = new ArrayList<>();
    chain.add(SCOPE_SYSTEM);
    String resolvedFrom = SCOPE_SYSTEM;

    if (scope != null && scope.organizationId() != null && !scope.organizationId().isBlank()) {
      List<ListViewConfigEntity> all =
          views.findByOrganizationIdAndPageKey(scope.organizationId(), page.getPageKey());

      String campusBranch =
          campusBranchOverride != null && !campusBranchOverride.isBlank()
              ? campusBranchOverride
              : scope.branchId();
      String roleCode =
          roleOverride != null && !roleOverride.isBlank()
              ? SchoolPermissions.normalizeRole(roleOverride)
              : SchoolPermissions.normalizeRole(scope.roleCode());

      List<LayerPick> layers = new ArrayList<>();
      findLayer(all, SCOPE_SCHOOL, null, null, null).ifPresent(e -> layers.add(new LayerPick(SCOPE_SCHOOL, e)));
      if (shouldApply(SCOPE_CAMPUS, stopAtScope)
          && campusBranch != null
          && !campusBranch.isBlank()) {
        findLayer(all, SCOPE_CAMPUS, campusBranch, null, null)
            .ifPresent(e -> layers.add(new LayerPick(SCOPE_CAMPUS, e)));
      }
      if (shouldApply(SCOPE_ROLE, stopAtScope) && roleCode != null && !roleCode.isBlank()) {
        findLayer(all, SCOPE_ROLE, null, roleCode, null)
            .ifPresent(e -> layers.add(new LayerPick(SCOPE_ROLE, e)));
      }
      if (includeUser
          && shouldApply(SCOPE_USER, stopAtScope)
          && scope.userId() != null
          && !scope.userId().isBlank()) {
        findLayer(all, SCOPE_USER, null, null, scope.userId())
            .ifPresent(e -> layers.add(new LayerPick(SCOPE_USER, e)));
      }

      for (LayerPick layer : layers) {
        if (viewLocked && !SCOPE_SCHOOL.equals(layer.kind())) {
          // A locked parent view blocks more-specific layers entirely.
          continue;
        }
        boolean isUserLayer = SCOPE_USER.equals(layer.kind());
        applyColumnOverrides(byKey, layer.entity(), layer.kind(), isUserLayer);
        if (!(isUserLayer && viewLocked)) {
          if (layer.entity().getSortBy() != null && !layer.entity().getSortBy().isBlank()) {
            sortBy = layer.entity().getSortBy();
          }
          if (layer.entity().getSortDir() != null && !layer.entity().getSortDir().isBlank()) {
            sortDir = layer.entity().getSortDir().toUpperCase(Locale.ROOT);
          }
          if (layer.entity().getPageSize() != null && layer.entity().getPageSize() > 0) {
            pageSize = layer.entity().getPageSize();
          }
          if (layer.entity().getPayload() != null && layer.entity().getPayload().get("density") != null) {
            density = densityFromPayload(layer.entity().getPayload());
          }
          if (layer.entity().getFilters() != null) {
            filters = layer.entity().getFilters();
          }
          if (layer.entity().getActions() != null) {
            actions = mergeActions(actions, layer.entity().getActions(), isUserLayer);
          }
        }
        if (layer.entity().isLocked() && !isUserLayer) {
          viewLocked = true;
        }
        chain.add(layer.kind());
        resolvedFrom = layer.kind();
        customized = true;
      }
    }

    // Mandatory columns always visible.
    for (ListColumnDef col : byKey.values()) {
      if (col.isMandatory()) {
        col.setVisible(true);
      }
    }

    actions = applyActionPermissions(actions, scope, page);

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
    out.setViewLocked(viewLocked);
    out.setSupportsExport(page.isSupportsExport());
    out.setResolvedFrom(resolvedFrom);
    out.setInheritanceChain(chain);
    out.setPermissions(buildPermissions(scope, page));
    return out;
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

  private void applyColumnOverrides(
      Map<String, ListColumnDef> byKey,
      ListViewConfigEntity layer,
      String scopeKind,
      boolean userLayer) {
    if (layer.getColumns() == null) {
      return;
    }
    for (Map<String, Object> override : layer.getColumns()) {
      if (override == null || override.get("key") == null) {
        continue;
      }
      String key = String.valueOf(override.get("key"));
      ListColumnDef col = byKey.get(key);
      if (col == null) {
        continue;
      }
      boolean alreadyLocked = col.isLocked();
      if (userLayer && alreadyLocked) {
        continue;
      }
      if (!alreadyLocked || !userLayer) {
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
        if (override.get("width") instanceof String width && !width.isBlank()) {
          col.setWidth(width.trim());
        }
        if (override.get("align") instanceof String align) {
          String normalized = align.trim().toLowerCase(Locale.ROOT);
          if (ALIGNS.contains(normalized)) {
            col.setAlign(normalized);
          }
        }
        col.setInheritedFrom(scopeKind);
      }
      if (!userLayer && override.get("locked") instanceof Boolean locked && locked) {
        col.setLocked(true);
        col.setLockedBy(scopeKind);
      }
    }
  }

  private List<Map<String, Object>> mergeActions(
      List<Map<String, Object>> base, List<Map<String, Object>> overlay, boolean userLayer) {
    if (overlay == null) {
      return base;
    }
    Map<String, Map<String, Object>> byKey = new LinkedHashMap<>();
    for (Map<String, Object> row : base) {
      if (row != null && row.get("key") != null) {
        byKey.put(String.valueOf(row.get("key")), new LinkedHashMap<>(row));
      }
    }
    for (Map<String, Object> row : overlay) {
      if (row == null || row.get("key") == null) {
        continue;
      }
      String key = String.valueOf(row.get("key"));
      Map<String, Object> existing = byKey.getOrDefault(key, new LinkedHashMap<>());
      boolean locked = Boolean.TRUE.equals(existing.get("locked"));
      if (userLayer && locked) {
        continue;
      }
      existing.put("key", key);
      if (row.get("visible") instanceof Boolean visible) {
        existing.put("visible", visible);
      }
      if (!userLayer && row.get("locked") instanceof Boolean actionLocked) {
        existing.put("locked", actionLocked);
      }
      byKey.put(key, existing);
    }
    return new ArrayList<>(byKey.values());
  }

  private List<Map<String, Object>> applyActionPermissions(
      List<Map<String, Object>> actions, TenantScope scope, ListPageRegistryEntity page) {
    boolean canAdmit = SchoolPermissions.canManageAdmissions(scope);
    boolean canExport =
        page.isSupportsExport()
            && (SchoolPermissions.canManageInstitutionSettings(scope)
                || canAdmit
                || (scope != null && scope.hasPermission(SchoolPermissions.EXPORT_SENSITIVE_DATA)));
    List<Map<String, Object>> out = new ArrayList<>();
    for (Map<String, Object> row : actions) {
      if (row == null) {
        continue;
      }
      Map<String, Object> copy = new LinkedHashMap<>(row);
      String key = copy.get("key") == null ? "" : String.valueOf(copy.get("key")).toLowerCase(Locale.ROOT);
      if (ACTION_NEEDS_ADMISSIONS.contains(key) && !canAdmit) {
        copy.put("visible", false);
      }
      if ("export".equals(key) && !canExport) {
        copy.put("visible", false);
      }
      out.add(copy);
    }
    return out;
  }

  private List<Map<String, Object>> sanitizeColumnOverrides(
      String pageKey,
      List<Map<String, Object>> raw,
      EffectiveListConfig parents,
      boolean allowLock) {
    Map<String, ListColumnRegistryEntity> catalog =
        columns.findByPageKeyOrderByDefaultSequenceAsc(pageKey).stream()
            .collect(
                Collectors.toMap(
                    ListColumnRegistryEntity::getColumnKey,
                    c -> c,
                    (a, b) -> a,
                    LinkedHashMap::new));
    Map<String, ListColumnDef> parentCols =
        parents.getColumns().stream()
            .collect(
                Collectors.toMap(ListColumnDef::getKey, c -> c, (a, b) -> a, LinkedHashMap::new));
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
      ListColumnDef parent = parentCols.get(key);
      boolean parentLocked = parent != null && parent.isLocked();
      // Parent-locked columns are owned by the locking scope; child scopes cannot rewrite them.
      if (parentLocked) {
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
      if (allowLock && row.get("locked") instanceof Boolean locked) {
        clean.put("locked", locked);
      }
      out.add(clean);
    }
    return out;
  }

  private Optional<ListViewConfigEntity> findScoped(
      String org, String pageKey, String scopeKind, String branchId, String roleCode) {
    return findScoped(org, pageKey, scopeKind, branchId, roleCode, null);
  }

  private Optional<ListViewConfigEntity> findScoped(
      String org,
      String pageKey,
      String scopeKind,
      String branchId,
      String roleCode,
      String userId) {
    return findLayer(
        views.findByOrganizationIdAndPageKey(org, pageKey),
        scopeKind,
        branchId,
        roleCode,
        userId);
  }

  private static Optional<ListViewConfigEntity> findLayer(
      List<ListViewConfigEntity> all,
      String scopeKind,
      String branchId,
      String roleCode,
      String userId) {
    return all.stream()
        .filter(e -> scopeKind.equalsIgnoreCase(e.getScopeKind()))
        .filter(e -> Objects.equals(nullIfBlank(e.getBranchId()), nullIfBlank(branchId)))
        .filter(
            e ->
                Objects.equals(
                    nullIfBlank(e.getRoleCode()) == null
                        ? null
                        : SchoolPermissions.normalizeRole(e.getRoleCode()),
                    nullIfBlank(roleCode) == null
                        ? null
                        : SchoolPermissions.normalizeRole(roleCode)))
        .filter(e -> Objects.equals(nullIfBlank(e.getUserId()), nullIfBlank(userId)))
        .findFirst();
  }

  private static String nullIfBlank(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }

  private static boolean shouldApply(String layer, String stopAt) {
    int layerRank = scopeRank(layer);
    int stopRank = scopeRank(stopAt);
    return layerRank <= stopRank;
  }

  private static int scopeRank(String scope) {
    if (scope == null) {
      return 0;
    }
    return switch (scope.toUpperCase(Locale.ROOT)) {
      case SCOPE_SYSTEM -> 0;
      case SCOPE_SCHOOL -> 1;
      case SCOPE_CAMPUS -> 2;
      case SCOPE_ROLE -> 3;
      case SCOPE_USER -> 4;
      default -> 0;
    };
  }

  private static String parentScope(String scope) {
    return switch (scope) {
      case SCOPE_CAMPUS -> SCOPE_SCHOOL;
      case SCOPE_ROLE -> SCOPE_CAMPUS;
      case SCOPE_USER -> SCOPE_ROLE;
      default -> SCOPE_SYSTEM;
    };
  }

  private static String normalizeAdminScope(String scopeKind) {
    String kind =
        scopeKind == null || scopeKind.isBlank()
            ? SCOPE_SCHOOL
            : scopeKind.trim().toUpperCase(Locale.ROOT);
    if (!ADMIN_SCOPES.contains(kind)) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "scope must be SCHOOL, CAMPUS, or ROLE");
    }
    return kind;
  }

  private static void requireConfigAdmin(TenantScope scope) {
    if (!SchoolPermissions.canManageInstitutionSettings(scope)) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN,
          "List configuration changes require an admin role or "
              + SchoolPermissions.MANAGE_INSTITUTION_SETTINGS);
    }
  }

  private static void requireSignedIn(TenantScope scope) {
    if (scope == null || scope.userId() == null || scope.userId().isBlank()) {
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Signed-in user required");
    }
  }

  private static String requireOrg(TenantScope scope) {
    if (scope == null || scope.organizationId() == null || scope.organizationId().isBlank()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Organization context required");
    }
    return scope.organizationId();
  }

  private static String requireUser(TenantScope scope) {
    requireSignedIn(scope);
    return scope.userId();
  }

  private static String requireBranch(TenantScope scope, String branchId) {
    String branch =
        branchId != null && !branchId.isBlank()
            ? branchId.trim()
            : (scope == null ? null : scope.branchId());
    if (branch == null || branch.isBlank()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "branchId required for CAMPUS scope");
    }
    return branch;
  }

  private static String requireRoleCode(TenantScope scope, String roleCode) {
    String role =
        roleCode != null && !roleCode.isBlank()
            ? roleCode
            : (scope == null ? null : scope.roleCode());
    if (role == null || role.isBlank()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "roleCode required for ROLE scope");
    }
    return SchoolPermissions.normalizeRole(role);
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

  private record LayerPick(String kind, ListViewConfigEntity entity) {}
}
