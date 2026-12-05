package com.sugamflow.school.fee.finance;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** A4 and thermal receipt print presets for fee collections. */
public final class ReceiptPresetRules {

  public static final String PRESET_A4 = "A4";
  public static final String PRESET_THERMAL_2 = "THERMAL_2";
  public static final String PRESET_THERMAL_3 = "THERMAL_3";
  public static final String PRESET_THERMAL_4 = "THERMAL_4";

  private static final Set<String> PRESETS =
      Set.of(PRESET_A4, PRESET_THERMAL_2, PRESET_THERMAL_3, PRESET_THERMAL_4);

  private ReceiptPresetRules() {}

  public static String normalize(String raw, String fallback) {
    String value = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
    if (PRESETS.contains(value)) {
      return value;
    }
    String def = fallback == null ? "" : fallback.trim().toUpperCase(Locale.ROOT);
    return PRESETS.contains(def) ? def : PRESET_A4;
  }

  public static boolean qrEnabled(Object setting, Boolean requestOverride) {
    if (requestOverride != null) {
      return requestOverride;
    }
    if (setting instanceof Boolean b) {
      return b;
    }
    if (setting == null) {
      return true;
    }
    return !"false".equalsIgnoreCase(String.valueOf(setting).trim());
  }

  public static Map<String, Object> resolve(String presetRaw, String fallback, Boolean qrOverride, Object qrSetting) {
    String preset = normalize(presetRaw, fallback);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("preset", preset);
    out.put("paper", paperOf(preset));
    out.put("widthMm", widthMm(preset));
    out.put("qrEnabled", qrEnabled(qrSetting, qrOverride));
    out.put("templateSuffix", templateSuffix(preset));
    out.put("label", labelOf(preset));
    return out;
  }

  public static List<Map<String, Object>> catalog() {
    return List.of(
        resolve(PRESET_A4, PRESET_A4, null, true),
        resolve(PRESET_THERMAL_2, PRESET_A4, null, true),
        resolve(PRESET_THERMAL_3, PRESET_A4, null, true),
        resolve(PRESET_THERMAL_4, PRESET_A4, null, true));
  }

  private static String paperOf(String preset) {
    return PRESET_A4.equals(preset) ? "A4" : "THERMAL";
  }

  private static int widthMm(String preset) {
    return switch (preset) {
      case PRESET_THERMAL_2 -> 58;
      case PRESET_THERMAL_3 -> 80;
      case PRESET_THERMAL_4 -> 112;
      default -> 210;
    };
  }

  private static String templateSuffix(String preset) {
    return switch (preset) {
      case PRESET_THERMAL_2 -> "_thermal_2";
      case PRESET_THERMAL_3 -> "_thermal_3";
      case PRESET_THERMAL_4 -> "_thermal_4";
      default -> "";
    };
  }

  private static String labelOf(String preset) {
    return switch (preset) {
      case PRESET_THERMAL_2 -> "2\" Thermal";
      case PRESET_THERMAL_3 -> "3\" Thermal";
      case PRESET_THERMAL_4 -> "4\" Thermal";
      default -> "A4";
    };
  }
}
