package com.sugamflow.school.fee.finance;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/** Payment gateway surcharge pass-through for fee payment intents. */
public final class GatewaySurchargeRules {

  private GatewaySurchargeRules() {}

  public static Map<String, Object> apply(
      BigDecimal baseAmount,
      Map<String, Object> provider,
      Map<String, Object> settings,
      boolean passThroughRequested) {
    BigDecimal amount = scale(baseAmount == null ? BigDecimal.ZERO : baseAmount);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("baseAmount", amount);
    out.put("surchargeAmount", BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
    out.put("chargedAmount", amount);
    out.put("passThrough", false);
    out.put("ratePercent", BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP));
    out.put("flatAmount", BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
    if (amount.compareTo(BigDecimal.ZERO) <= 0) {
      return out;
    }
    boolean enabled = bool(provider.get("surchargeEnabled"), bool(settings.get("gatewaySurchargeEnabled"), false));
    boolean passThrough =
        passThroughRequested
            || bool(provider.get("passSurchargeToPayer"), bool(settings.get("passSurchargeToPayer"), false));
    if (!enabled || !passThrough) {
      out.put("passThrough", false);
      return out;
    }
    BigDecimal rate = decimal(provider.get("surchargePercent"), decimal(settings.get("gatewaySurchargePercent"), BigDecimal.ZERO));
    BigDecimal flat = decimal(provider.get("surchargeFlat"), decimal(settings.get("gatewaySurchargeFlat"), BigDecimal.ZERO));
    if (rate.compareTo(BigDecimal.ZERO) < 0) {
      rate = BigDecimal.ZERO;
    }
    if (flat.compareTo(BigDecimal.ZERO) < 0) {
      flat = BigDecimal.ZERO;
    }
    BigDecimal percentPart =
        amount.multiply(rate).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
    BigDecimal surcharge = percentPart.add(flat).setScale(2, RoundingMode.HALF_UP);
    BigDecimal charged = amount.add(surcharge).setScale(2, RoundingMode.HALF_UP);
    out.put("surchargeAmount", surcharge);
    out.put("chargedAmount", charged);
    out.put("passThrough", true);
    out.put("ratePercent", rate.setScale(4, RoundingMode.HALF_UP));
    out.put("flatAmount", flat.setScale(2, RoundingMode.HALF_UP));
    out.put("mode", str(provider.get("surchargeMode"), "PERCENT_PLUS_FLAT").toUpperCase(Locale.ROOT));
    return out;
  }

  private static BigDecimal scale(BigDecimal value) {
    return value.setScale(2, RoundingMode.HALF_UP);
  }

  private static BigDecimal decimal(Object raw, BigDecimal fallback) {
    if (raw == null) {
      return fallback;
    }
    try {
      return new BigDecimal(String.valueOf(raw).trim());
    } catch (Exception ex) {
      return fallback;
    }
  }

  private static boolean bool(Object raw, boolean fallback) {
    if (raw instanceof Boolean b) {
      return b;
    }
    if (raw == null) {
      return fallback;
    }
    String value = String.valueOf(raw).trim();
    if (value.isEmpty()) {
      return fallback;
    }
    return "true".equalsIgnoreCase(value) || "1".equals(value) || "yes".equalsIgnoreCase(value);
  }

  private static String str(Object raw, String fallback) {
    if (raw == null) {
      return fallback;
    }
    String value = String.valueOf(raw).trim();
    return value.isEmpty() || "null".equalsIgnoreCase(value) ? fallback : value;
  }
}
