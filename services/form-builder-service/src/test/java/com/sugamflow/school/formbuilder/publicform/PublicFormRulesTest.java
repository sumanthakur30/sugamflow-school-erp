package com.sugamflow.school.formbuilder.publicform;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.Map;
import org.junit.jupiter.api.Test;

class PublicFormRulesTest {

  @Test
  void writesAndMatchesSlug() {
    Map<String, Object> cfg =
        PublicFormRules.writeConfig(
            Map.of(
                "enabled", true,
                "slug", " Grade-1 Open ",
                "leadSync", true,
                "paymentEnabled", true,
                "paymentGateway", "razorpay",
                "paymentAmount", "250"));
    assertEquals("grade-1-open", cfg.get("slug"));
    assertEquals("RAZORPAY", cfg.get("paymentGateway"));
    assertEquals(0, new BigDecimal("250").compareTo((BigDecimal) cfg.get("paymentAmount")));
    assertTrue(PublicFormRules.matchesSlug(Map.of("publicConfig", cfg), "grade-1-open"));
    assertFalse(PublicFormRules.matchesSlug(Map.of("publicConfig", cfg), "other"));
  }

  @Test
  void rejectsBlankSlugWhenEnabled() {
    assertThrows(
        IllegalArgumentException.class,
        () -> PublicFormRules.writeConfig(Map.of("enabled", true, "slug", "  ")));
  }
}
