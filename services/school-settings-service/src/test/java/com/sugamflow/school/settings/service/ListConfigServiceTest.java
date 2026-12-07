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
import com.sugamflow.school.settings.model.listconfig.EffectiveListConfig;
import com.sugamflow.school.settings.model.listconfig.ListColumnDef;
import com.sugamflow.school.settings.model.listconfig.ListPageDef;
import com.sugamflow.school.settings.model.listconfig.SchoolListConfigSaveRequest;
import com.sugamflow.school.settings.persistence.entity.ListColumnRegistryEntity;
import com.sugamflow.school.settings.persistence.entity.ListPageRegistryEntity;
import com.sugamflow.school.settings.persistence.entity.ListViewConfigEntity;
import com.sugamflow.school.settings.integration.AuditClient;
import com.sugamflow.school.settings.persistence.repo.ListColumnRegistryRepository;
import com.sugamflow.school.settings.persistence.repo.ListPageRegistryRepository;
import com.sugamflow.school.settings.persistence.repo.ListViewConfigRepository;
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

class ListConfigServiceTest {

  private ListPageRegistryRepository pages;
  private ListColumnRegistryRepository columns;
  private ListViewConfigRepository views;
  private AuditClient auditClient;
  private ListConfigService service;

  @BeforeEach
  void setUp() {
    pages = mock(ListPageRegistryRepository.class);
    columns = mock(ListColumnRegistryRepository.class);
    views = mock(ListViewConfigRepository.class);
    auditClient = mock(AuditClient.class);
    service = new ListConfigService(pages, columns, views, auditClient);
    when(views.findByOrganizationIdAndPageKey(eq("demo-school"), eq("admission.applications")))
        .thenReturn(List.of());
  }

  @Test
  void effectiveUsesSystemDefaults() {
    stubApplicationsPage();

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    EffectiveListConfig cfg = service.effective("admission.applications", scope);

    assertEquals("SYSTEM", cfg.getResolvedFrom());
    assertEquals(List.of("SYSTEM"), cfg.getInheritanceChain());
    assertEquals("updatedAt", cfg.getSortBy());
    assertEquals("DESC", cfg.getSortDir());
    assertEquals(50, cfg.getPageSize());
    assertEquals("COMFORTABLE", cfg.getDensity());
    assertFalse(cfg.isCustomized());
    assertEquals(10, cfg.getColumns().size());
    assertTrue(cfg.getColumns().stream().anyMatch(c -> "fullName".equals(c.getKey()) && c.isVisible()));
    assertTrue(
        cfg.getColumns().stream()
            .filter(c -> "status".equals(c.getKey()))
            .findFirst()
            .orElseThrow()
            .isMandatory());
  }

  @Test
  void schoolOverrideCanHideOptionalAndReorder() {
    stubApplicationsPage();
    ListViewConfigEntity school = schoolRow();
    school.setSortBy("fullName");
    school.setSortDir("ASC");
    school.setPageSize(25);
    List<Map<String, Object>> overrides = new ArrayList<>();
    overrides.add(Map.of("key", "fatherName", "visible", false));
    overrides.add(Map.of("key", "status", "visible", false)); // mandatory — ignored
    overrides.add(Map.of("key", "fullName", "sequence", 1, "label", "Applicant"));
    school.setColumns(overrides);
    stubLayers(school);

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    EffectiveListConfig cfg = service.effective("admission.applications", scope);

    assertEquals("SCHOOL", cfg.getResolvedFrom());
    assertEquals("fullName", cfg.getSortBy());
    assertEquals("ASC", cfg.getSortDir());
    assertEquals(25, cfg.getPageSize());
    assertFalse(
        cfg.getColumns().stream()
            .filter(c -> "fatherName".equals(c.getKey()))
            .findFirst()
            .orElseThrow()
            .isVisible());
    ListColumnDef status =
        cfg.getColumns().stream()
            .filter(c -> "status".equals(c.getKey()))
            .findFirst()
            .orElseThrow();
    assertTrue(status.isVisible());
    ListColumnDef name =
        cfg.getColumns().stream()
            .filter(c -> "fullName".equals(c.getKey()))
            .findFirst()
            .orElseThrow();
    assertEquals("Applicant", name.getLabel());
    assertEquals(1, name.getSequence());
    assertEquals("SCHOOL", name.getInheritedFrom());
  }

  @Test
  void inheritanceUserBeatsRoleCampusSchool() {
    stubApplicationsPage();
    ListViewConfigEntity school = schoolRow();
    school.setPageSize(100);
    school.setColumns(List.of(Map.of("key", "fatherName", "visible", false, "locked", true)));

    ListViewConfigEntity campus = new ListViewConfigEntity();
    campus.setOrganizationId("demo-school");
    campus.setBranchId("main");
    campus.setPageKey("admission.applications");
    campus.setScopeKind("CAMPUS");
    campus.setPageSize(50);
    campus.setColumns(List.of(Map.of("key", "mobile", "visible", false)));

    ListViewConfigEntity role = new ListViewConfigEntity();
    role.setOrganizationId("demo-school");
    role.setRoleCode("TEACHER");
    role.setPageKey("admission.applications");
    role.setScopeKind("ROLE");
    role.setSortBy("fullName");
    role.setColumns(List.of(Map.of("key", "rollNo", "label", "Roll")));

    ListViewConfigEntity user = new ListViewConfigEntity();
    user.setOrganizationId("demo-school");
    user.setUserId("u1");
    user.setPageKey("admission.applications");
    user.setScopeKind("USER");
    user.setPageSize(10);
    user.setColumns(
        List.of(
            Map.of("key", "fatherName", "visible", true), // locked by school — ignored
            Map.of("key", "mobile", "visible", true), // unlocked — wins
            Map.of("key", "rollNo", "label", "My Roll")));

    stubLayers(school, campus, role, user);

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "u1", "TEACHER", Set.of());
    EffectiveListConfig cfg = service.effective("admission.applications", scope);

    assertEquals("USER", cfg.getResolvedFrom());
    assertEquals(List.of("SYSTEM", "SCHOOL", "CAMPUS", "ROLE", "USER"), cfg.getInheritanceChain());
    assertEquals(10, cfg.getPageSize());
    assertEquals("fullName", cfg.getSortBy());
    ListColumnDef father = col(cfg, "fatherName");
    assertFalse(father.isVisible());
    assertTrue(father.isLocked());
    assertEquals("SCHOOL", father.getLockedBy());
    assertTrue(col(cfg, "mobile").isVisible());
    assertEquals("My Roll", col(cfg, "rollNo").getLabel());
  }

  @Test
  void viewLockedBlocksLowerScopes() {
    stubApplicationsPage();
    ListViewConfigEntity school = schoolRow();
    school.setLocked(true);
    school.setPageSize(25);
    school.setColumns(List.of(Map.of("key", "fatherName", "visible", false)));

    ListViewConfigEntity user = new ListViewConfigEntity();
    user.setOrganizationId("demo-school");
    user.setUserId("u1");
    user.setPageKey("admission.applications");
    user.setScopeKind("USER");
    user.setPageSize(10);
    user.setColumns(List.of(Map.of("key", "fatherName", "visible", true)));
    stubLayers(school, user);

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "u1", "OWNER", Set.of());
    EffectiveListConfig cfg = service.effective("admission.applications", scope);

    assertTrue(cfg.isViewLocked());
    assertEquals("SCHOOL", cfg.getResolvedFrom());
    assertEquals(25, cfg.getPageSize());
    assertFalse(col(cfg, "fatherName").isVisible());
    assertEquals(List.of("SYSTEM", "SCHOOL"), cfg.getInheritanceChain());
  }

  @Test
  void permissionsHideAdmissionActionsForTeacher() {
    stubApplicationsPage();
    ListViewConfigEntity school = schoolRow();
    school.setActions(
        List.of(
            Map.of("key", "open", "visible", true),
            Map.of("key", "edit", "visible", true),
            Map.of("key", "export", "visible", true)));
    stubLayers(school);

    TenantScope teacher =
        new TenantScope("demo-school", "main", "2025-26", "t1", "TEACHER", Set.of());
    EffectiveListConfig cfg = service.effective("admission.applications", teacher);
    assertFalse(Boolean.TRUE.equals(action(cfg, "edit").get("visible")));
    assertFalse(Boolean.TRUE.equals(action(cfg, "export").get("visible")));
    assertTrue(action(cfg, "open").get("visible") == null || Boolean.TRUE.equals(action(cfg, "open").get("visible")));
  }

  @Test
  void getPageReturnsCatalogColumns() {
    stubApplicationsPage();
    ListPageDef page = service.getPage("admission.applications");
    assertEquals("Applications", page.getTitle());
    assertEquals("/admin/admission", page.getRoutePath());
    assertEquals(10, page.getColumns().size());
  }

  @Test
  void schoolOverrideAppliesDensityWidthAlign() {
    stubApplicationsPage();
    ListViewConfigEntity school = schoolRow();
    school.setPageSize(25);
    school.setPayload(Map.of("density", "COMPACT"));
    school.setColumns(
        List.of(
            Map.of("key", "fullName", "width", "12rem", "align", "center", "label", "Applicant")));
    stubLayers(school);

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    EffectiveListConfig cfg = service.effective("admission.applications", scope);

    assertTrue(cfg.isCustomized());
    assertEquals("COMPACT", cfg.getDensity());
    ListColumnDef name = col(cfg, "fullName");
    assertEquals("12rem", name.getWidth());
    assertEquals("center", name.getAlign());
    assertEquals("Applicant", name.getLabel());
  }

  @Test
  void saveSchoolConfigPersistsSanitizedOverridesAndLocks() {
    stubApplicationsPage();
    final List<ListViewConfigEntity> held = new ArrayList<>();
    when(views.findByOrganizationIdAndPageKey(eq("demo-school"), eq("admission.applications")))
        .thenAnswer(inv -> List.copyOf(held));
    when(views.save(any()))
        .thenAnswer(
            inv -> {
              ListViewConfigEntity e = inv.getArgument(0);
              held.clear();
              held.add(e);
              return e;
            });

    SchoolListConfigSaveRequest req = new SchoolListConfigSaveRequest();
    req.setPageSize(25);
    req.setDensity("SPACIOUS");
    req.setSortBy("fullName");
    req.setSortDir("ASC");
    req.setLocked(true);
    req.setColumns(
        List.of(
            Map.of(
                "key",
                "fullName",
                "visible",
                true,
                "sequence",
                1,
                "width",
                "10rem",
                "align",
                "left",
                "locked",
                true),
            Map.of("key", "fatherName", "visible", false, "sequence", 2),
            Map.of("key", "status", "visible", false, "sequence", 3),
            Map.of("key", "unknownCol", "visible", true)));

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    EffectiveListConfig cfg = service.saveSchoolConfig("admission.applications", scope, req);

    ArgumentCaptor<ListViewConfigEntity> cap = ArgumentCaptor.forClass(ListViewConfigEntity.class);
    verify(views).save(cap.capture());
    ListViewConfigEntity saved = cap.getValue();
    assertEquals("SCHOOL", saved.getScopeKind());
    assertTrue(saved.isLocked());
    assertEquals(25, saved.getPageSize());
    assertEquals("SPACIOUS", saved.getPayload().get("density"));
    assertEquals(3, saved.getColumns().size());
    assertTrue(
        saved.getColumns().stream()
            .anyMatch(
                c -> "status".equals(c.get("key")) && Boolean.TRUE.equals(c.get("visible"))));
    assertTrue(
        saved.getColumns().stream()
            .anyMatch(c -> "fullName".equals(c.get("key")) && Boolean.TRUE.equals(c.get("locked"))));
    assertEquals("SCHOOL", cfg.getResolvedFrom());
    assertEquals("SPACIOUS", cfg.getDensity());
    assertTrue(cfg.isCustomized());
    assertTrue(cfg.isViewLocked());
    assertTrue(col(cfg, "fullName").isLocked());
  }

  @Test
  void saveSchoolConfigForbiddenForTeacher() {
    stubApplicationsPage();
    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "t1", "TEACHER", Set.of());
    assertThrows(
        ResponseStatusException.class,
        () -> service.saveSchoolConfig("admission.applications", scope, new SchoolListConfigSaveRequest()));
  }

  @Test
  void resetSchoolConfigDeletesOverride() {
    stubApplicationsPage();
    ListViewConfigEntity school = schoolRow();
    school.setId(9L);
    when(views.findByOrganizationIdAndPageKey(eq("demo-school"), eq("admission.applications")))
        .thenReturn(List.of(school))
        .thenReturn(List.of());

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "ADMIN", Set.of());
    EffectiveListConfig cfg = service.resetSchoolConfig("admission.applications", scope);

    verify(views).delete(school);
    assertEquals("SYSTEM", cfg.getResolvedFrom());
    assertFalse(cfg.isCustomized());
  }

  @Test
  void userSaveSkipsLockedColumns() {
    stubApplicationsPage();
    ListViewConfigEntity school = schoolRow();
    school.setColumns(List.of(Map.of("key", "fatherName", "visible", false, "locked", true)));
    final List<ListViewConfigEntity> held = new ArrayList<>(List.of(school));
    when(views.findByOrganizationIdAndPageKey(eq("demo-school"), eq("admission.applications")))
        .thenAnswer(inv -> List.copyOf(held));
    when(views.save(any()))
        .thenAnswer(
            inv -> {
              ListViewConfigEntity e = inv.getArgument(0);
              held.removeIf(x -> "USER".equals(x.getScopeKind()));
              held.add(e);
              return e;
            });

    SchoolListConfigSaveRequest req = new SchoolListConfigSaveRequest();
    req.setPageSize(10);
    req.setColumns(
        List.of(
            Map.of("key", "fatherName", "visible", true),
            Map.of("key", "mobile", "visible", false)));

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "u1", "OWNER", Set.of());
    service.saveUserConfig("admission.applications", scope, req);

    ArgumentCaptor<ListViewConfigEntity> cap = ArgumentCaptor.forClass(ListViewConfigEntity.class);
    verify(views).save(cap.capture());
    assertEquals("USER", cap.getValue().getScopeKind());
    assertEquals(1, cap.getValue().getColumns().size());
    assertEquals("mobile", cap.getValue().getColumns().get(0).get("key"));
  }

  @Test
  void saveScopedConfigRecordsAuditAndIsolatesTenants() {
    stubApplicationsPage();
    when(views.findByOrganizationIdAndPageKey(eq("demo-school"), eq("admission.applications")))
        .thenReturn(List.of());
    when(views.findByOrganizationIdAndPageKey(eq("other-school"), eq("admission.applications")))
        .thenReturn(List.of());
    when(views.save(any(ListViewConfigEntity.class)))
        .thenAnswer(inv -> inv.getArgument(0));

    TenantScope demo =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    SchoolListConfigSaveRequest req = new SchoolListConfigSaveRequest();
    req.setPageSize(25);
    req.setColumns(List.of(Map.of("key", "fullName", "visible", true, "sequence", 1)));
    service.saveSchoolConfig("admission.applications", demo, req);

    verify(auditClient)
        .recordChange(
            eq("LIST_VIEW_CONFIG"),
            eq("admission.applications|SCHOOL|-|-"),
            isNull(),
            any(),
            any());

    // Other org has no overrides — effective stays SYSTEM and never sees demo rows.
    TenantScope other =
        new TenantScope("other-school", "main", "2025-26", "admin", "OWNER", Set.of());
    EffectiveListConfig otherCfg = service.effective("admission.applications", other);
    assertEquals("SYSTEM", otherCfg.getResolvedFrom());
    verify(views).findByOrganizationIdAndPageKey(eq("other-school"), eq("admission.applications"));
  }

  @Test
  void auditEntityKeyEncodesScopeParts() {
    assertEquals(
        "students.directory|CAMPUS|main|-",
        ListConfigService.auditEntityKey("students.directory", "CAMPUS", "main", null));
    assertEquals(
        "admission.applications|ROLE|-|TEACHER",
        ListConfigService.auditEntityKey("admission.applications", "ROLE", null, "TEACHER"));
  }

  @Test
  void hiddenColumnsRemainInEffectiveForExportAllowList() {
    // D7 — UI hide must not drop the column from the effective catalog used by exporters.
    stubApplicationsPage();
    ListViewConfigEntity school = schoolRow();
    school.setColumns(List.of(Map.of("key", "fatherName", "visible", false)));
    stubLayers(school);

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    EffectiveListConfig cfg = service.effective("admission.applications", scope);
    ListColumnDef father = col(cfg, "fatherName");
    assertFalse(father.isVisible());
    assertTrue(
        cfg.getColumns().stream().anyMatch(c -> "fatherName".equals(c.getKey())),
        "hidden columns stay in effective.columns for export ≠ hide");
  }

  private void stubLayers(ListViewConfigEntity... layers) {
    when(views.findByOrganizationIdAndPageKey(eq("demo-school"), eq("admission.applications")))
        .thenReturn(List.of(layers));
  }

  private static ListViewConfigEntity schoolRow() {
    ListViewConfigEntity school = new ListViewConfigEntity();
    school.setOrganizationId("demo-school");
    school.setPageKey("admission.applications");
    school.setScopeKind("SCHOOL");
    return school;
  }

  private static ListColumnDef col(EffectiveListConfig cfg, String key) {
    return cfg.getColumns().stream().filter(c -> key.equals(c.getKey())).findFirst().orElseThrow();
  }

  private static Map<String, Object> action(EffectiveListConfig cfg, String key) {
    return cfg.getActions().stream()
        .filter(a -> key.equals(String.valueOf(a.get("key"))))
        .findFirst()
        .orElseThrow();
  }

  private void stubApplicationsPage() {
    ListPageRegistryEntity page = new ListPageRegistryEntity();
    page.setPageKey("admission.applications");
    page.setModuleKey("admission");
    page.setRoutePath("/admin/admission");
    page.setTitle("Applications");
    page.setFeatureFlag("FEATURE_ADMISSION");
    page.setDefaultSortBy("updatedAt");
    page.setDefaultSortDir("DESC");
    page.setDefaultPageSize(50);
    page.setSupportsExport(true);
    page.setActive(true);
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("filters", List.of(Map.of("key", "status", "visible", true)));
    payload.put("actions", List.of(Map.of("key", "open")));
    page.setPayload(payload);
    when(pages.findByPageKey("admission.applications")).thenReturn(Optional.of(page));

    List<ListColumnRegistryEntity> cols = new ArrayList<>();
    cols.add(col("admissionNo", "Admission No.", "FORM", 10, false, false));
    cols.add(col("rollNo", "Roll No.", "FORM", 20, false, false));
    cols.add(col("fullName", "Student Name", "FORM", 30, true, false));
    cols.add(col("fatherName", "Father Name", "FORM", 40, false, false));
    cols.add(col("classApplied", "Class", "FORM", 50, true, false));
    cols.add(col("sectionLetter", "Section", "FORM", 60, false, false));
    cols.add(col("mobile", "Mobile", "FORM", 70, false, false));
    cols.add(col("status", "Status", "ENTITY", 80, true, true));
    cols.add(col("step", "Step", "ENTITY", 90, false, true));
    cols.add(col("updatedAt", "Updated", "ENTITY", 100, true, true));
    when(columns.findByPageKeyOrderByDefaultSequenceAsc("admission.applications")).thenReturn(cols);
  }

  private static ListColumnRegistryEntity col(
      String key, String label, String source, int seq, boolean sortable, boolean mandatory) {
    ListColumnRegistryEntity e = new ListColumnRegistryEntity();
    e.setPageKey("admission.applications");
    e.setColumnKey(key);
    e.setLabelDefault(label);
    e.setDataType("TEXT");
    e.setSource(source);
    e.setFormFieldKey("FORM".equals(source) ? key : null);
    e.setDefaultVisible(true);
    e.setDefaultSequence(seq);
    e.setSortable(sortable);
    e.setMandatory(mandatory);
    e.setPayload(new LinkedHashMap<>());
    if ("status".equals(key)) {
      e.getPayload().put("kind", "status");
    } else if ("step".equals(key)) {
      e.getPayload().put("kind", "step");
    } else if ("updatedAt".equals(key)) {
      e.getPayload().put("kind", "updatedAt");
    }
    return e;
  }
}
