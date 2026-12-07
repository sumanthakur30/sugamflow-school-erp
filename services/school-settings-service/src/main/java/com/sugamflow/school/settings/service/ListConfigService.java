package com.sugamflow.school.settings.service;

import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.model.listconfig.EffectiveListConfig;
import com.sugamflow.school.settings.model.listconfig.ListColumnDef;
import com.sugamflow.school.settings.model.listconfig.ListPageDef;
import com.sugamflow.school.settings.persistence.entity.ListColumnRegistryEntity;
import com.sugamflow.school.settings.persistence.entity.ListPageRegistryEntity;
import com.sugamflow.school.settings.persistence.entity.ListViewConfigEntity;
import com.sugamflow.school.settings.persistence.repo.ListColumnRegistryRepository;
import com.sugamflow.school.settings.persistence.repo.ListPageRegistryRepository;
import com.sugamflow.school.settings.persistence.repo.ListViewConfigRepository;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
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
        if (school.get().getSortBy() != null && !school.get().getSortBy().isBlank()) {
          sortBy = school.get().getSortBy();
        }
        if (school.get().getSortDir() != null && !school.get().getSortDir().isBlank()) {
          sortDir = school.get().getSortDir().toUpperCase(Locale.ROOT);
        }
        if (school.get().getPageSize() != null && school.get().getPageSize() > 0) {
          pageSize = school.get().getPageSize();
        }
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
    out.setSupportsExport(page.isSupportsExport());
    out.setResolvedFrom(resolvedFrom);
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
    }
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
