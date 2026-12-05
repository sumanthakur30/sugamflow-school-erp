package com.sugamflow.school.formbuilder.publicform;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Pure helpers for public custom form config embedded in form payload. */
public final class PublicFormRules {

  public static final Set<String> GATEWAYS = Set.of("RAZORPAY", "EASEBUZZ", "SIMULATED");

  private PublicFormRules() {}

  public static String normalizeSlug(String raw) {
    String value = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9-]+", "-");
    value = value.replaceAll("^-+|-+$", "");
    if (value.isBlank()) {
      throw new IllegalArgumentException("Public form slug is required");
    }
    if (value.length() > 64) {
      throw new IllegalArgumentException("Public form slug must be 64 characters or fewer");
    }
    return value;
  }

  public static String normalizeGateway(String raw) {
    String value =
        raw == null || raw.isBlank() ? "SIMULATED" : raw.trim().toUpperCase(Locale.ROOT);
    if (!GATEWAYS.contains(value)) {
      throw new IllegalArgumentException("Unsupported payment gateway: " + raw);
    }
    return value;
  }

  @SuppressWarnings("unchecked")
  public static Map<String, Object> readConfig(Map<String, Object> payload) {
    Object raw = payload == null ? null : payload.get("publicConfig");
    Map<String, Object> cfg =
        raw instanceof Map<?, ?> m ? new LinkedHashMap<>((Map<String, Object>) m) : new LinkedHashMap<>();
    boolean enabled = Boolean.TRUE.equals(cfg.get("enabled"));
    cfg.put("enabled", enabled);
    cfg.put("slug", String.valueOf(cfg.getOrDefault("slug", "")));
    cfg.put("leadSync", !Boolean.FALSE.equals(cfg.get("leadSync")));
    cfg.put("createApplication", Boolean.TRUE.equals(cfg.get("createApplication")));
    cfg.put("paymentEnabled", Boolean.TRUE.equals(cfg.get("paymentEnabled")));
    cfg.put(
        "paymentGateway",
        normalizeGateway(String.valueOf(cfg.getOrDefault("paymentGateway", "SIMULATED"))));
    cfg.put("paymentAmount", decimalOr(cfg.get("paymentAmount"), BigDecimal.ZERO));
    cfg.put("paymentLabel", String.valueOf(cfg.getOrDefault("paymentLabel", "Registration fee")));
    return cfg;
  }

  public static Map<String, Object> writeConfig(Map<String, Object> incoming) {
    Map<String, Object> cfg = new LinkedHashMap<>();
    boolean enabled = Boolean.TRUE.equals(incoming.get("enabled"));
    cfg.put("enabled", enabled);
    String slug =
        enabled
            ? normalizeSlug(String.valueOf(incoming.getOrDefault("slug", "")))
            : String.valueOf(incoming.getOrDefault("slug", "")).trim().toLowerCase(Locale.ROOT);
    cfg.put("slug", slug);
    cfg.put("leadSync", !Boolean.FALSE.equals(incoming.get("leadSync")));
    cfg.put("createApplication", Boolean.TRUE.equals(incoming.get("createApplication")));
    boolean payment = Boolean.TRUE.equals(incoming.get("paymentEnabled"));
    cfg.put("paymentEnabled", payment);
    cfg.put(
        "paymentGateway",
        normalizeGateway(String.valueOf(incoming.getOrDefault("paymentGateway", "SIMULATED"))));
    BigDecimal amount = decimalOr(incoming.get("paymentAmount"), BigDecimal.ZERO);
    if (payment && amount.compareTo(BigDecimal.ZERO) <= 0) {
      throw new IllegalArgumentException("Payment amount must be greater than zero when enabled");
    }
    cfg.put("paymentAmount", amount);
    cfg.put(
        "paymentLabel",
        blankTo(String.valueOf(incoming.getOrDefault("paymentLabel", "")), "Registration fee"));
    return cfg;
  }

  public static boolean matchesSlug(Map<String, Object> payload, String slug) {
    Map<String, Object> cfg = readConfig(payload);
    if (!Boolean.TRUE.equals(cfg.get("enabled"))) {
      return false;
    }
    String configured = String.valueOf(cfg.getOrDefault("slug", ""));
    return configured.equalsIgnoreCase(slug == null ? "" : slug.trim());
  }

  private static BigDecimal decimalOr(Object raw, BigDecimal fallback) {
    if (raw == null || String.valueOf(raw).isBlank()) {
      return fallback;
    }
    if (raw instanceof BigDecimal bd) {
      return bd;
    }
    if (raw instanceof Number n) {
      return BigDecimal.valueOf(n.doubleValue());
    }
    try {
      return new BigDecimal(String.valueOf(raw).trim());
    } catch (NumberFormatException ex) {
      return fallback;
    }
  }

  private static String blankTo(String raw, String fallback) {
    return raw == null || raw.isBlank() ? fallback : raw.trim();
  }
}
