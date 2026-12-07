package com.sugamflow.school.settings.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.model.listconfig.ListSavedViewDef;
import com.sugamflow.school.settings.model.listconfig.ListSavedViewSaveRequest;
import com.sugamflow.school.settings.persistence.entity.ListPageRegistryEntity;
import com.sugamflow.school.settings.persistence.entity.ListSavedViewEntity;
import com.sugamflow.school.settings.persistence.repo.ListPageRegistryRepository;
import com.sugamflow.school.settings.persistence.repo.ListSavedViewRepository;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.web.server.ResponseStatusException;

class ListSavedViewServiceTest {

  private ListPageRegistryRepository pages;
  private ListSavedViewRepository views;
  private ListSavedViewService service;

  @BeforeEach
  void setUp() {
    pages = mock(ListPageRegistryRepository.class);
    views = mock(ListSavedViewRepository.class);
    service = new ListSavedViewService(pages, views);
    ListPageRegistryEntity page = new ListPageRegistryEntity();
    page.setPageKey("admission.applications");
    when(pages.findByPageKey("admission.applications")).thenReturn(Optional.of(page));
  }

  @Test
  void createPersistsSanitizedPayload() {
    when(views.findByOrganizationIdAndPageKeyAndOwnerUserIdAndNameIgnoreCase(
            eq("demo-school"), eq("admission.applications"), eq("u1"), eq("My desk")))
        .thenReturn(Optional.empty());
    when(views.save(any(ListSavedViewEntity.class)))
        .thenAnswer(
            inv -> {
              ListSavedViewEntity e = inv.getArgument(0);
              e.setId(42L);
              return e;
            });

    ListSavedViewSaveRequest req = new ListSavedViewSaveRequest();
    req.setName("My desk");
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put(
        "columns",
        List.of(Map.of("key", "fullName", "visible", true, "sequence", 10)));
    payload.put("sortBy", "updatedAt");
    payload.put("sortDir", "DESC");
    payload.put("pageSize", 25);
    req.setPayload(payload);

    ListSavedViewDef def = service.create("admission.applications", teacher(), req);
    assertEquals(42L, def.getId());
    assertEquals("My desk", def.getName());
    assertTrue(def.isOwnedByMe());

    ArgumentCaptor<ListSavedViewEntity> cap = ArgumentCaptor.forClass(ListSavedViewEntity.class);
    verify(views).save(cap.capture());
    assertEquals(25, cap.getValue().getPayload().get("pageSize"));
  }

  @Test
  void deleteRequiresOwner() {
    ListSavedViewEntity entity = new ListSavedViewEntity();
    entity.setId(7L);
    entity.setOrganizationId("demo-school");
    entity.setPageKey("admission.applications");
    entity.setOwnerUserId("other");
    entity.setName("Shared");
    when(views.findByIdAndOrganizationId(7L, "demo-school")).thenReturn(Optional.of(entity));

    assertThrows(
        ResponseStatusException.class,
        () -> service.delete("admission.applications", 7L, teacher()));
  }

  private static TenantScope teacher() {
    return new TenantScope("demo-school", "main", null, "u1", "TEACHER", Set.of());
  }
}
