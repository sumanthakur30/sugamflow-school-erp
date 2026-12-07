package com.sugamflow.school.settings.service;

import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.model.formlayout.EffectiveFormLayout;
import com.sugamflow.school.settings.model.formlayout.FormLayoutDef;
import com.sugamflow.school.settings.model.formlayout.FormTabDef;
import com.sugamflow.school.settings.persistence.entity.FormLayoutConfigEntity;
import com.sugamflow.school.settings.persistence.entity.FormLayoutRegistryEntity;
import com.sugamflow.school.settings.persistence.entity.FormTabRegistryEntity;
import com.sugamflow.school.settings.persistence.repo.FormLayoutConfigRepository;
import com.sugamflow.school.settings.persistence.repo.FormLayoutRegistryRepository;
import com.sugamflow.school.settings.persistence.repo.FormTabRegistryRepository;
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
import org.springframework.web.server.ResponseStatusException;

/**
 * Form layout registry and effective resolve.
 *
 * <p>Phase 2: SYSTEM tab defaults + optional SCHOOL override (branch/role/user null). Full
 * USER→ROLE→CAMPUS inheritance lands in Phase 4; Settings UI / writes in Phase 3.
 */
@Service
public class FormLayoutConfigService {

  public static final String SCOPE_SYSTEM = "SYSTEM";
  public static final String SCOPE_SCHOOL = "SCHOOL";
  public static final String FORM_STUDENTS_ADMIT = "students.admit";
  public static final String LAYOUT_SINGLE = "SINGLE";
  public static final String LAYOUT_TABS = "TABS";
  public static final String LAYOUT_WIZARD = "WIZARD_STEPS";
  private static final Set<String> LAYOUT_MODES =
      Set.of(LAYOUT_SINGLE, LAYOUT_TABS, LAYOUT_WIZARD);

  private final FormLayoutRegistryRepository forms;
  private final FormTabRegistryRepository tabs;
  private final FormLayoutConfigRepository configs;

  public FormLayoutConfigService(
      FormLayoutRegistryRepository forms,
      FormTabRegistryRepository tabs,
      FormLayoutConfigRepository configs) {
    this.forms = forms;
    this.tabs = tabs;
    this.configs = configs;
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

  /** Phase 2 resolve: SYSTEM defaults, then optional SCHOOL override. */
  public EffectiveFormLayout effective(String formKey, TenantScope scope) {
    FormLayoutRegistryEntity form = requireForm(formKey);
    Map<String, FormTabDef> byKey = new LinkedHashMap<>();
    for (FormTabRegistryEntity row :
        tabs.findByFormKeyOrderByDefaultSequenceAsc(form.getFormKey())) {
      FormTabDef tab = toTabFromRegistry(row);
      byKey.put(tab.getKey(), tab);
    }

    String resolvedFrom = SCOPE_SYSTEM;
    String layoutMode = normalizeLayoutMode(form.getDefaultLayoutMode());
    boolean customized = false;

    if (scope != null
        && scope.organizationId() != null
        && !scope.organizationId().isBlank()) {
      Optional<FormLayoutConfigEntity> school =
          configs
              .findByOrganizationIdAndFormKeyAndScopeKindAndBranchIdIsNullAndRoleCodeIsNullAndUserIdIsNull(
                  scope.organizationId(), form.getFormKey(), SCOPE_SCHOOL);
      if (school.isPresent()) {
        applySchoolOverride(byKey, school.get());
        if (school.get().getLayoutMode() != null && !school.get().getLayoutMode().isBlank()) {
          layoutMode = normalizeLayoutMode(school.get().getLayoutMode());
        }
        resolvedFrom = SCOPE_SCHOOL;
        customized = true;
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
    out.setPermissions(buildPermissions(scope));
    return out;
  }

  private void applySchoolOverride(Map<String, FormTabDef> byKey, FormLayoutConfigEntity school) {
    if (school.getTabs() == null) {
      return;
    }
    for (Map<String, Object> override : school.getTabs()) {
      if (override == null) {
        continue;
      }
      Object keyObj = override.get("key");
      if (keyObj == null) {
        continue;
      }
      String key = String.valueOf(keyObj);
      FormTabDef tab = byKey.get(key);
      if (tab == null) {
        continue;
      }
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
      if (override.get("locked") instanceof Boolean locked) {
        tab.setLocked(locked);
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
    }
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

  @SuppressWarnings("unchecked")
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

  private static String normalizeLayoutMode(String raw) {
    if (raw == null || raw.isBlank()) {
      return LAYOUT_TABS;
    }
    String mode = raw.trim().toUpperCase(Locale.ROOT);
    return LAYOUT_MODES.contains(mode) ? mode : LAYOUT_TABS;
  }
}
