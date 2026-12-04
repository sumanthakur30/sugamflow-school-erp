package com.sugamflow.school.formbuilder.version;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.formbuilder.service.FormDefinitionService;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class FormVersionServiceTest {

  private static final String ORG = "demo-school";
  private static final String KEY = "student_master";

  private final List<FormVersionEntity> store = new ArrayList<>();
  private FormDefinitionService forms;
  private FormVersionService service;

  @BeforeEach
  void setUp() {
    FormVersionRepository repo = mock(FormVersionRepository.class);
    when(repo.save(any(FormVersionEntity.class)))
        .thenAnswer(
            inv -> {
              FormVersionEntity row = inv.getArgument(0);
              if (!store.contains(row)) {
                store.add(row);
              }
              return row;
            });
    when(repo.findByOrganizationIdAndFormKeyOrderByVersionDesc(anyString(), anyString()))
        .thenAnswer(
            inv ->
                store.stream()
                    .filter(r -> r.getOrganizationId().equals(inv.getArgument(0)) && r.getFormKey().equals(inv.getArgument(1)))
                    .sorted((a, b) -> Integer.compare(b.getVersion(), a.getVersion()))
                    .toList());
    when(repo.findByOrganizationIdAndFormKeyAndVersion(anyString(), anyString(), anyInt()))
        .thenAnswer(
            inv ->
                store.stream()
                    .filter(
                        r ->
                            r.getOrganizationId().equals(inv.getArgument(0))
                                && r.getFormKey().equals(inv.getArgument(1))
                                && r.getVersion() == (int) inv.getArgument(2))
                    .findFirst());
    forms = mock(FormDefinitionService.class);
    when(forms.get(ORG, KEY)).thenReturn(liveForm());
    when(forms.save(eq(ORG), eq(KEY), any())).thenAnswer(inv -> inv.getArgument(2));
    service = new FormVersionService(repo, forms);
  }

  private static Map<String, Object> liveForm() {
    Map<String, Object> field = new LinkedHashMap<>(Map.of("key", "name", "label", "Name", "type", "TEXTBOX"));
    Map<String, Object> section = new LinkedHashMap<>(Map.of("title", "Main", "fields", new ArrayList<>(List.of(field))));
    return new LinkedHashMap<>(Map.of("formKey", KEY, "sections", new ArrayList<>(List.of(section))));
  }

  @Test
  void draftCopiesTheLiveFormWithoutTouchingIt() {
    Map<String, Object> draft = service.createDraft(ORG, KEY, Map.of("changeNote", "first"), "u1");
    assertEquals(1, draft.get("version"));
    assertEquals("DRAFT", draft.get("status"));
    assertEquals("SINGLE", draft.get("layoutMode"));
    verify(forms, never()).save(anyString(), anyString(), any());
  }

  @Test
  void draftNumbersIncreaseAndPayloadIsAnIndependentCopy() {
    service.createDraft(ORG, KEY, Map.of(), "u1");
    Map<String, Object> second = service.createDraft(ORG, KEY, Map.of(), "u1");
    assertEquals(2, second.get("version"));
    assertEquals(false, store.get(0).getPayload() == store.get(1).getPayload());
  }

  @Test
  void publishingUnscopedVersionWritesLiveFormAndArchivesPreviousLive() {
    service.createDraft(ORG, KEY, Map.of(), "u1");
    service.publish(ORG, KEY, 1, "owner");
    service.createDraft(ORG, KEY, Map.of("layoutMode", "TABS"), "u1");
    Map<String, Object> published = service.publish(ORG, KEY, 2, "owner");

    assertEquals("PUBLISHED", published.get("status"));
    assertEquals(true, published.get("live"));
    assertEquals("ARCHIVED", store.get(0).getStatus());
    verify(forms, org.mockito.Mockito.times(2)).save(eq(ORG), eq(KEY), any());
  }

  @Test
  void publishingScopedVersionLeavesLiveFormAndOtherScopesAlone() {
    service.createDraft(ORG, KEY, Map.of(), "u1");
    service.publish(ORG, KEY, 1, "owner");
    service.createDraft(ORG, KEY, Map.of("branchId", "b1"), "u1");
    service.publish(ORG, KEY, 2, "owner");

    assertEquals("PUBLISHED", store.get(0).getStatus());
    assertEquals("PUBLISHED", store.get(1).getStatus());
    verify(forms, org.mockito.Mockito.times(1)).save(eq(ORG), eq(KEY), any());
  }

  @Test
  void publishedVersionCannotBeEditedOrRepublished() {
    service.createDraft(ORG, KEY, Map.of(), "u1");
    service.publish(ORG, KEY, 1, "owner");
    FormVersionException edit =
        assertThrows(FormVersionException.class, () -> service.updateDraft(ORG, KEY, 1, Map.of("changeNote", "x")));
    assertEquals("NOT_EDITABLE", edit.code());
    assertThrows(FormVersionException.class, () -> service.publish(ORG, KEY, 1, "owner"));
  }

  @Test
  void liveVersionCannotBeArchivedButScopedOneCan() {
    service.createDraft(ORG, KEY, Map.of(), "u1");
    service.publish(ORG, KEY, 1, "owner");
    FormVersionException live = assertThrows(FormVersionException.class, () -> service.archive(ORG, KEY, 1));
    assertEquals("LIVE_VERSION", live.code());

    service.createDraft(ORG, KEY, Map.of("branchId", "b1"), "u1");
    service.publish(ORG, KEY, 2, "owner");
    assertEquals("ARCHIVED", service.archive(ORG, KEY, 2).get("status"));
    assertEquals("ARCHIVED", service.archive(ORG, KEY, 2).get("status"));
  }

  @Test
  void resolvePrefersMostSpecificScopeThenFallsBackToLive() {
    Map<String, Object> beforeAny = service.resolve(ORG, KEY, "b1", "s1");
    assertEquals("LIVE", beforeAny.get("source"));

    service.createDraft(ORG, KEY, Map.of(), "u1");
    service.publish(ORG, KEY, 1, "owner");
    service.createDraft(ORG, KEY, Map.of("branchId", "b1"), "u1");
    service.publish(ORG, KEY, 2, "owner");
    service.createDraft(ORG, KEY, Map.of("branchId", "b1", "academicSessionId", "s1"), "u1");
    service.publish(ORG, KEY, 3, "owner");

    assertEquals(3, service.resolve(ORG, KEY, "b1", "s1").get("version"));
    assertEquals(2, service.resolve(ORG, KEY, "b1", "s9").get("version"));
    assertEquals(1, service.resolve(ORG, KEY, "b9", "s9").get("version"));
    assertEquals(1, service.resolve(ORG, KEY, null, null).get("version"));
  }

  @Test
  void invalidPayloadIsRejectedAtDraftTime() {
    FormVersionException ex =
        assertThrows(
            FormVersionException.class,
            () -> service.createDraft(ORG, KEY, Map.of("payload", Map.of("sections", List.of())), "u1"));
    assertEquals("INVALID_FORM", ex.code());
  }

  @Test
  void missingVersionIs404() {
    FormVersionException ex = assertThrows(FormVersionException.class, () -> service.get(ORG, KEY, 7));
    assertEquals("VERSION_NOT_FOUND", ex.code());
    assertEquals(Optional.empty(), store.stream().findAny());
  }
}
