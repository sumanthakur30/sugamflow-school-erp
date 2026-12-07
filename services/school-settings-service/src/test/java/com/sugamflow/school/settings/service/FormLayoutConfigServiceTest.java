package com.sugamflow.school.settings.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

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
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.web.server.ResponseStatusException;

class FormLayoutConfigServiceTest {

  private FormLayoutRegistryRepository forms;
  private FormTabRegistryRepository tabs;
  private FormLayoutConfigRepository configs;
  private AuditClient auditClient;
  private FormLayoutConfigService service;

  @BeforeEach
  void setUp() {
    forms = mock(FormLayoutRegistryRepository.class);
    tabs = mock(FormTabRegistryRepository.class);
    configs = mock(FormLayoutConfigRepository.class);
    auditClient = mock(AuditClient.class);
    service = new FormLayoutConfigService(forms, tabs, configs, auditClient);
  }

  @Test
  void effectiveUsesSystemDefaultsForStudentsAdmit() {
    stubStudentsAdmit();

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    EffectiveFormLayout cfg = service.effective("students.admit", scope);

    assertEquals("SYSTEM", cfg.getResolvedFrom());
    assertEquals("TABS", cfg.getLayoutMode());
    assertEquals("HOST_FORM", cfg.getSource());
    assertEquals("student_admit", cfg.getDefinitionFormKey());
    assertFalse(cfg.isCustomized());
    assertEquals(3, cfg.getTabs().size());
    assertEquals("student", cfg.getTabs().get(0).getKey());
    assertEquals("Student", cfg.getTabs().get(0).getLabel());
    assertEquals(List.of("personal", "custom", "academic"), cfg.getTabs().get(0).getSectionIds());
    assertEquals("family_address", cfg.getTabs().get(1).getKey());
    assertEquals("documents_fees", cfg.getTabs().get(2).getKey());
    assertTrue(cfg.getTabs().stream().allMatch(FormTabDef::isMandatory));
    assertTrue(cfg.getHostChrome().contains("documents"));
    assertEquals(Boolean.TRUE, cfg.getPermissions().get("configure"));
  }

  @Test
  void effectiveAppliesSchoolTabOverrides() {
    stubStudentsAdmit();

    FormLayoutConfigEntity school = new FormLayoutConfigEntity();
    school.setOrganizationId("demo-school");
    school.setFormKey("students.admit");
    school.setScopeKind("SCHOOL");
    school.setLayoutMode("WIZARD_STEPS");
    Map<String, Object> rename = new LinkedHashMap<>();
    rename.put("key", "student");
    rename.put("label", "Learner");
    rename.put("sequence", 2);
    Map<String, Object> bump = new LinkedHashMap<>();
    bump.put("key", "family_address");
    bump.put("sequence", 1);
    school.setTabs(List.of(rename, bump));

    when(configs
            .findByOrganizationIdAndFormKeyAndScopeKindAndBranchIdIsNullAndRoleCodeIsNullAndUserIdIsNull(
                eq("demo-school"), eq("students.admit"), eq("SCHOOL")))
        .thenReturn(Optional.of(school));

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    EffectiveFormLayout cfg = service.effective("students.admit", scope);

    assertEquals("SCHOOL", cfg.getResolvedFrom());
    assertTrue(cfg.isCustomized());
    assertEquals("WIZARD_STEPS", cfg.getLayoutMode());
    assertEquals("family_address", cfg.getTabs().get(0).getKey());
    assertEquals("Learner", cfg.getTabs().get(1).getLabel());
    assertTrue(cfg.getTabs().stream().allMatch(FormTabDef::isVisible));
  }

  @Test
  void saveSchoolConfigPersistsAndAudits() {
    stubStudentsAdmit();
    when(configs
            .findByOrganizationIdAndFormKeyAndScopeKindAndBranchIdIsNullAndRoleCodeIsNullAndUserIdIsNull(
                eq("demo-school"), eq("students.admit"), eq("SCHOOL")))
        .thenReturn(Optional.empty());
    when(configs.save(any())).thenAnswer(inv -> inv.getArgument(0));

    SchoolFormLayoutSaveRequest req = new SchoolFormLayoutSaveRequest();
    req.setLayoutMode("TABS");
    req.setLocked(true);
    Map<String, Object> tab = new LinkedHashMap<>();
    tab.put("key", "student");
    tab.put("label", "Learner");
    tab.put("sequence", 10);
    tab.put("visible", true);
    req.setTabs(List.of(tab));

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    EffectiveFormLayout cfg = service.saveSchoolConfig("students.admit", scope, req);

    assertEquals("SCHOOL", cfg.getEditScope());
    ArgumentCaptor<FormLayoutConfigEntity> captor =
        ArgumentCaptor.forClass(FormLayoutConfigEntity.class);
    verify(configs).save(captor.capture());
    assertEquals("Learner", String.valueOf(captor.getValue().getTabs().get(0).get("label")));
    assertTrue(captor.getValue().isLocked());
    verify(auditClient)
        .recordChange(
            eq(FormLayoutConfigService.ENTITY_FORM_LAYOUT_CONFIG),
            eq("students.admit|SCHOOL"),
            isNull(),
            any(),
            eq("Form layout config saved (SCHOOL)"));
  }

  @Test
  void saveSchoolConfigForbiddenWithoutAdmin() {
    stubStudentsAdmit();
    TenantScope teacher =
        new TenantScope("demo-school", "main", "2025-26", "t1", "TEACHER", Set.of());
    assertThrows(
        ResponseStatusException.class,
        () -> service.saveSchoolConfig("students.admit", teacher, new SchoolFormLayoutSaveRequest()));
  }

  @Test
  void getFormReturnsTabsCatalog() {
    stubStudentsAdmit();
    FormLayoutDef def = service.getForm("students.admit");
    assertEquals("Student Admission", def.getTitle());
    assertEquals(3, def.getTabs().size());
  }

  @Test
  void unknownFormThrowsNotFound() {
    when(forms.findByFormKey("missing")).thenReturn(Optional.empty());
    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    assertThrows(ResponseStatusException.class, () -> service.effective("missing", scope));
  }

  private void stubStudentsAdmit() {
    FormLayoutRegistryEntity form = new FormLayoutRegistryEntity();
    form.setFormKey("students.admit");
    form.setModuleKey("student");
    form.setRoutePath("/admin/students");
    form.setTitle("Student Admission");
    form.setFeatureFlag("FEATURE_STUDENT_MASTER");
    form.setDefaultLayoutMode("TABS");
    form.setSource("HOST_FORM");
    form.setDefinitionFormKey("student_admit");
    form.setActive(true);
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("hostChrome", List.of("documents", "fees", "transport"));
    form.setPayload(payload);
    when(forms.findByFormKey("students.admit")).thenReturn(Optional.of(form));
    when(forms.findByActiveTrueOrderByModuleKeyAscTitleAsc()).thenReturn(List.of(form));

    List<FormTabRegistryEntity> tabRows = new ArrayList<>();
    tabRows.add(
        tab(
            "student",
            "Student",
            "Personal and class details",
            1,
            List.of("personal", "custom", "academic"),
            true));
    tabRows.add(
        tab(
            "family_address",
            "Family & address",
            "Parents, guardian and address",
            2,
            List.of("family", "address"),
            true));
    tabRows.add(
        tab(
            "documents_fees",
            "Documents & fees",
            "Extras, documents, fees and transport",
            3,
            List.of("additional", "fees"),
            true));
    when(tabs.findByFormKeyOrderByDefaultSequenceAsc("students.admit")).thenReturn(tabRows);

    when(configs
            .findByOrganizationIdAndFormKeyAndScopeKindAndBranchIdIsNullAndRoleCodeIsNullAndUserIdIsNull(
                eq("demo-school"), eq("students.admit"), eq("SCHOOL")))
        .thenReturn(Optional.empty());
  }

  private static FormTabRegistryEntity tab(
      String key, String label, String hint, int seq, List<String> sections, boolean mandatory) {
    FormTabRegistryEntity row = new FormTabRegistryEntity();
    row.setFormKey("students.admit");
    row.setTabKey(key);
    row.setLabelDefault(label);
    row.setHintDefault(hint);
    row.setDefaultSequence(seq);
    row.setSectionIds(new ArrayList<>(sections));
    row.setMandatory(mandatory);
    row.setDefaultVisible(true);
    return row;
  }
}
