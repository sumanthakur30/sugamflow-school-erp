package com.sugamflow.school.student.inventory;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class InventoryRulesTest {

  @Test
  void normalizesSkuAndRejectsBlank() {
    assertEquals("PEN-001", InventoryRules.normalizeSku(" pen-001 "));
    assertThrows(IllegalArgumentException.class, () -> InventoryRules.normalizeSku(" "));
  }

  @Test
  void appliesStockMovements() {
    assertEquals(
        new BigDecimal("15.00"),
        InventoryRules.applyMovement(new BigDecimal("10"), "IN", new BigDecimal("5")));
    assertEquals(
        new BigDecimal("7.00"),
        InventoryRules.applyMovement(new BigDecimal("10"), "OUT", new BigDecimal("3")));
    assertEquals(
        new BigDecimal("12.00"),
        InventoryRules.applyMovement(new BigDecimal("10"), "ADJUST", new BigDecimal("12")));
    assertThrows(
        IllegalArgumentException.class,
        () -> InventoryRules.applyMovement(new BigDecimal("2"), "ISSUE", new BigDecimal("5")));
  }

  @Test
  void detectsLowStock() {
    assertTrue(InventoryRules.isLowStock(new BigDecimal("2"), new BigDecimal("5")));
    assertTrue(InventoryRules.isLowStock(new BigDecimal("5"), new BigDecimal("5")));
    assertFalse(InventoryRules.isLowStock(new BigDecimal("6"), new BigDecimal("5")));
  }
}
