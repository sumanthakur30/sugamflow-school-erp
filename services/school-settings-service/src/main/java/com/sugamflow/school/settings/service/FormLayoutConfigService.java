package com.sugamflow.school.settings.service;

import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.integration.AuditClient;
import com.sugamflow.school.settings.model.formlayout.EffectiveFormLayout;
import com.sugamflow.school.settings.model.formlayout.FormLayoutDef;
import com.sugamflow.school.settings.model.formlayout.FormTabDef;
import com.sugamflow.school.settings.model.formlayout.SchoolFormLayoutSaveRequest;
import com.sugamflow.school.settings.persistence.entity.FormLayoutConfigEntity;
import com.sugamflow.school.settings.persistence.entity.FormLayoutRegistryEntity;
import com.sugamflow.school.settings.persistence.entity.FormTabRegistryEntity;
import com.sugamflow.school.settings.persistence.repo.FormLayoutConfigRepository;
import com.sugamflow.school.settings.persistence.repo.FormLayoutRegistryRepository;
import com.sugamflow.school.settings.persistence.repo.FormTabRegistryRepository;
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
 * Form layout registry, inheritance resolve, and scoped editors.
 *
 * <p>Phase 4 resolves SYSTEM → SCHOOL → CAMPUS → ROLE → USER (most specific wins for unlocked
 * prefs). Mandatory tabs and permissions always win; locked tabs/views block lower scopes.
 */
@Service
public class FormLayoutConfigService {

  public static final String SCOPE_SYSTEM = "SYSTEM";
  public static final String SCOPE_SCHOOL = "SCHOOL";
  public static final String SCOPE_CAMPUS = "CAMPUS";
  public static final String SCOPE_ROLE = "ROLE";
  public static final String SCOPE_USER = "USER";
  public static final String FORM_STUDENTS_ADMIT = "students.admit";
  public static final String FORM_ADMISSION_APPLICATION = "admission_form";
  public static final String FORM_STUDENT_MASTER = "student_master";
  public static final String LAYOUT_SINGLE = "SINGLE";
  public static final String LAYOUT_TABS = "TABS";
  public static final String LAYOUT_WIZARD = "WIZARD_STEPS";
  public static final String ENTITY_FORM_LAYOUT_CONFIG = "FORM_LAYOUT_CONFIG";
  private static final Set<String> LAYOUT_MODES =
      Set.of(LAYOUT_SINGLE, LAYOUT_TABS, LAYOUT_WIZARD);
  private static final Set<String> ADMIN_SCOPES = Set.of(SCOPE_SCHOOL, SCOPE_CAMPUS, SCOPE_ROLE);

  private final FormLayoutRegistryRepository forms;
  private final FormTabRegistryRepository tabs;
  private final FormLayoutConfigRepository configs;
  private final AuditClient auditClient;

  public FormLayoutConfigService(
      FormLayoutRegistryRepository forms,
      FormTabRegistryRepository tabs,
      FormLayoutConfigRepository configs,
      AuditClient auditClient) {
    this.forms = forms;
    this.tabs = tabs;
    this.configs = configs;
    this.auditClient = auditClient;
  }

  public List<FormLayoutDef> listForms(String moduleKey) {
    List<FormLayoutRegistryEntity> rows =
        moduleKey == null || moduleKey.isBlank()
            ? forms.findByActiveTrueOrderByModuleKeyAscTitleAsc()
            : forms.findByActiveTrueAndModuleKeyOrderByTitleAsc(moduleKey.trim());
    return rows.stream().map(this::toFormSummary).collect(Collectors.toCollection(ArrayList::new));
  }

  public FormLayoutDef getForm(String formKey) {
    FormLayoutRegistryEntity form = requireForm(formKey);
    FormLayoutDef def = toFormSummary(form);
    def.setTabs(
        tabs.findByFormKeyOrderByDefaultSequenceAsc(form.getFormKey()).stream()
            .map(this::toTabFromRegistry)
            .collect(Collectors.toCollection(ArrayList::new)));
    return def;
  }

  /** Full inheritance for the caller's tenant / branch / role / user. */
  public EffectiveFormLayout effective(String formKey, TenantScope scope) {
    return resolve(formKey, scope, SCOPE_USER, null, null, true);
  }

  /** Editor load for SCHOOL / CAMPUS / ROLE (stops chain at edit scope). */
  public EffectiveFormLayout getScopedConfig(
      String formKey, TenantScope scope, String scopeKind, String branchId, String roleCode) {
    String kind = normalizeAdminScope(scopeKind);
    String branch = SCOPE_CAMPUS.equals(kind) ? requireBranch(scope, branchId) : null;
    String role = SCOPE_ROLE.equals(kind) ? requireRoleCode(scope, roleCode) : null;
    EffectiveFormLayout out = resolve(formKey, scope, kind, branch, role, false);
    out.setEditScope(kind);
    out.setEditBranchId(branch);
    out.setEditRoleCode(role);
    return out;
  }

  @Transactional
  public EffectiveFormLayout saveScopedConfig(
      String formKey,
      TenantScope scope,
      String scopeKind,
      String branchId,
      String roleCode,
      SchoolFormLayoutSaveRequest body) {
    requireConfigAdmin(scope);
    FormLayoutRegistryEntity form = requireForm(formKey);
    String org = requireOrg(scope);
    String kind = normalizeAdminScope(scopeKind);
    String branch = SCOPE_CAMPUS.equals(kind) ? requireBranch(scope, branchId) : null;
    String role = SCOPE_ROLE.equals(kind) ? requireRoleCode(scope, roleCode) : null;
    SchoolFormLayoutSaveRequest req = body == null ? new SchoolFormLayoutSaveRequest() : body;

    EffectiveFormLayout parents = resolve(formKey, scope, parentScope(kind), branch, role, false);

    Optional<FormLayoutConfigEntity> existing = findScoped(org, form.getFormKey(), kind, branch, role);
    Map<String, Object> oldSnapshot = existing.map(this::snapshotOverride).orElse(null);
    FormLayoutConfigEntity entity = existing.orElseGet(FormLayoutConfigEntity::new);
    entity.setOrganizationId(org);
    entity.setBranchId(branch);
    entity.setRoleCode(role);
    entity.setUserId(null);
    entity.setFormKey(form.getFormKey());
    entity.setScopeKind(kind);
    entity.setLayoutMode(normalizeLayoutMode(req.getLayoutMode()));
    entity.setTabs(sanitizeTabOverrides(form.getFormKey(), req.getTabs(), parents, true));
    entity.setLocked(Boolean.TRUE.equals(req.getLocked()));
    entity.setUpdatedAt(Instant.now());
    configs.save(entity);
    auditClient.recordChange(
        ENTITY_FORM_LAYOUT_CONFIG,
        auditEntityKey(form.getFormKey(), kind, branch, role),
        oldSnapshot,
        snapshotOverride(entity),
        "Form layout config saved (" + kind + ")");
    return getScopedConfig(formKey, scope, kind, branch, role);
  }

  @Transactional
  public EffectiveFormLayout resetScopedConfig(
      String formKey, TenantScope scope, String scopeKind, String branchId, String roleCode) {
    requireConfigAdmin(scope);
    FormLayoutRegistryEntity form = requireForm(formKey);
    String org = requireOrg(scope);
    String kind = normalizeAdminScope(scopeKind);
    String branch = SCOPE_CAMPUS.equals(kind) ? requireBranch(scope, branchId) : null;
    String role = SCOPE_ROLE.equals(kind) ? requireRoleCode(scope, roleCode) : null;
    Optional<FormLayoutConfigEntity> existing = findScoped(org, form.getFormKey(), kind, branch, role);
    Map<String, Object> oldSnapshot = existing.map(this::snapshotOverride).orElse(null);
    existing.ifPresent(configs::delete);
    if (oldSnapshot != null) {
      Map<String, Object> cleared = new LinkedHashMap<>();
      cleared.put("cleared", true);
      cleared.put("formKey", form.getFormKey());
      cleared.put("scopeKind", kind);
      auditClient.recordChange(
          ENTITY_FORM_LAYOUT_CONFIG,
          auditEntityKey(form.getFormKey(), kind, branch, role),
          oldSnapshot,
          cleared,
          "Form layout config reset to inheritance (" + kind + ")");
    }
    return getScopedConfig(formKey, scope, kind, branch, role);
  }

  /** Phase 3 aliases. */
  public EffectiveFormLayout getSchoolConfig(String formKey, TenantScope scope) {
    return getScopedConfig(formKey, scope, SCOPE_SCHOOL, null, null);
  }

  @Transactional
  public EffectiveFormLayout saveSchoolConfig(
      String formKey, TenantScope scope, SchoolFormLayoutSaveRequest body) {
    return saveScopedConfig(formKey, scope, SCOPE_SCHOOL, null, null, body);
  }

  @Transactional
  public EffectiveFormLayout resetSchoolConfig(String formKey, TenantScope scope) {
    return resetScopedConfig(formKey, scope, SCOPE_SCHOOL, null, null);
  }

  public EffectiveFormLayout getUserConfig(String formKey, TenantScope scope) {
    return effective(formKey, scope);
  }

  @Transactional
  public EffectiveFormLayout saveUserConfig(
      String formKey, TenantScope scope, SchoolFormLayoutSaveRequest body) {
    requireSignedIn(scope);
    FormLayoutRegistryEntity form = requireForm(formKey);
    String org = requireOrg(scope);
    String userId = requireUser(scope);
    SchoolFormLayoutSaveRequest req = body == null ? new SchoolFormLayoutSaveRequest() : body;
    EffectiveFormLayout parents = resolve(formKey, scope, SCOPE_ROLE, null, null, false);

    Optional<FormLayoutConfigEntity> existing =
        findScoped(org, form.getFormKey(), SCOPE_USER, null, null, userId);
    FormLayoutConfigEntity entity = existing.orElseGet(FormLayoutConfigEntity::new);
    entity.setOrganizationId(org);
    entity.setBranchId(null);
    entity.setRoleCode(null);
    entity.setUserId(userId);
    entity.setFormKey(form.getFormKey());
    entity.setScopeKind(SCOPE_USER);
    // USER may not set view lock; layoutMode only if parent view unlocked.
    if (!parents.isViewLocked()
        && req.getLayoutMode() != null
        && !req.getLayoutMode().isBlank()) {
      entity.setLayoutMode(normalizeLayoutMode(req.getLayoutMode()));
    } else if (entity.getLayoutMode() == null) {
      entity.setLayoutMode(null);
    }
    // Prefs-only PUTs omit tabs — keep existing overrides so last-tab saves do not wipe them.
    if (req.getTabs() != null && !req.getTabs().isEmpty()) {
      entity.setTabs(sanitizeTabOverrides(form.getFormKey(), req.getTabs(), parents, false));
    } else if (entity.getTabs() == null) {
      entity.setTabs(new ArrayList<>());
    }
    entity.setLocked(false);
    // Phase 7: last-active-tab / compact are personal chrome — allowed even when view-locked.
    entity.setPayload(mergeUserPrefsPayload(form.getFormKey(), entity.getPayload(), req));
    entity.setUpdatedAt(Instant.now());
    configs.save(entity);
    return getUserConfig(formKey, scope);
  }

  @Transactional
  public EffectiveFormLayout resetUserConfig(String formKey, TenantScope scope) {
    requireSignedIn(scope);
    FormLayoutRegistryEntity form = requireForm(formKey);
    String org = requireOrg(scope);
    String userId = requireUser(scope);
    findScoped(org, form.getFormKey(), SCOPE_USER, null, null, userId).ifPresent(configs::delete);
    return getUserConfig(formKey, scope);
  }

  public static String auditEntityKey(
      String formKey, String scopeKind, String branchId, String roleCode) {
    return String.join(
        "|",
        formKey == null ? "" : formKey,
        scopeKind == null ? SCOPE_SCHOOL : scopeKind,
        branchId == null || branchId.isBlank() ? "-" : branchId,
        roleCode == null || roleCode.isBlank() ? "-" : roleCode);
  }

  private EffectiveFormLayout resolve(
      String formKey,
      TenantScope scope,
      String stopAtScope,
      String campusBranchOverride,
      String roleOverride,
      boolean includeUser) {
    FormLayoutRegistryEntity form = requireForm(formKey);
    Map<String, FormTabDef> byKey = new LinkedHashMap<>();
    for (FormTabRegistryEntity row :
        tabs.findByFormKeyOrderByDefaultSequenceAsc(form.getFormKey())) {
      FormTabDef tab = toTabFromRegistry(row);
      tab.setInheritedFrom(SCOPE_SYSTEM);
      byKey.put(tab.getKey(), tab);
    }

    String layoutMode = normalizeLayoutMode(form.getDefaultLayoutMode());
    boolean customized = false;
    boolean viewLocked = false;
    List<String> chain = new ArrayList<>();
    chain.add(SCOPE_SYSTEM);
    String resolvedFrom = SCOPE_SYSTEM;
    String lastActiveTabKey = null;
    boolean compact = false;
    FormLayoutConfigEntity userLayerEntity = null;

    if (scope != null && scope.organizationId() != null && !scope.organizationId().isBlank()) {
      List<FormLayoutConfigEntity> all =
          configs.findByOrganizationIdAndFormKey(scope.organizationId(), form.getFormKey());

      String campusBranch =
          campusBranchOverride != null && !campusBranchOverride.isBlank()
              ? campusBranchOverride
              : scope.branchId();
      String roleCode =
          roleOverride != null && !roleOverride.isBlank()
              ? SchoolPermissions.normalizeRole(roleOverride)
              : SchoolPermissions.normalizeRole(scope.roleCode());

      List<LayerPick> layers = new ArrayList<>();
      findLayer(all, SCOPE_SCHOOL, null, null, null)
          .ifPresent(e -> layers.add(new LayerPick(SCOPE_SCHOOL, e)));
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
        Optional<FormLayoutConfigEntity> userRow =
            findLayer(all, SCOPE_USER, null, null, scope.userId());
        userRow.ifPresent(e -> layers.add(new LayerPick(SCOPE_USER, e)));
        userLayerEntity = userRow.orElse(null);
      }

      for (LayerPick layer : layers) {
        if (viewLocked && !SCOPE_SCHOOL.equals(layer.kind())) {
          continue;
        }
        boolean isUserLayer = SCOPE_USER.equals(layer.kind());
        applyTabOverrides(byKey, layer.entity(), layer.kind(), isUserLayer);
        if (!(isUserLayer && viewLocked)) {
          if (layer.entity().getLayoutMode() != null && !layer.entity().getLayoutMode().isBlank()) {
            layoutMode = normalizeLayoutMode(layer.entity().getLayoutMode());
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

    // USER personal chrome always surfaces from the USER row, even when view-locked.
    if (userLayerEntity != null) {
      PrefsSnap prefs = prefsFromPayload(form.getFormKey(), userLayerEntity.getPayload());
      lastActiveTabKey = prefs.lastActiveTabKey();
      compact = prefs.compact();
      if (lastActiveTabKey != null || compact) {
        customized = true;
        if (!chain.contains(SCOPE_USER)) {
          chain.add(SCOPE_USER);
        }
        resolvedFrom = SCOPE_USER;
      }
    }

    for (FormTabDef tab : byKey.values()) {
      if (tab.isMandatory()) {
        tab.setVisible(true);
      }
    }

    List<FormTabDef> ordered =
        byKey.values().stream()
            .sorted(Comparator.comparingInt(FormTabDef::getSequence))
            .collect(Collectors.toCollection(ArrayList::new));

    EffectiveFormLayout out = new EffectiveFormLayout();
    out.setFormKey(form.getFormKey());
    out.setTitle(form.getTitle());
    out.setRoutePath(form.getRoutePath());
    out.setFeatureFlag(form.getFeatureFlag());
    out.setLayoutMode(layoutMode);
    out.setSource(form.getSource());
    out.setDefinitionFormKey(form.getDefinitionFormKey());
    out.setTabs(ordered);
    out.setHostChrome(hostChromeFrom(form.getPayload()));
    out.setResolvedFrom(resolvedFrom);
    out.setCustomized(customized);
    out.setViewLocked(viewLocked);
    out.setInheritanceChain(chain);
    out.setPermissions(buildPermissions(scope));
    out.setLastActiveTabKey(lastActiveTabKey);
    out.setCompact(compact);
    return out;
  }

  private void applyTabOverrides(
      Map<String, FormTabDef> byKey,
      FormLayoutConfigEntity layer,
      String scopeKind,
      boolean userLayer) {
    if (layer.getTabs() == null) {
      return;
    }
    for (Map<String, Object> override : layer.getTabs()) {
      if (override == null || override.get("key") == null) {
        continue;
      }
      String key = String.valueOf(override.get("key"));
      FormTabDef tab = byKey.get(key);
      if (tab == null) {
        continue;
      }
      boolean alreadyLocked = tab.isLocked();
      if (userLayer && alreadyLocked) {
        continue;
      }
      if (!alreadyLocked || !userLayer) {
        if (override.get("visible") instanceof Boolean visible) {
          if (!tab.isMandatory()) {
            tab.setVisible(visible);
          }
        }
        if (override.get("sequence") instanceof Number seq) {
          tab.setSequence(seq.intValue());
        }
        if (override.get("label") instanceof String label && !label.isBlank()) {
          tab.setLabel(label);
        }
        if (override.get("hint") instanceof String hint) {
          tab.setHint(hint);
        }
        if (override.get("sectionIds") instanceof List<?> raw) {
          List<String> ids = new ArrayList<>();
          for (Object item : raw) {
            if (item != null) {
              ids.add(String.valueOf(item));
            }
          }
          if (!ids.isEmpty()) {
            tab.setSectionIds(ids);
          }
        }
        tab.setInheritedFrom(scopeKind);
      }
      if (!userLayer && override.get("locked") instanceof Boolean locked && locked) {
        tab.setLocked(true);
        tab.setLockedBy(scopeKind);
      }
    }
  }

  private List<Map<String, Object>> sanitizeTabOverrides(
      String formKey,
      List<Map<String, Object>> requested,
      EffectiveFormLayout parents,
      boolean allowLock) {
    Map<String, FormTabDef> registry = new LinkedHashMap<>();
    for (FormTabRegistryEntity row : tabs.findByFormKeyOrderByDefaultSequenceAsc(formKey)) {
      registry.put(row.getTabKey(), toTabFromRegistry(row));
    }
    Map<String, FormTabDef> parentTabs =
        parents.getTabs().stream()
            .collect(Collectors.toMap(FormTabDef::getKey, t -> t, (a, b) -> a, LinkedHashMap::new));
    List<Map<String, Object>> out = new ArrayList<>();
    if (requested == null) {
      return out;
    }
    int fallbackSeq = 10;
    for (Map<String, Object> raw : requested) {
      if (raw == null || raw.get("key") == null) {
        continue;
      }
      String key = String.valueOf(raw.get("key")).trim();
      FormTabDef catalog = registry.get(key);
      if (catalog == null) {
        continue;
      }
      FormTabDef parent = parentTabs.get(key);
      if (parent != null && parent.isLocked()) {
        continue;
      }
      Map<String, Object> row = new LinkedHashMap<>();
      row.put("key", key);
      boolean visible =
          catalog.isMandatory() || !(raw.get("visible") instanceof Boolean b) || b;
      row.put("visible", visible);
      int sequence = raw.get("sequence") instanceof Number n ? n.intValue() : fallbackSeq;
      row.put("sequence", sequence);
      fallbackSeq += 10;
      if (raw.get("label") instanceof String label && !label.isBlank()) {
        row.put("label", label.trim());
      }
      if (raw.get("hint") instanceof String hint) {
        row.put("hint", hint);
      }
      if (allowLock && raw.get("locked") instanceof Boolean locked) {
        row.put("locked", locked);
      }
      out.add(row);
    }
    return out;
  }

  private Optional<FormLayoutConfigEntity> findScoped(
      String org, String formKey, String scopeKind, String branchId, String roleCode) {
    return findScoped(org, formKey, scopeKind, branchId, roleCode, null);
  }

  private Optional<FormLayoutConfigEntity> findScoped(
      String org,
      String formKey,
      String scopeKind,
      String branchId,
      String roleCode,
      String userId) {
    return findLayer(
        configs.findByOrganizationIdAndFormKey(org, formKey),
        scopeKind,
        branchId,
        roleCode,
        userId);
  }

  private static Optional<FormLayoutConfigEntity> findLayer(
      List<FormLayoutConfigEntity> all,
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

  private Map<String, Object> snapshotOverride(FormLayoutConfigEntity entity) {
    Map<String, Object> snap = new LinkedHashMap<>();
    snap.put("formKey", entity.getFormKey());
    snap.put("scopeKind", entity.getScopeKind());
    snap.put("branchId", entity.getBranchId());
    snap.put("roleCode", entity.getRoleCode());
    snap.put("userId", entity.getUserId());
    snap.put("layoutMode", entity.getLayoutMode());
    snap.put("locked", entity.isLocked());
    snap.put("tabs", entity.getTabs() == null ? List.of() : entity.getTabs());
    return snap;
  }

  private Map<String, Object> buildPermissions(TenantScope scope) {
    Map<String, Object> perms = new LinkedHashMap<>();
    perms.put("configure", SchoolPermissions.canManageInstitutionSettings(scope));
    return perms;
  }

  private FormLayoutRegistryEntity requireForm(String formKey) {
    return forms
        .findByFormKey(formKey)
        .filter(FormLayoutRegistryEntity::isActive)
        .orElseThrow(
            () ->
                new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "Unknown form layout: " + formKey));
  }

  private static void requireConfigAdmin(TenantScope scope) {
    if (!SchoolPermissions.canManageInstitutionSettings(scope)) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN,
          "Form layout configuration changes require an admin role or "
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

  private static String nullIfBlank(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }

  private static boolean shouldApply(String layer, String stopAt) {
    return scopeRank(layer) <= scopeRank(stopAt);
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

  private FormLayoutDef toFormSummary(FormLayoutRegistryEntity form) {
    FormLayoutDef def = new FormLayoutDef();
    def.setFormKey(form.getFormKey());
    def.setModuleKey(form.getModuleKey());
    def.setRoutePath(form.getRoutePath());
    def.setTitle(form.getTitle());
    def.setFeatureFlag(form.getFeatureFlag());
    def.setDefaultLayoutMode(form.getDefaultLayoutMode());
    def.setSource(form.getSource());
    def.setDefinitionFormKey(form.getDefinitionFormKey());
    def.setActive(form.isActive());
    def.setPayload(form.getPayload() == null ? new LinkedHashMap<>() : form.getPayload());
    return def;
  }

  private FormTabDef toTabFromRegistry(FormTabRegistryEntity row) {
    FormTabDef tab = new FormTabDef();
    tab.setKey(row.getTabKey());
    tab.setLabel(row.getLabelDefault());
    tab.setHint(row.getHintDefault());
    tab.setSectionIds(
        row.getSectionIds() == null ? new ArrayList<>() : new ArrayList<>(row.getSectionIds()));
    tab.setVisible(row.isDefaultVisible());
    tab.setSequence(row.getDefaultSequence());
    tab.setMandatory(row.isMandatory());
    tab.setLocked(false);
    tab.setPayload(
        row.getPayload() == null ? new LinkedHashMap<>() : new LinkedHashMap<>(row.getPayload()));
    return tab;
  }

  private static List<String> hostChromeFrom(Map<String, Object> payload) {
    if (payload == null || !(payload.get("hostChrome") instanceof List<?> raw)) {
      return new ArrayList<>();
    }
    List<String> out = new ArrayList<>();
    for (Object item : raw) {
      if (item != null) {
        out.add(String.valueOf(item));
      }
    }
    return out;
  }

  private Map<String, Object> mergeUserPrefsPayload(
      String formKey, Map<String, Object> existing, SchoolFormLayoutSaveRequest req) {
    Map<String, Object> payload =
        existing == null ? new LinkedHashMap<>() : new LinkedHashMap<>(existing);
    if (req.getLastActiveTabKey() != null) {
      String key = req.getLastActiveTabKey().trim();
      if (key.isEmpty()) {
        payload.remove("lastActiveTabKey");
      } else if (isKnownTabKey(formKey, key)) {
        payload.put("lastActiveTabKey", key);
      }
    }
    if (req.getCompact() != null) {
      payload.put("compact", Boolean.TRUE.equals(req.getCompact()));
    }
    return payload;
  }

  private PrefsSnap prefsFromPayload(String formKey, Map<String, Object> payload) {
    if (payload == null || payload.isEmpty()) {
      return new PrefsSnap(null, false);
    }
    String last = null;
    Object rawKey = payload.get("lastActiveTabKey");
    if (rawKey != null) {
      String key = String.valueOf(rawKey).trim();
      if (!key.isEmpty() && isKnownTabKey(formKey, key)) {
        last = key;
      }
    }
    boolean compact = Boolean.TRUE.equals(payload.get("compact"));
    return new PrefsSnap(last, compact);
  }

  private boolean isKnownTabKey(String formKey, String tabKey) {
    return tabs.findByFormKeyOrderByDefaultSequenceAsc(formKey).stream()
        .anyMatch(row -> tabKey.equals(row.getTabKey()));
  }

  private static String normalizeLayoutMode(String raw) {
    if (raw == null || raw.isBlank()) {
      return LAYOUT_TABS;
    }
    String mode = raw.trim().toUpperCase(Locale.ROOT);
    return LAYOUT_MODES.contains(mode) ? mode : LAYOUT_TABS;
  }

  private record LayerPick(String kind, FormLayoutConfigEntity entity) {}

  private record PrefsSnap(String lastActiveTabKey, boolean compact) {}
}
