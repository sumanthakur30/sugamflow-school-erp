package com.sugamflow.school.formbuilder.customfield;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class CustomFieldServiceTest {

  private static final String ORG = "demo-school";

  private final List<CustomFieldEntity> store = new ArrayList<>();
  private CustomFieldService service;

  @BeforeEach
  void setUp() {
    CustomFieldRepository repo = mock(CustomFieldRepository.class);
    when(repo.save(any(CustomFieldEntity.class)))
        .thenAnswer(
            inv -> {
              CustomFieldEntity row = inv.getArgument(0);
              if (!store.contains(row)) {
                store.add(row);
              }
              return row;
            });
    when(repo.findByOrganizationIdAndEntityTypeAndFieldKey(anyString(), anyString(), anyString()))
        .thenAnswer(
            inv ->
                store.stream()
                    .filter(
                        r ->
                            r.getOrganizationId().equals(inv.getArgument(0))
                                && r.getEntityType().equals(inv.getArgument(1))
                                && r.getFieldKey().equals(inv.getArgument(2)))
                    .findFirst());
    when(repo.countByOrganizationIdAndEntityTypeAndStatus(anyString(), anyString(), anyString()))
        .thenAnswer(
            inv ->
                store.stream()
                    .filter(
                        r ->
                            r.getOrganizationId().equals(inv.getArgument(0))
                                && r.getEntityType().equals(inv.getArgument(1))
                                && r.getStatus().equals(inv.getArgument(2)))
                    .count());
    when(repo.findByOrganizationIdAndEntityTypeAndStatusOrderBySortOrderAscFieldKeyAsc(
            anyString(), anyString(), anyString()))
        .thenAnswer(
            inv ->
                store.stream()
                    .filter(
                        r ->
                            r.getOrganizationId().equals(inv.getArgument(0))
                                && r.getStatus().equals(inv.getArgument(2)))
                    .toList());
    when(repo.findByOrganizationIdAndEntityTypeOrderBySortOrderAscFieldKeyAsc(anyString(), anyString()))
        .thenAnswer(inv -> List.copyOf(store));
    service = new CustomFieldService(repo, 2);
  }

  private static Map<String, Object> field(String key, String type) {
    return Map.of("key", key, "label", "Label " + key, "type", type);
  }

  @Test
  void createsFieldsAndGovernmentIdsDefaultToSensitive() {
    Map<String, Object> created = service.create(ORG, "STUDENT", "u1", field("samagra", "SAMAGRA_ID"));
    assertEquals("SAMAGRA_ID", created.get("type"));
    assertEquals(true, created.get("sensitive"));
    assertEquals("ACTIVE", created.get("status"));
    assertEquals(1, service.list(ORG, "STUDENT", false).size());
  }

  @Test
  void rejectsDuplicateKeysAndInvalidDefinitions() {
    service.create(ORG, "STUDENT", "u1", field("house", "TEXT"));
    CustomFieldException dup =
        assertThrows(CustomFieldException.class, () -> service.create(ORG, "STUDENT", "u1", field("house", "TEXT")));
    assertEquals("DUPLICATE_KEY", dup.code());
    CustomFieldException noOptions =
        assertThrows(CustomFieldException.class, () -> service.create(ORG, "STUDENT", "u1", field("club", "DROPDOWN")));
    assertEquals("INVALID_DEFINITION", noOptions.code());
    assertEquals(HttpStatus.BAD_REQUEST, noOptions.status());
  }

  @Test
  void enforcesQuotaAndArchiveFreesASlot() {
    service.create(ORG, "STUDENT", "u1", field("one", "TEXT"));
    service.create(ORG, "STUDENT", "u1", field("two", "TEXT"));
    CustomFieldException quota =
        assertThrows(CustomFieldException.class, () -> service.create(ORG, "STUDENT", "u1", field("three", "TEXT")));
    assertEquals("QUOTA_EXCEEDED", quota.code());
    assertEquals(HttpStatus.CONFLICT, quota.status());
    assertEquals(0L, service.quota(ORG, "STUDENT").get("remaining"));

    service.archive(ORG, "STUDENT", "u1", "one");
    assertEquals(1, service.list(ORG, "STUDENT", false).size());
    service.create(ORG, "STUDENT", "u1", field("three", "TEXT"));
    CustomFieldException restore =
        assertThrows(CustomFieldException.class, () -> service.restore(ORG, "STUDENT", "u1", "one"));
    assertEquals("QUOTA_EXCEEDED", restore.code());
  }

  @Test
  void typeCannotChangeButLabelCan() {
    service.create(ORG, "STUDENT", "u1", field("house", "TEXT"));
    CustomFieldException locked =
        assertThrows(CustomFieldException.class, () -> service.update(ORG, "STUDENT", "u1", "house", field("house", "NUMBER")));
    assertEquals("TYPE_LOCKED", locked.code());
    Map<String, Object> updated =
        service.update(ORG, "STUDENT", "u1", "house", Map.of("label", "House name", "type", "TEXT"));
    assertEquals("House name", updated.get("label"));
  }

  @Test
  void visibleWhenMustReferenceAnExistingField() {
    Map<String, Object> dependent =
        Map.of(
            "key", "bus_stop", "label", "Bus stop", "type", "TEXT",
            "visibleWhenKey", "uses_bus", "visibleWhenValues", List.of("true"));
    assertThrows(CustomFieldException.class, () -> service.create(ORG, "STUDENT", "u1", dependent));
    service.create(ORG, "STUDENT", "u1", field("uses_bus", "YES_NO"));
    service.create(ORG, "STUDENT", "u1", dependent);
    assertTrue(service.list(ORG, "STUDENT", false).stream().anyMatch(f -> "bus_stop".equals(f.get("key"))));
  }

  @Test
  void unknownEntityAndMissingFieldAreRejected() {
    assertEquals(
        "UNKNOWN_ENTITY",
        assertThrows(CustomFieldException.class, () -> service.list(ORG, "EMPLOYEE", false)).code());
    assertEquals(
        "NOT_FOUND",
        assertThrows(CustomFieldException.class, () -> service.archive(ORG, "STUDENT", "u1", "nope")).code());
  }

  @Test
  void typeCatalogListsFourteenTypes() {
    assertEquals(14, CustomFieldService.typeCatalog().size());
    long govIds = CustomFieldService.typeCatalog().stream().filter(t -> Boolean.TRUE.equals(t.get("governmentId"))).count();
    assertEquals(4, govIds);
  }
}
