package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** IC-CFG-2 — idCardOrder merge / sort / cap (D4). */
class IdCardLineOrderTest {

  private record Field(String key, Integer idCardOrder) implements IdCardLineOrder.OrderedField {}

  @Test
  void parseOrderAcceptsNumbersAndNumericStrings() {
    assertEquals(3, IdCardLineOrder.parseOrder(3));
    assertEquals(2, IdCardLineOrder.parseOrder("2"));
    assertEquals(4, IdCardLineOrder.parseOrder(4.0));
    assertNull(IdCardLineOrder.parseOrder(null));
    assertNull(IdCardLineOrder.parseOrder(""));
    assertNull(IdCardLineOrder.parseOrder("nope"));
  }

  @Test
  void mergeOrderPrefersLowerDefined() {
    assertEquals(1, IdCardLineOrder.mergeOrder(1, 5));
    assertEquals(2, IdCardLineOrder.mergeOrder(null, 2));
    assertEquals(3, IdCardLineOrder.mergeOrder(3, null));
    assertNull(IdCardLineOrder.mergeOrder(null, null));
  }

  @Test
  void sortedHonorsIdCardOrderWhenAnySet() {
    List<Field> fields =
        List.of(
            new Field("admissionNo", 2),
            new Field("bloodGroup", 0),
            new Field("mobile", null),
            new Field("classApplied", 1));
    assertTrue(IdCardLineOrder.hasAnyOrder(fields));
    List<Field> sorted = IdCardLineOrder.sorted(fields);
    assertEquals(
        List.of("bloodGroup", "classApplied", "admissionNo", "mobile"),
        sorted.stream().map(Field::key).toList());
  }

  @Test
  void sortedKeepsAbsorbOrderWhenNoOrders() {
    List<Field> fields = new ArrayList<>();
    fields.add(new Field("admissionNo", null));
    fields.add(new Field("mobile", null));
    assertFalse(IdCardLineOrder.hasAnyOrder(fields));
    assertEquals(
        List.of("admissionNo", "mobile"),
        IdCardLineOrder.sorted(fields).stream().map(Field::key).toList());
  }

  @Test
  void guardianNameCanonicalizesToGuardianFullName() {
    assertEquals("guardianFullName", IdCardLineOrder.canonicalKey("guardianName"));
    assertEquals("guardianFullName", IdCardLineOrder.canonicalKey("guardianFullName"));
    assertTrue(IdCardLineOrder.isAliasOf("guardianName", "guardianFullName"));
  }

  @Test
  void capLinesTruncatesAtEight() {
    List<String> lines = new ArrayList<>();
    for (int i = 0; i < 12; i++) {
      lines.add("L" + i);
    }
    List<String> capped = IdCardLineOrder.capLines(lines);
    assertEquals(IdCardLineOrder.MAX_ID_CARD_LINES, capped.size());
    assertEquals("L0", capped.get(0));
    assertEquals("L7", capped.get(7));
  }
}
