package com.sugamflow.school.reportbuilder.service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * DOC-3 — Classic / Formal certificate layout themes as {@code report_template} key variants.
 * Certificate Types point {@code templateKey} at the chosen variant (no separate theme engine).
 */
public final class CertificateThemeCatalog {

  public static final String CLASSIC = "classic";
  public static final String FORMAL = "formal";

  public static final String CLASSIC_LAYOUT = "cert-classic-v1";
  public static final String FORMAL_LAYOUT = "cert-formal-v1";

  private CertificateThemeCatalog() {}

  public static List<Map<String, Object>> themes() {
    return List.of(
        theme(CLASSIC, "Classic", "Clean school certificate with chrome header, frame, and signature."),
        theme(FORMAL, "Formal", "Ornate bordered certificate with centered title and seal block."));
  }

  /**
   * Maps a certificate type base key + theme → template key. Identity/CR80 keys stay unchanged.
   * Formal uses {@code {base}_formal}; Classic uses the base key.
   */
  public static String resolveTemplateKey(String typeOrBaseKey, String theme) {
    String base = normalizeBase(typeOrBaseKey);
    if (base.isBlank() || isIdentityKey(base)) {
      return base;
    }
    String t = theme == null ? CLASSIC : theme.trim().toLowerCase(Locale.ROOT);
    if (FORMAL.equals(t)) {
      return base.endsWith("_formal") ? base : base + "_formal";
    }
    // classic (default)
    return stripFormalSuffix(base);
  }

  public static String inferTheme(String templateKey) {
    String key = templateKey == null ? "" : templateKey.trim().toLowerCase(Locale.ROOT);
    if (key.endsWith("_formal") || key.contains("formal")) {
      return FORMAL;
    }
    return CLASSIC;
  }

  public static boolean isFormalKey(String templateKey) {
    return FORMAL.equals(inferTheme(templateKey));
  }

  public static String stripFormalSuffix(String key) {
    String k = normalizeBase(key);
    if (k.endsWith("_formal")) {
      return k.substring(0, k.length() - "_formal".length());
    }
    return k;
  }

  public static boolean isIdentityKey(String key) {
    String k = normalizeBase(key);
    return "id_card".equals(k)
        || "staff_id_card".equals(k)
        || "teacher_id_card".equals(k)
        || k.startsWith("id_card_");
  }

  private static String normalizeBase(String raw) {
    if (raw == null) {
      return "";
    }
    return raw.trim().toLowerCase(Locale.ROOT).replace(' ', '_');
  }

  private static Map<String, Object> theme(String id, String label, String description) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", id);
    m.put("label", label);
    m.put("description", description);
    return m;
  }
}
