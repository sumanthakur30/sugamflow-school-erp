package com.sugamflow.school.admission.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.util.Map;
import org.junit.jupiter.api.Test;

class PublicCustomFormPaymentIntentTest {

  @Test
  @SuppressWarnings("unchecked")
  void buildsSimulatedAndGatewayIntents() throws Exception {
    Method method =
        PublicCustomFormService.class.getDeclaredMethod(
            "buildPaymentIntent",
            String.class,
            BigDecimal.class,
            String.class,
            String.class,
            String.class,
            Map.class);
    method.setAccessible(true);
    Map<String, Object> simulated =
        (Map<String, Object>)
            method.invoke(
                null,
                "SIMULATED",
                new BigDecimal("100.00"),
                "PF-1",
                "Asha",
                "99999",
                Map.of("email", "a@x.com"));
    assertEquals("SIMULATED", simulated.get("gateway"));
    assertTrue(((Map<?, ?>) simulated.get("checkout")).containsKey("simulatedCheckoutUrl"));

    Map<String, Object> easebuzz =
        (Map<String, Object>)
            method.invoke(
                null,
                "EASEBUZZ",
                new BigDecimal("250.00"),
                "PF-2",
                "Asha",
                "99999",
                Map.of());
    assertEquals("EASEBUZZ", easebuzz.get("gateway"));
    assertEquals("EASEBUZZ_CHECKOUT", ((Map<?, ?>) easebuzz.get("checkout")).get("mode"));
  }
}