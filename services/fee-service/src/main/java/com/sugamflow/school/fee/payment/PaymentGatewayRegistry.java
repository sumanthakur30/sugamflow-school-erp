package com.sugamflow.school.fee.payment;

import com.sugamflow.school.fee.config.FeeProperties;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Resolves SIMULATED / RAZORPAY / EASEBUZZ from provider definition + fee.payment.mode. */
@Component
public class PaymentGatewayRegistry {

  private final FeeProperties properties;
  private final SimulatedPaymentAdapter simulated;
  private final RazorpayPaymentAdapter razorpay;
  private final EasebuzzPaymentAdapter easebuzz;

  public PaymentGatewayRegistry(
      FeeProperties properties,
      SimulatedPaymentAdapter simulated,
      RazorpayPaymentAdapter razorpay,
      EasebuzzPaymentAdapter easebuzz) {
    this.properties = properties;
    this.simulated = simulated;
    this.razorpay = razorpay;
    this.easebuzz = easebuzz;
  }

  public PaymentGatewayAdapter resolve(Map<String, Object> providerDefinition) {
    String mode = normalize(properties.getPayment().getMode());
    if ("simulate".equals(mode) || "simulated".equals(mode)) {
      return simulated;
    }
    String adapter =
        providerDefinition == null
            ? "SIMULATED"
            : normalize(String.valueOf(providerDefinition.getOrDefault("adapter", "SIMULATED")));
    if ("easebuzz".equals(adapter) && easebuzz.isConfigured()) {
      return easebuzz;
    }
    if ("razorpay".equals(adapter) && razorpay.isConfigured()) {
      return razorpay;
    }
    if ("auto".equals(mode) || mode.isBlank()) {
      if ("easebuzz".equals(adapter) && easebuzz.isConfigured()) {
        return easebuzz;
      }
      if ("razorpay".equals(adapter) && razorpay.isConfigured()) {
        return razorpay;
      }
      return simulated;
    }
    if ("easebuzz".equals(mode) || "easebuzz".equals(adapter)) {
      return easebuzz;
    }
    if ("razorpay".equals(mode) || "razorpay".equals(adapter)) {
      return razorpay;
    }
    return simulated;
  }

  public PaymentGatewayAdapter byKey(String adapterKey) {
    String key = normalize(adapterKey);
    if ("easebuzz".equals(key)) {
      return easebuzz;
    }
    if ("razorpay".equals(key)) {
      return razorpay;
    }
    return simulated;
  }

  public List<String> availableAdapters() {
    List<String> out = new ArrayList<>();
    out.add("SIMULATED");
    if (razorpay.isConfigured()) {
      out.add("RAZORPAY");
    }
    if (easebuzz.isConfigured()) {
      out.add("EASEBUZZ");
    }
    return out;
  }

  private static String normalize(String raw) {
    return raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
  }
}
