package com.sugamflow.school.fee.finance;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Map;
import org.junit.jupiter.api.Test;

class ReceiptPresetRulesTest {

  @Test
  void normalizesThermalPresetsAndDefaultsToA4() {
    assertEquals("THERMAL_3", ReceiptPresetRules.normalize("thermal_3", "A4"));
    assertEquals("A4", ReceiptPresetRules.normalize("weird", "A4"));
    assertEquals("THERMAL_2", ReceiptPresetRules.normalize(null, "THERMAL_2"));
  }

  @Test
  void resolveIncludesWidthAndQr() {
    Map<String, Object> resolved = ReceiptPresetRules.resolve("THERMAL_2", "A4", true, false);
    assertEquals(58, resolved.get("widthMm"));
    assertEquals(true, resolved.get("qrEnabled"));
    assertEquals("_thermal_2", resolved.get("templateSuffix"));
  }

  @Test
  void qrFallsBackToSettingWhenOverrideMissing() {
    assertTrue(ReceiptPresetRules.qrEnabled(true, null));
    assertFalse(ReceiptPresetRules.qrEnabled(false, null));
    assertTrue(ReceiptPresetRules.qrEnabled(false, true));
  }

  @Test
  void catalogHasFourPresets() {
    assertEquals(4, ReceiptPresetRules.catalog().size());
  }
}
