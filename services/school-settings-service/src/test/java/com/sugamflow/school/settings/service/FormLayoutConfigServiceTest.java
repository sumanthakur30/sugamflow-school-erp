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
    assertEquals(List.of("SYSTEM"), cfg.getInheritanceChain());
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
  void effectiveUsesSystemDefaultsForAdmissionForm() {
    stubAdmissionForm();

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    EffectiveFormLayout cfg = service.effective("admission_form", scope);

    assertEquals("SYSTEM", cfg.getResolvedFrom());
    assertEquals("TABS", cfg.getLayoutMode());
    assertEquals("DYNAMIC_FORM", cfg.getSource());
    assertEquals("admission_form", cfg.getDefinitionFormKey());
    assertEquals(3, cfg.getTabs().size());
    assertEquals("applicant", cfg.getTabs().get(0).getKey());
    assertEquals(List.of("applicant"), cfg.getTabs().get(0).getSectionIds());
    assertEquals("family_ids", cfg.getTabs().get(1).getKey());
    assertEquals(List.of("guardian", "government_ids"), cfg.getTabs().get(1).getSectionIds());
    assertEquals("documents", cfg.getTabs().get(2).getKey());
    assertTrue(cfg.getHostChrome().contains("paper"));
    assertTrue(cfg.getHostChrome().contains("class_picker"));
    assertEquals(
        List.of("class_picker"),
        (List<?>) cfg.getTabs().get(0).getPayload().get("hostChrome"));
    assertEquals(
        List.of("paper"), (List<?>) cfg.getTabs().get(2).getPayload().get("hostChrome"));
  }

  @Test
  void effectiveUsesSystemDefaultsForStudentMaster() {
    stubStudentMaster();

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    EffectiveFormLayout cfg = service.effective("student_master", scope);

    assertEquals("SYSTEM", cfg.getResolvedFrom());
    assertEquals("TABS", cfg.getLayoutMode());
    assertEquals("DYNAMIC_FORM", cfg.getSource());
    assertEquals("student_master", cfg.getDefinitionFormKey());
    assertEquals(6, cfg.getTabs().size());
    assertEquals("student", cfg.getTabs().get(0).getKey());
    assertEquals(List.of("main"), cfg.getTabs().get(0).getSectionIds());
    assertEquals("more", cfg.getTabs().get(5).getKey());
    assertFalse(cfg.getTabs().get(5).isMandatory());
    assertTrue(cfg.getHostChrome().contains("house"));
    assertTrue(cfg.getHostChrome().contains("class_picker"));
  }

  @Test
  void listFormsIncludesWave1HostForms() {
    stubStudentMaster();
    FormLayoutRegistryEntity gate = new FormLayoutRegistryEntity();
    gate.setFormKey("gate_pass");
    gate.setModuleKey("reception");
    gate.setTitle("Gate Pass");
    gate.setDefaultLayoutMode("TABS");
    gate.setSource("HOST_FORM");
    gate.setActive(true);
    when(forms.findByActiveTrueOrderByModuleKeyAscTitleAsc())
        .thenReturn(List.of(gate));

    assertEquals(1, service.listForms(null).size());
    assertEquals("gate_pass", service.listForms(null).get(0).getFormKey());
    assertEquals("HOST_FORM", service.listForms(null).get(0).getSource());
  }

  @Test
  void listFormsIncludesWave2RemainingHosts() {
    FormLayoutRegistryEntity fee = new FormLayoutRegistryEntity();
    fee.setFormKey("fee_structure");
    fee.setModuleKey("finance");
    fee.setTitle("Fee Structure");
    fee.setDefaultLayoutMode("TABS");
    fee.setSource("HOST_FORM");
    fee.setActive(true);
    FormLayoutRegistryEntity staff = new FormLayoutRegistryEntity();
    staff.setFormKey("employee_master");
    staff.setModuleKey("staff");
    staff.setTitle("Staff / Employee");
    staff.setDefaultLayoutMode("TABS");
    staff.setSource("HOST_FORM");
    staff.setActive(true);
    when(forms.findByActiveTrueOrderByModuleKeyAscTitleAsc()).thenReturn(List.of(fee, staff));

    assertEquals(2, service.listForms(null).size());
    assertEquals("fee_structure", service.listForms(null).get(0).getFormKey());
    assertEquals("employee_master", service.listForms(null).get(1).getFormKey());
  }

  @Test
  void saveSchoolSnapshotShapeSupportsAuditRestore() {
    stubStudentsAdmit();
    when(configs.save(any())).thenAnswer(inv -> inv.getArgument(0));

    SchoolFormLayoutSaveRequest req = new SchoolFormLayoutSaveRequest();
    req.setLayoutMode("TABS");
    req.setLocked(true);
    req.setTabs(List.of(Map.of("key", "student", "label", "Learner", "sequence", 1)));

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    service.saveSchoolConfig("students.admit", scope, req);

    ArgumentCaptor<Map<String, Object>> newSnap = ArgumentCaptor.forClass(Map.class);
    verify(auditClient)
        .recordChange(
            eq(FormLayoutConfigService.ENTITY_FORM_LAYOUT_CONFIG),
            eq("students.admit|SCHOOL|-|-"),
            isNull(),
            newSnap.capture(),
            any());
    Map<String, Object> snap = newSnap.getValue();
    assertEquals("students.admit", snap.get("formKey"));
    assertEquals("SCHOOL", snap.get("scopeKind"));
    assertEquals("TABS", snap.get("layoutMode"));
    assertEquals(Boolean.TRUE, snap.get("locked"));
    assertTrue(snap.get("tabs") instanceof List);
  }

  @Test
  void effectiveAppliesSchoolTabOverrides() {
    stubStudentsAdmit();

    FormLayoutConfigEntity school = schoolRow();
    school.setLayoutMode("WIZARD_STEPS");
    Map<String, Object> rename = new LinkedHashMap<>();
    rename.put("key", "student");
    rename.put("label", "Learner");
    rename.put("sequence", 2);
    Map<String, Object> bump = new LinkedHashMap<>();
    bump.put("key", "family_address");
    bump.put("sequence", 1);
    school.setTabs(List.of(rename, bump));
    stubLayers(school);

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    EffectiveFormLayout cfg = service.effective("students.admit", scope);

    assertEquals("SCHOOL", cfg.getResolvedFrom());
    assertTrue(cfg.isCustomized());
    assertEquals("WIZARD_STEPS", cfg.getLayoutMode());
    assertEquals("family_address", cfg.getTabs().get(0).getKey());
    assertEquals("Learner", cfg.getTabs().get(1).getLabel());
    assertEquals("SCHOOL", cfg.getTabs().get(1).getInheritedFrom());
    assertTrue(cfg.getTabs().stream().allMatch(FormTabDef::isVisible));
  }

  @Test
  void inheritanceUserBeatsRoleCampusSchool() {
    stubStudentsAdmit();

    FormLayoutConfigEntity school = schoolRow();
    school.setLayoutMode("WIZARD_STEPS");
    school.setTabs(List.of(Map.of("key", "student", "label", "Learner", "locked", true)));

    FormLayoutConfigEntity campus = new FormLayoutConfigEntity();
    campus.setOrganizationId("demo-school");
    campus.setBranchId("main");
    campus.setFormKey("students.admit");
    campus.setScopeKind("CAMPUS");
    campus.setLayoutMode("SINGLE");
    campus.setTabs(List.of(Map.of("key", "family_address", "label", "Campus family")));

    FormLayoutConfigEntity role = new FormLayoutConfigEntity();
    role.setOrganizationId("demo-school");
    role.setRoleCode("TEACHER");
    role.setFormKey("students.admit");
    role.setScopeKind("ROLE");
    role.setTabs(List.of(Map.of("key", "documents_fees", "label", "Role docs")));

    FormLayoutConfigEntity user = new FormLayoutConfigEntity();
    user.setOrganizationId("demo-school");
    user.setUserId("u1");
    user.setFormKey("students.admit");
    user.setScopeKind("USER");
    user.setLayoutMode("TABS");
    user.setTabs(
        List.of(
            Map.of("key", "student", "label", "My learner"), // locked by school — ignored
            Map.of("key", "family_address", "label", "My family"), // unlocked — wins
            Map.of("key", "documents_fees", "label", "My docs")));

    stubLayers(school, campus, role, user);

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "u1", "TEACHER", Set.of());
    EffectiveFormLayout cfg = service.effective("students.admit", scope);

    assertEquals("USER", cfg.getResolvedFrom());
    assertEquals(List.of("SYSTEM", "SCHOOL", "CAMPUS", "ROLE", "USER"), cfg.getInheritanceChain());
    assertEquals("TABS", cfg.getLayoutMode());
    FormTabDef student = tab(cfg, "student");
    assertEquals("Learner", student.getLabel());
    assertTrue(student.isLocked());
    assertEquals("SCHOOL", student.getLockedBy());
    assertEquals("My family", tab(cfg, "family_address").getLabel());
    assertEquals("My docs", tab(cfg, "documents_fees").getLabel());
  }

  @Test
  void viewLockedBlocksLowerScopes() {
    stubStudentsAdmit();
    FormLayoutConfigEntity school = schoolRow();
    school.setLocked(true);
    school.setLayoutMode("SINGLE");
    school.setTabs(List.of(Map.of("key", "family_address", "label", "School family")));

    FormLayoutConfigEntity user = new FormLayoutConfigEntity();
    user.setOrganizationId("demo-school");
    user.setUserId("u1");
    user.setFormKey("students.admit");
    user.setScopeKind("USER");
    user.setLayoutMode("TABS");
    user.setTabs(List.of(Map.of("key", "family_address", "label", "My family")));
    stubLayers(school, user);

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "u1", "OWNER", Set.of());
    EffectiveFormLayout cfg = service.effective("students.admit", scope);

    assertTrue(cfg.isViewLocked());
    assertEquals("SCHOOL", cfg.getResolvedFrom());
    assertEquals("SINGLE", cfg.getLayoutMode());
    assertEquals("School family", tab(cfg, "family_address").getLabel());
    assertEquals(List.of("SYSTEM", "SCHOOL"), cfg.getInheritanceChain());
  }

  @Test
  void saveSchoolConfigPersistsAndAudits() {
    stubStudentsAdmit();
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
            eq("students.admit|SCHOOL|-|-"),
            isNull(),
            any(),
            eq("Form layout config saved (SCHOOL)"));
  }

  @Test
  void saveScopedCampusConfigRecordsAudit() {
    stubStudentsAdmit();
    when(configs.save(any())).thenAnswer(inv -> inv.getArgument(0));

    SchoolFormLayoutSaveRequest req = new SchoolFormLayoutSaveRequest();
    req.setLayoutMode("SINGLE");
    req.setTabs(List.of(Map.of("key", "student", "label", "Campus learner", "sequence", 10)));

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    EffectiveFormLayout cfg =
        service.saveScopedConfig("students.admit", scope, "CAMPUS", "main", null, req);

    assertEquals("CAMPUS", cfg.getEditScope());
    assertEquals("main", cfg.getEditBranchId());
    verify(auditClient)
        .recordChange(
            eq(FormLayoutConfigService.ENTITY_FORM_LAYOUT_CONFIG),
            eq("students.admit|CAMPUS|main|-"),
            isNull(),
            any(),
            eq("Form layout config saved (CAMPUS)"));
  }

  @Test
  void userSaveSkipsLockedTabs() {
    stubStudentsAdmit();
    FormLayoutConfigEntity school = schoolRow();
    school.setTabs(List.of(Map.of("key", "student", "label", "Learner", "locked", true)));
    final List<FormLayoutConfigEntity> held = new ArrayList<>(List.of(school));
    when(configs.findByOrganizationIdAndFormKey(eq("demo-school"), eq("students.admit")))
        .thenAnswer(inv -> List.copyOf(held));
    when(configs.save(any()))
        .thenAnswer(
            inv -> {
              FormLayoutConfigEntity e = inv.getArgument(0);
              held.removeIf(x -> "USER".equals(x.getScopeKind()));
              held.add(e);
              return e;
            });

    SchoolFormLayoutSaveRequest req = new SchoolFormLayoutSaveRequest();
    req.setTabs(
        List.of(
            Map.of("key", "student", "label", "My learner"),
            Map.of("key", "family_address", "label", "My family")));

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "u1", "OWNER", Set.of());
    service.saveUserConfig("students.admit", scope, req);

    ArgumentCaptor<FormLayoutConfigEntity> cap = ArgumentCaptor.forClass(FormLayoutConfigEntity.class);
    verify(configs).save(cap.capture());
    assertEquals("USER", cap.getValue().getScopeKind());
    assertEquals(1, cap.getValue().getTabs().size());
    assertEquals("family_address", cap.getValue().getTabs().get(0).get("key"));
  }

  @Test
  void userPrefsOnlySaveWritesPayloadAndSurfacesOnEffective() {
    stubStudentsAdmit();
    final List<FormLayoutConfigEntity> held = new ArrayList<>();
    when(configs.findByOrganizationIdAndFormKey(eq("demo-school"), eq("students.admit")))
        .thenAnswer(inv -> List.copyOf(held));
    when(configs.save(any()))
        .thenAnswer(
            inv -> {
              FormLayoutConfigEntity e = inv.getArgument(0);
              held.removeIf(x -> "USER".equals(x.getScopeKind()) && "u1".equals(x.getUserId()));
              held.add(e);
              return e;
            });

    SchoolFormLayoutSaveRequest req = new SchoolFormLayoutSaveRequest();
    req.setLastActiveTabKey("family_address");
    req.setCompact(true);

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "u1", "TEACHER", Set.of());
    EffectiveFormLayout saved = service.saveUserConfig("students.admit", scope, req);

    ArgumentCaptor<FormLayoutConfigEntity> cap = ArgumentCaptor.forClass(FormLayoutConfigEntity.class);
    verify(configs).save(cap.capture());
    assertEquals("USER", cap.getValue().getScopeKind());
    assertTrue(cap.getValue().getTabs() == null || cap.getValue().getTabs().isEmpty());
    assertEquals("family_address", cap.getValue().getPayload().get("lastActiveTabKey"));
    assertEquals(Boolean.TRUE, cap.getValue().getPayload().get("compact"));
    assertEquals("family_address", saved.getLastActiveTabKey());
    assertTrue(saved.isCompact());
    assertEquals("USER", saved.getResolvedFrom());
  }

  @Test
  void userPrefsStillSaveWhenViewLocked() {
    stubStudentsAdmit();
    FormLayoutConfigEntity school = schoolRow();
    school.setLocked(true);
    school.setLayoutMode("WIZARD_STEPS");
    final List<FormLayoutConfigEntity> held = new ArrayList<>(List.of(school));
    when(configs.findByOrganizationIdAndFormKey(eq("demo-school"), eq("students.admit")))
        .thenAnswer(inv -> List.copyOf(held));
    when(configs.save(any()))
        .thenAnswer(
            inv -> {
              FormLayoutConfigEntity e = inv.getArgument(0);
              held.removeIf(x -> "USER".equals(x.getScopeKind()));
              held.add(e);
              return e;
            });

    SchoolFormLayoutSaveRequest req = new SchoolFormLayoutSaveRequest();
    req.setLastActiveTabKey("documents_fees");
    req.setCompact(true);
    req.setLayoutMode("SINGLE");

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "u1", "TEACHER", Set.of());
    EffectiveFormLayout saved = service.saveUserConfig("students.admit", scope, req);

    assertTrue(saved.isViewLocked());
    assertEquals("WIZARD_STEPS", saved.getLayoutMode());
    assertEquals("documents_fees", saved.getLastActiveTabKey());
    assertTrue(saved.isCompact());
  }

  @Test
  void resetUserConfigClearsPrefs() {
    stubStudentsAdmit();
    FormLayoutConfigEntity user = new FormLayoutConfigEntity();
    user.setOrganizationId("demo-school");
    user.setFormKey("students.admit");
    user.setScopeKind("USER");
    user.setUserId("u1");
    user.setPayload(
        new LinkedHashMap<>(Map.of("lastActiveTabKey", "family_address", "compact", true)));
    final List<FormLayoutConfigEntity> held = new ArrayList<>(List.of(user));
    when(configs.findByOrganizationIdAndFormKey(eq("demo-school"), eq("students.admit")))
        .thenAnswer(inv -> List.copyOf(held));
    org.mockito.Mockito.doAnswer(
            inv -> {
              held.remove(inv.getArgument(0));
              return null;
            })
        .when(configs)
        .delete(any());

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "u1", "TEACHER", Set.of());
    EffectiveFormLayout before = service.effective("students.admit", scope);
    assertEquals("family_address", before.getLastActiveTabKey());
    assertTrue(before.isCompact());

    EffectiveFormLayout after = service.resetUserConfig("students.admit", scope);
    assertEquals(null, after.getLastActiveTabKey());
    assertFalse(after.isCompact());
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

  @Test
  void auditEntityKeyEncodesScopeParts() {
    assertEquals(
        "students.admit|CAMPUS|main|-",
        FormLayoutConfigService.auditEntityKey("students.admit", "CAMPUS", "main", null));
    assertEquals(
        "students.admit|ROLE|-|TEACHER",
        FormLayoutConfigService.auditEntityKey("students.admit", "ROLE", null, "TEACHER"));
  }

  @Test
  void saveScopedConfigIsolatesTenants() {
    stubStudentsAdmit();
    when(configs.findByOrganizationIdAndFormKey(eq("other-school"), eq("students.admit")))
        .thenReturn(List.of());
    when(configs.save(any())).thenAnswer(inv -> inv.getArgument(0));

    TenantScope demo =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    SchoolFormLayoutSaveRequest req = new SchoolFormLayoutSaveRequest();
    req.setTabs(List.of(Map.of("key", "student", "label", "Learner", "sequence", 1)));
    service.saveSchoolConfig("students.admit", demo, req);

    TenantScope other =
        new TenantScope("other-school", "main", "2025-26", "admin", "OWNER", Set.of());
    EffectiveFormLayout otherCfg = service.effective("students.admit", other);
    assertEquals("SYSTEM", otherCfg.getResolvedFrom());
    verify(configs).findByOrganizationIdAndFormKey(eq("other-school"), eq("students.admit"));
  }

  private void stubLayers(FormLayoutConfigEntity... layers) {
    when(configs.findByOrganizationIdAndFormKey(eq("demo-school"), eq("students.admit")))
        .thenReturn(List.of(layers));
  }

  private static FormLayoutConfigEntity schoolRow() {
    FormLayoutConfigEntity school = new FormLayoutConfigEntity();
    school.setOrganizationId("demo-school");
    school.setFormKey("students.admit");
    school.setScopeKind("SCHOOL");
    return school;
  }

  private static FormTabDef tab(EffectiveFormLayout cfg, String key) {
    return cfg.getTabs().stream().filter(t -> key.equals(t.getKey())).findFirst().orElseThrow();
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
            "students.admit",
            "student",
            "Student",
            "Personal and class details",
            1,
            List.of("personal", "custom", "academic"),
            true,
            Map.of()));
    tabRows.add(
        tab(
            "students.admit",
            "family_address",
            "Family & address",
            "Parents, guardian and address",
            2,
            List.of("family", "address"),
            true,
            Map.of()));
    tabRows.add(
        tab(
            "students.admit",
            "documents_fees",
            "Documents & fees",
            "Extras, documents, fees and transport",
            3,
            List.of("additional", "fees"),
            true,
            Map.of("hostChrome", List.of("documents", "fees", "transport"))));
    when(tabs.findByFormKeyOrderByDefaultSequenceAsc("students.admit")).thenReturn(tabRows);

    when(configs.findByOrganizationIdAndFormKey(eq("demo-school"), eq("students.admit")))
        .thenReturn(List.of());
  }

  private void stubAdmissionForm() {
    FormLayoutRegistryEntity form = new FormLayoutRegistryEntity();
    form.setFormKey("admission_form");
    form.setModuleKey("admission");
    form.setRoutePath("/admin/admission");
    form.setTitle("Admission Application");
    form.setFeatureFlag("FEATURE_ADMISSION");
    form.setDefaultLayoutMode("TABS");
    form.setSource("DYNAMIC_FORM");
    form.setDefinitionFormKey("admission_form");
    form.setActive(true);
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("hostChrome", List.of("paper", "class_picker"));
    form.setPayload(payload);
    when(forms.findByFormKey("admission_form")).thenReturn(Optional.of(form));

    List<FormTabRegistryEntity> tabRows = new ArrayList<>();
    tabRows.add(
        tab(
            "admission_form",
            "applicant",
            "Applicant",
            "Name, contact and class applied",
            1,
            List.of("applicant"),
            true,
            Map.of("hostChrome", List.of("class_picker"))));
    tabRows.add(
        tab(
            "admission_form",
            "family_ids",
            "Family & IDs",
            "Parent / guardian and government IDs",
            2,
            List.of("guardian", "government_ids"),
            true,
            Map.of()));
    tabRows.add(
        tab(
            "admission_form",
            "documents",
            "Documents",
            "Uploads and admission paper",
            3,
            List.of("documents"),
            true,
            Map.of("hostChrome", List.of("paper"))));
    when(tabs.findByFormKeyOrderByDefaultSequenceAsc("admission_form")).thenReturn(tabRows);
    when(configs.findByOrganizationIdAndFormKey(eq("demo-school"), eq("admission_form")))
        .thenReturn(List.of());
  }

  private void stubStudentMaster() {
    FormLayoutRegistryEntity form = new FormLayoutRegistryEntity();
    form.setFormKey("student_master");
    form.setModuleKey("student");
    form.setRoutePath("/admin/students");
    form.setTitle("Student Master");
    form.setFeatureFlag("FEATURE_STUDENT_MASTER");
    form.setDefaultLayoutMode("TABS");
    form.setSource("DYNAMIC_FORM");
    form.setDefinitionFormKey("student_master");
    form.setActive(true);
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("hostChrome", List.of("house", "class_picker"));
    form.setPayload(payload);
    when(forms.findByFormKey("student_master")).thenReturn(Optional.of(form));

    List<FormTabRegistryEntity> tabRows = new ArrayList<>();
    tabRows.add(
        tab(
            "student_master",
            "student",
            "Student",
            "Name, class and contact",
            1,
            List.of("main"),
            true,
            Map.of("hostChrome", List.of("class_picker"))));
    tabRows.add(
        tab("student_master", "profile", "Profile", "Demographics", 2, List.of("profile"), true, Map.of()));
    tabRows.add(
        tab("student_master", "parents", "Parents", "Parents", 3, List.of("parents"), true, Map.of()));
    tabRows.add(
        tab("student_master", "address", "Address", "Address", 4, List.of("address"), true, Map.of()));
    tabRows.add(
        tab(
            "student_master",
            "government_ids",
            "Government IDs",
            "IDs",
            5,
            List.of("government_ids"),
            true,
            Map.of()));
    tabRows.add(
        tab("student_master", "more", "More", "Extras", 6, List.of("_more"), false, Map.of()));
    when(tabs.findByFormKeyOrderByDefaultSequenceAsc("student_master")).thenReturn(tabRows);
    when(configs.findByOrganizationIdAndFormKey(eq("demo-school"), eq("student_master")))
        .thenReturn(List.of());
  }

  private static FormTabRegistryEntity tab(
      String formKey,
      String key,
      String label,
      String hint,
      int seq,
      List<String> sections,
      boolean mandatory,
      Map<String, Object> payload) {
    FormTabRegistryEntity row = new FormTabRegistryEntity();
    row.setFormKey(formKey);
    row.setTabKey(key);
    row.setLabelDefault(label);
    row.setHintDefault(hint);
    row.setDefaultSequence(seq);
    row.setSectionIds(new ArrayList<>(sections));
    row.setMandatory(mandatory);
    row.setDefaultVisible(true);
    row.setPayload(payload == null ? new LinkedHashMap<>() : new LinkedHashMap<>(payload));
    return row;
  }
}
