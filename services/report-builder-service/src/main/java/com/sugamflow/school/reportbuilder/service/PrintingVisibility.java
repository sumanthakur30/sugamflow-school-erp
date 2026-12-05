package com.sugamflow.school.reportbuilder.service;

import java.util.Locale;
import java.util.Map;

/**
 * Maps report template keys onto {@code module_settings.printing} document visibility flags
 * (ShowLogo / ShowAddress / ShowAffiliation / ShowWatermark / ShowName). Defaults match
 * SettingsConfigService seeding: logo/address/affiliation/name on, watermark off.
 */
public final class PrintingVisibility {

  public enum Role {
    LOGO,
    ADDRESS,
    AFFILIATION,
    NAME,
    WATERMARK,
    OTHER
  }

  public record Flags(
      boolean showLogo,
      boolean showAddress,
      boolean showAffiliation,
      boolean showWatermark,
      boolean showName) {
    public static Flags defaults() {
      return new Flags(true, true, true, false, true);
    }

    /** Backward-compatible 4-flag constructor (name defaults on). */
    public Flags(
        boolean showLogo, boolean showAddress, boolean showAffiliation, boolean showWatermark) {
      this(showLogo, showAddress, showAffiliation, showWatermark, true);
    }
  }

  private PrintingVisibility() {}

  /** Printing matrix document key for a template, or empty when no row applies. */
  public static String documentKeyForTemplate(String templateKey) {
    if (templateKey == null || templateKey.isBlank()) {
      return "";
    }
    String key = templateKey.trim().toLowerCase(Locale.ROOT);
    if ("admission_form".equals(key)) {
      return "admissionForm";
    }
    if ("id_card".equals(key) || "staff_id_card".equals(key) || "teacher_id_card".equals(key)) {
      return "idCard";
    }
    if ("admit_card".equals(key)) {
      return "admitCard";
    }
    if ("fee_receipt".equals(key) || key.contains("receipt")) {
      return "receipt";
    }
    if (key.contains("marksheet")
        || key.contains("report_card")
        || key.contains("grade_sheet")
        || key.contains("transcript")) {
      return "marksheet";
    }
    if (key.contains("transfer")
        || key.contains("migration")
        || key.contains("bonafide")
        || key.contains("character")
        || "certificate".equals(key)
        || key.contains("degree")) {
      return "transferCertificate";
    }
    return "";
  }

  public static Flags fromSettings(String templateKey, Map<String, Object> printingSettings) {
    String doc = documentKeyForTemplate(templateKey);
    if (doc.isBlank()) {
      return Flags.defaults();
    }
    Map<String, Object> settings = printingSettings == null ? Map.of() : printingSettings;
    if ("admissionForm".equals(doc)) {
      // AM-8: admission form uses ShowName (school name) instead of ShowAffiliation.
      return new Flags(
          bool(settings, doc + "ShowLogo", true),
          bool(settings, doc + "ShowAddress", true),
          true,
          bool(settings, doc + "ShowWatermark", false),
          bool(settings, doc + "ShowName", true));
    }
    return new Flags(
        bool(settings, doc + "ShowLogo", true),
        bool(settings, doc + "ShowAddress", true),
        bool(settings, doc + "ShowAffiliation", true),
        bool(settings, doc + "ShowWatermark", false),
        true);
  }

  /** Infer chrome role from element role/bind/text so visibility toggles affect existing seeds. */
  public static Role roleOf(Map<String, Object> el) {
    if (el == null) {
      return Role.OTHER;
    }
    String role = String.valueOf(el.getOrDefault("role", "")).trim().toLowerCase(Locale.ROOT);
    if (!role.isBlank()) {
      return switch (role) {
        case "logo" -> Role.LOGO;
        case "address" -> Role.ADDRESS;
        case "affiliation" -> Role.AFFILIATION;
        case "name", "schoolname", "school_name" -> Role.NAME;
        case "watermark" -> Role.WATERMARK;
        default -> Role.OTHER;
      };
    }
    String hay =
        (String.valueOf(el.getOrDefault("bind", ""))
                + " "
                + String.valueOf(el.getOrDefault("text", "")))
            .toLowerCase(Locale.ROOT);
    if (hay.contains("logo")) {
      return Role.LOGO;
    }
    if (hay.contains("schoolname") || hay.contains("organizationname") || hay.contains("school.name")) {
      return Role.NAME;
    }
    if (hay.contains("affiliation") || hay.contains("board")) {
      return Role.AFFILIATION;
    }
    if (hay.contains("address") || hay.contains("reportheader")) {
      return Role.ADDRESS;
    }
    if (hay.contains("watermark")) {
      return Role.WATERMARK;
    }
    return Role.OTHER;
  }

  public static boolean isVisible(Role role, Flags flags) {
    if (role == null || flags == null) {
      return true;
    }
    return switch (role) {
      case LOGO -> flags.showLogo();
      case ADDRESS -> flags.showAddress();
      case AFFILIATION -> flags.showAffiliation();
      case NAME -> flags.showName();
      case WATERMARK -> flags.showWatermark();
      case OTHER -> true;
    };
  }

  private static boolean bool(Map<String, Object> settings, String key, boolean defaultValue) {
    Object raw = settings.get(key);
    if (raw == null) {
      return defaultValue;
    }
    if (raw instanceof Boolean b) {
      return b;
    }
    String text = String.valueOf(raw).trim().toLowerCase(Locale.ROOT);
    if (text.isEmpty()) {
      return defaultValue;
    }
    if ("true".equals(text) || "1".equals(text) || "yes".equals(text) || "on".equals(text)) {
      return true;
    }
    if ("false".equals(text) || "0".equals(text) || "no".equals(text) || "off".equals(text)) {
      return false;
    }
    return defaultValue;
  }
}
