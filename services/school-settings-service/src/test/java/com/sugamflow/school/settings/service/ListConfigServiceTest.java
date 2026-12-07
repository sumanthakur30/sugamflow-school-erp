package com.sugamflow.school.settings.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ListConfigServiceTest {

  private ListPageRegistryRepository pages;
  private ListColumnRegistryRepository columns;
  private ListViewConfigRepository views;
  private ListConfigService service;

  @BeforeEach
  void setUp() {
    pages = mock(ListPageRegistryRepository.class);
    columns = mock(ListColumnRegistryRepository.class);
    views = mock(ListViewConfigRepository.class);
    service = new ListConfigService(pages, columns, views);
  }

  @Test
  void effectiveUsesSystemDefaults() {
    stubApplicationsPage();
    when(views
            .findByOrganizationIdAndPageKeyAndScopeKindAndBranchIdIsNullAndRoleCodeIsNullAndUserIdIsNull(
                "demo-school", "admission.applications", "SCHOOL"))
        .thenReturn(Optional.empty());

    TenantScope scope =
        new TenantScope("demo-school", "main", "2025-26", "admin", "OWNER", Set.of());
    EffectiveListConfig cfg = service.effective("admission.applications", scope);

    assertEquals("SYSTEM", cfg.getResolvedFrom());
    assertEquals("updatedAt", cfg.getSortBy());
    assertEquals("DESC", cfg.getSortDir());
    assertEquals(50, cfg.getPageSize());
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
    ListViewConfigEntity school = new ListViewConfigEntity();
    school.setOrganizationId("demo-school");
    school.setPageKey("admission.applications");
    school.setScopeKind("SCHOOL");
    school.setSortBy("fullName");
    school.setSortDir("ASC");
    school.setPageSize(25);
    List<Map<String, Object>> overrides = new ArrayList<>();
    overrides.add(Map.of("key", "fatherName", "visible", false));
    overrides.add(Map.of("key", "status", "visible", false)); // mandatory — ignored
    overrides.add(Map.of("key", "fullName", "sequence", 1, "label", "Applicant"));
    school.setColumns(overrides);
    when(views
            .findByOrganizationIdAndPageKeyAndScopeKindAndBranchIdIsNullAndRoleCodeIsNullAndUserIdIsNull(
                "demo-school", "admission.applications", "SCHOOL"))
        .thenReturn(Optional.of(school));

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
  }

  @Test
  void getPageReturnsCatalogColumns() {
    stubApplicationsPage();
    ListPageDef page = service.getPage("admission.applications");
    assertEquals("Applications", page.getTitle());
    assertEquals("/admin/admission", page.getRoutePath());
    assertEquals(10, page.getColumns().size());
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
