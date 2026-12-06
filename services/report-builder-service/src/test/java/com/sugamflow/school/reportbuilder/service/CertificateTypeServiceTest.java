package com.sugamflow.school.reportbuilder.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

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
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.stubbing.Answer;

@ExtendWith(MockitoExtension.class)
class CertificateTypeServiceTest {

  private static final TenantScope ORG_A =
      new TenantScope("org-a", "main", "2025-26", "admin-a", "ADMIN");
  private static final TenantScope ORG_B =
      new TenantScope("org-b", "main", "2025-26", "admin-b", "ADMIN");

  @Mock private CertificateTypeRepository repo;
  @Mock private ReportTemplateService templates;
  @Mock private ConfigEngineClient engines;

  private final Map<String, CertificateTypeEntity> store = new ConcurrentHashMap<>();

  private CertificateTypeService service;
  private CertificateTypeThumbnailRenderer thumbnails;

  @BeforeEach
  void setUp() {
    store.clear();
    thumbnails = new CertificateTypeThumbnailRenderer();
    service = new CertificateTypeService(repo, templates, engines, thumbnails);
    lenient()
        .when(engines.isFeatureEnabled(any(), eq(ReportTemplateService.FEATURE_REPORT_BUILDER)))
        .thenReturn(true);
    lenient()
        .when(templates.get(anyString(), anyString()))
        .thenAnswer(
            inv -> {
              String key = inv.getArgument(1);
              Map<String, Object> t = new LinkedHashMap<>();
              t.put("templateKey", key);
              t.put("name", key);
              if ("id_card".equals(key) || key.contains("identity") || key.contains("badge")) {
                t.put("layout", Map.of("width", 324, "height", 204, "units", "px", "paper", "CR80"));
                t.put(
                    "elements",
                    List.of(
                        Map.of(
                            "type", "box", "x", 0, "y", 0, "width", 324, "height", 36,
                            "fillColor", "#0E3A5D", "borderWidth", 0, "z", 1),
                        Map.of(
                            "type", "heading", "text", "{{context.organizationName}}",
                            "x", 40, "y", 8, "width", 260, "height", 16, "color", "#FFFFFF",
                            "bold", true, "z", 2),
                        Map.of(
                            "type", "image", "x", 8, "y", 48, "width", 48, "height", 64,
                            "borderWidth", 1, "z", 2),
                        Map.of(
                            "type", "qr", "x", 258, "y", 74, "width", 48, "height", 48, "z", 3)));
              } else {
                t.put("layout", Map.of("width", 794, "height", 1123, "units", "px", "paper", "A4"));
                t.put(
                    "elements",
                    List.of(
                        Map.of(
                            "type", "heading", "text", key, "x", 40, "y", 40, "width", 400,
                            "height", 28, "z", 1)));
              }
              return t;
            });
    lenient().when(templates.save(anyString(), anyString(), any())).thenAnswer(inv -> inv.getArgument(2));

    lenient()
        .when(repo.countByOrganizationId(anyString()))
        .thenAnswer(
            inv ->
                store.values().stream()
                    .filter(r -> inv.getArgument(0).equals(r.getOrganizationId()))
                    .count());
    lenient()
        .when(repo.existsByOrganizationIdAndTypeKey(anyString(), anyString()))
        .thenAnswer(inv -> store.containsKey(key(inv.getArgument(0), inv.getArgument(1))));
    lenient()
        .when(repo.findByOrganizationIdAndTypeKey(anyString(), anyString()))
        .thenAnswer(
            inv -> Optional.ofNullable(store.get(key(inv.getArgument(0), inv.getArgument(1)))));
    lenient()
        .when(repo.findByOrganizationIdOrderByUpdatedAtDesc(anyString()))
        .thenAnswer(
            (Answer<List<CertificateTypeEntity>>)
                inv -> {
                  String org = inv.getArgument(0);
                  List<CertificateTypeEntity> rows = new ArrayList<>();
                  for (CertificateTypeEntity row : store.values()) {
                    if (org.equals(row.getOrganizationId())) {
                      rows.add(row);
                    }
                  }
                  rows.sort(
                      Comparator.comparing(
                              CertificateTypeEntity::getUpdatedAt,
                              Comparator.nullsLast(Comparator.naturalOrder()))
                          .reversed());
                  return rows;
                });
    lenient()
        .when(repo.findByOrganizationIdAndTemplateKey(anyString(), anyString()))
        .thenAnswer(
            (Answer<List<CertificateTypeEntity>>)
                inv -> {
                  String org = inv.getArgument(0);
                  String templateKey = inv.getArgument(1);
                  List<CertificateTypeEntity> rows = new ArrayList<>();
                  for (CertificateTypeEntity row : store.values()) {
                    if (org.equals(row.getOrganizationId())
                        && templateKey.equals(row.getTemplateKey())) {
                      rows.add(row);
                    }
                  }
                  return rows;
                });
    lenient()
        .when(repo.save(any(CertificateTypeEntity.class)))
        .thenAnswer(
            inv -> {
              CertificateTypeEntity row = inv.getArgument(0);
              if (row.getId() == null) {
                row.setId(UUID.randomUUID());
              }
              store.put(key(row.getOrganizationId(), row.getTypeKey()), row);
              return row;
            });

    TenantContext.set(ORG_A);
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void listSeedsFourPublishedTypesForOrg() {
    Map<String, Object> page = service.list(null, null, 0, 10);
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> items = (List<Map<String, Object>>) page.get("items");
    assertEquals(5, page.get("totalElements"));
    assertEquals(5, items.size());
    assertTrue(items.stream().anyMatch(i -> "bonafide".equals(i.get("typeKey"))));
    assertTrue(items.stream().anyMatch(i -> "character_certificate".equals(i.get("typeKey"))));
    assertTrue(items.stream().anyMatch(i -> "transfer_certificate".equals(i.get("typeKey"))));
    assertTrue(items.stream().anyMatch(i -> "id_card".equals(i.get("typeKey"))));
    assertTrue(items.stream().anyMatch(i -> "staff_id_card".equals(i.get("typeKey"))));
    assertTrue(
        items.stream()
            .allMatch(i -> CertificateTypeService.STATUS_PUBLISHED.equals(i.get("status"))));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> themes = (List<Map<String, Object>>) page.get("themes");
    assertNotNull(themes);
    assertEquals(2, themes.size());
  }

  @Test
  void createWithFormalThemePointsAtFormalTemplateKey() {
    service.list(null, null, 0, 10);
    when(templates.get(eq("org-a"), eq("appreciation_formal"))).thenReturn(null);
    when(templates.get(eq("org-a"), eq("appreciation")))
        .thenReturn(
            Map.of(
                "templateKey",
                "appreciation",
                "name",
                "appreciation",
                "elements",
                List.of(Map.of("type", "heading", "text", "Appreciation"))));

    Map<String, Object> created =
        service.create(
            Map.of(
                "typeKey", "appreciation",
                "title", "Appreciation",
                "category", "Other",
                "status", "DRAFT",
                "theme", "formal"));
    assertEquals("appreciation_formal", created.get("templateKey"));
    assertEquals("formal", created.get("theme"));
    assertEquals(true, created.get("themesSupported"));
    verify(templates).save(eq("org-a"), eq("appreciation_formal"), any());
  }

  @Test
  void updateThemeSwitchesTemplateKeyWithoutTouchingIdentity() {
    service.list(null, null, 0, 10);
    when(templates.get(eq("org-a"), eq("bonafide_formal"))).thenReturn(null);

    Map<String, Object> updated = service.update("bonafide", Map.of("theme", "formal"));
    assertEquals("bonafide_formal", updated.get("templateKey"));
    assertEquals("formal", updated.get("theme"));

    Map<String, Object> idCard = service.update("id_card", Map.of("theme", "formal"));
    assertEquals("id_card", idCard.get("templateKey"));
    assertEquals(false, idCard.get("themesSupported"));
  }

  @Test
  void createRejectsDuplicateKeyInSameOrg() {
    service.list(null, null, 0, 10);
    assertThrows(
        IllegalArgumentException.class,
        () -> service.create(Map.of("typeKey", "bonafide", "title", "Dup")));
  }

  @Test
  void seedsAreIsolatedPerOrganization() {
    Map<String, Object> aPage = service.list(null, null, 0, 10);
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> aItems = (List<Map<String, Object>>) aPage.get("items");
    String aBonafideId =
        aItems.stream()
            .filter(i -> "bonafide".equals(i.get("typeKey")))
            .map(i -> String.valueOf(i.get("id")))
            .findFirst()
            .orElseThrow();

    TenantContext.set(ORG_B);
    Map<String, Object> bPage = service.list(null, null, 0, 10);
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> bItems = (List<Map<String, Object>>) bPage.get("items");
    String bBonafideId =
        bItems.stream()
            .filter(i -> "bonafide".equals(i.get("typeKey")))
            .map(i -> String.valueOf(i.get("id")))
            .findFirst()
            .orElseThrow();

    assertEquals(5, aPage.get("totalElements"));
    assertEquals(5, bPage.get("totalElements"));
    assertNotEquals(aBonafideId, bBonafideId);
    assertEquals(10, store.size());
  }

  @Test
  void getDoesNotLeakOtherTenantRows() {
    service.list(null, null, 0, 10);
    service.create(
        Map.of(
            "typeKey", "appreciation",
            "title", "Appreciation",
            "category", "Other",
            "status", "DRAFT",
            "templateKey", "appreciation"));

    TenantContext.set(ORG_B);
    service.list(null, null, 0, 10);
    IllegalArgumentException ex =
        assertThrows(IllegalArgumentException.class, () -> service.get("appreciation"));
    assertTrue(ex.getMessage().contains("not found"));
  }

  @Test
  void archiveHidesFromIssueableList() {
    service.list(null, null, 0, 10);
    service.archive("bonafide");
    List<Map<String, Object>> issueable = service.listIssueable();
    assertTrue(issueable.stream().noneMatch(i -> "bonafide".equals(i.get("typeKey"))));
    assertEquals(4, issueable.size());
  }

  @Test
  void searchAndPagerFilterWithinTenant() {
    service.list(null, null, 0, 10);
    Map<String, Object> page = service.list("character", null, 0, 10);
    assertEquals(1, page.get("totalElements"));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> items = (List<Map<String, Object>>) page.get("items");
    assertEquals("character_certificate", items.get(0).get("typeKey"));

    Map<String, Object> paged = service.list(null, null, 0, 2);
    assertEquals(5, paged.get("totalElements"));
    assertEquals(2, ((List<?>) paged.get("items")).size());
    assertEquals(0, paged.get("page"));
    assertEquals(2, paged.get("size"));
    assertEquals(true, paged.get("hasNext"));
  }

  @Test
  void updateCannotTouchOtherOrg() {
    service.list(null, null, 0, 10);
    TenantContext.set(ORG_B);
    assertThrows(
        IllegalArgumentException.class,
        () -> service.update("id_card", Map.of("title", "Hacked")));
    verify(templates, never()).save(eq("org-a"), anyString(), any());
  }

  @Test
  void createClonesTemplateWhenMissing() {
    when(templates.get(eq("org-a"), eq("appreciation"))).thenReturn(null);
    when(templates.get(eq("org-a"), eq("certificate")))
        .thenReturn(
            Map.of(
                "templateKey",
                "certificate",
                "name",
                "certificate",
                "elements",
                List.of(Map.of("type", "heading", "text", "Certificate"))));
    when(templates.save(eq("org-a"), eq("appreciation"), any()))
        .thenAnswer(inv -> inv.getArgument(2));

    CertificateTypeEntity seed = new CertificateTypeEntity();
    seed.setId(UUID.randomUUID());
    seed.setOrganizationId("org-a");
    seed.setTypeKey("bonafide");
    seed.setTitle("Bonafide Certificate");
    seed.setCategory("Academic");
    seed.setStatus(CertificateTypeService.STATUS_PUBLISHED);
    seed.setTemplateKey("bonafide");
    seed.setCreatedAt(Instant.now());
    seed.setUpdatedAt(Instant.now());
    store.put(key("org-a", "bonafide"), seed);

    Map<String, Object> created =
        service.create(
            Map.of(
                "typeKey", "appreciation",
                "title", "Certificate of Appreciation",
                "category", "Other",
                "status", "DRAFT"));
    assertEquals("appreciation", created.get("templateKey"));
    assertEquals("/admin/reports?template=appreciation", created.get("designerPath"));
    verify(templates).save(eq("org-a"), eq("appreciation"), any());
  }

  @Test
  void listFiltersByIdentityCategory() {
    service.list(null, null, 0, 10);
    Map<String, Object> page = service.list(null, null, "Identity", 0, 10);
    assertEquals(2, page.get("totalElements"));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> items = (List<Map<String, Object>>) page.get("items");
    assertTrue(items.stream().anyMatch(i -> "id_card".equals(i.get("typeKey"))));
    assertTrue(items.stream().anyMatch(i -> "staff_id_card".equals(i.get("typeKey"))));
    assertTrue(items.stream().allMatch(i -> "Identity".equals(i.get("category"))));
  }

  @Test
  void createClonesFromIdCardWhenRequested() {
    when(templates.get(eq("org-a"), eq("staff_badge"))).thenReturn(null);

    service.list(null, null, 0, 10);
    Map<String, Object> created =
        service.create(
            Map.of(
                "typeKey", "staff_badge",
                "title", "Staff Badge",
                "category", "Identity",
                "status", "DRAFT",
                "templateKey", "staff_badge",
                "cloneFromTemplateKey", "id_card"));
    assertEquals("staff_badge", created.get("templateKey"));
    assertEquals("Identity", created.get("category"));
    assertNotNull(created.get("thumbnailBase64"));
    assertFalse(String.valueOf(created.get("thumbnailBase64")).isBlank());
    verify(templates).save(eq("org-a"), eq("staff_badge"), any());
  }

  @Test
  void seedsIncludeGeneratedThumbnails() {
    Map<String, Object> page = service.list(null, null, 0, 10);
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> items = (List<Map<String, Object>>) page.get("items");
    assertTrue(
        items.stream()
            .allMatch(
                i ->
                    i.get("thumbnailBase64") != null
                        && !String.valueOf(i.get("thumbnailBase64")).isBlank()));
    Map<String, Object> idCard =
        items.stream().filter(i -> "id_card".equals(i.get("typeKey"))).findFirst().orElseThrow();
    assertTrue(String.valueOf(idCard.get("thumbnailBase64")).length() > 80);
  }

  @Test
  void identityCloneKeepsUniqueTypeKeyPerOrg() {
    service.list(null, null, 0, 10);
    Map<String, Object> a =
        service.create(
            Map.of(
                "typeKey", "identity_card_blue",
                "title", "Identity Card Blue",
                "category", "Identity",
                "status", "PUBLISHED",
                "templateKey", "identity_card_blue",
                "cloneFromTemplateKey", "id_card"));
    assertEquals("identity_card_blue", a.get("typeKey"));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            service.create(
                Map.of(
                    "typeKey", "identity_card_blue",
                    "title", "Dup",
                    "category", "Identity",
                    "templateKey", "identity_card_blue_2")));

    TenantContext.set(ORG_B);
    service.list(null, null, 0, 10);
    Map<String, Object> b =
        service.create(
            Map.of(
                "typeKey", "identity_card_blue",
                "title", "Identity Card Blue",
                "category", "Identity",
                "status", "PUBLISHED",
                "templateKey", "identity_card_blue",
                "cloneFromTemplateKey", "id_card"));
    assertEquals("identity_card_blue", b.get("typeKey"));
    assertNotEquals(a.get("id"), b.get("id"));
    assertNotNull(b.get("thumbnailBase64"));
  }

  private static String key(String org, String typeKey) {
    return org + "::" + typeKey;
  }
}
