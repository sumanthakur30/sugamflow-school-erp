package com.sugamflow.school.fee.finance;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.Map;
import org.junit.jupiter.api.Test;

class GatewaySurchargeRulesTest {

  @Test
  void noSurchargeWhenDisabled() {
    Map<String, Object> result =
        GatewaySurchargeRules.apply(
            new BigDecimal("1000"),
            Map.of("surchargeEnabled", false),
            Map.of(),
            true);
    assertEquals(new BigDecimal("1000.00"), result.get("chargedAmount"));
    assertFalse((Boolean) result.get("passThrough"));
  }

  @Test
  void percentPlusFlatWhenPassThrough() {
    Map<String, Object> result =
        GatewaySurchargeRules.apply(
            new BigDecimal("1000"),
            Map.of(
                "surchargeEnabled", true,
                "passSurchargeToPayer", true,
                "surchargePercent", 2,
                "surchargeFlat", 5),
            Map.of(),
            false);
    assertTrue((Boolean) result.get("passThrough"));
    assertEquals(new BigDecimal("25.00"), result.get("surchargeAmount"));
    assertEquals(new BigDecimal("1025.00"), result.get("chargedAmount"));
  }

  @Test
  void requestFlagCanEnablePassThrough() {
    Map<String, Object> result =
        GatewaySurchargeRules.apply(
            new BigDecimal("500"),
            Map.of("surchargeEnabled", true, "surchargePercent", 1),
            Map.of("passSurchargeToPayer", false),
            true);
    assertEquals(new BigDecimal("505.00"), result.get("chargedAmount"));
  }
}
