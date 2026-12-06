package com.sugamflow.school.reportbuilder.service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * DOC-2 — shared A4 document chrome conventions (header band + compact verify QR).
 *
 * <p>Header elements carry printing {@code role}s so {@code drawPrintingChrome} does not restamp
 * address/affiliation over the title. CR80 ID-card templates must not use these helpers.
 */
public final class DocumentChromeTokens {

  /** Seed marker for A4 templates that follow this chrome band. */
  public static final String LAYOUT_VERSION = "doc-chrome-v1";

  /** Standard verify QR size for A4 docs (D6). */
  public static final int QR_SIZE = 64;

  /** First content Y below the reserved chrome band (logo/name/address/affiliation + rule). */
  public static final int CONTENT_START_Y = 136;

  public static final int MARGIN_X = 44;
  public static final int BAND_WIDTH = 706;

  private DocumentChromeTokens() {}

  public static boolean hasChromeLayout(Object payload) {
    return payload != null && String.valueOf(payload).contains(LAYOUT_VERSION);
  }

  /**
   * Logo + school name + address + affiliation + rule. Roles suppress the PDF post-pass stamp.
   */
  public static void appendHeaderBand(List<Map<String, Object>> elements) {
    elements.add(
        styled(
            element("image", "", MARGIN_X, 44, 11, 52, 52),
            "role",
            "logo",
            "bind",
            "context.logoUrl",
            "objectFit",
            "contain"));
    elements.add(
        styled(
            element("text", "{{context.schoolName}}", 112, 48, 14, 480, 24),
            "role",
            "name",
            "bold",
            true));
    elements.add(
        styled(
            element("text", "{{context.schoolAddress}}", 112, 74, 9, 480, 18),
            "role",
            "address"));
    elements.add(
        styled(
            element("text", "{{context.affiliation}}", 112, 94, 9, 480, 18),
            "role",
            "affiliation"));
    elements.add(
        styled(
            element("line", "", MARGIN_X, 122, 11, BAND_WIDTH, 2),
            "color",
            "#0F3D2E",
            "borderWidth",
            1.4));
  }

  /** Compact verify QR + caption at the given top-left. */
  public static void appendVerifyQr(List<Map<String, Object>> elements, int x, int y) {
    elements.add(element("qr", "{{context.verifyUrl}}", x, y, 11, QR_SIZE, QR_SIZE));
    elements.add(element("text", "Scan QR to verify", x + QR_SIZE + 16, y + 20, 9, 280, 20));
  }

  static Map<String, Object> element(
      String type, String text, int x, int y, int fontSize, int width, int height) {
    Map<String, Object> el = new LinkedHashMap<>();
    el.put("type", type);
    el.put("text", text);
    el.put("x", x);
    el.put("y", y);
    el.put("fontSize", fontSize);
    el.put("width", width);
    el.put("height", height);
    return el;
  }

  static Map<String, Object> styled(Map<String, Object> el, Object... pairs) {
    for (int i = 0; i + 1 < pairs.length; i += 2) {
      el.put(String.valueOf(pairs[i]), pairs[i + 1]);
    }
    return el;
  }
}
