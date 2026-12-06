package com.sugamflow.school.reportbuilder.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** DOC-2 — shared A4 chrome / QR conventions. */
class DocumentChromeTokensTest {

  @Test
  void headerBandUsesPrintingRolesAndReservedContentStart() {
    List<Map<String, Object>> elements = new ArrayList<>();
    DocumentChromeTokens.appendHeaderBand(elements);
    assertEquals(5, elements.size());

    boolean logo = false;
    boolean name = false;
    boolean address = false;
    boolean affiliation = false;
    for (Map<String, Object> el : elements) {
      String role = String.valueOf(el.getOrDefault("role", ""));
      if ("logo".equals(role)) {
        logo = true;
      }
      if ("name".equals(role)) {
        name = true;
      }
      if ("address".equals(role)) {
        address = true;
      }
      if ("affiliation".equals(role)) {
        affiliation = true;
      }
    }
    assertTrue(logo && name && address && affiliation);
    assertTrue(DocumentChromeTokens.CONTENT_START_Y >= 120);
  }

  @Test
  void verifyQrIsCompact() {
    List<Map<String, Object>> elements = new ArrayList<>();
    DocumentChromeTokens.appendVerifyQr(elements, 44, 400);
    assertEquals(2, elements.size());
    Map<String, Object> qr = elements.get(0);
    assertEquals("qr", qr.get("type"));
    assertEquals(DocumentChromeTokens.QR_SIZE, ((Number) qr.get("width")).intValue());
    assertEquals(DocumentChromeTokens.QR_SIZE, ((Number) qr.get("height")).intValue());
    assertTrue(String.valueOf(qr.get("text")).contains("verifyUrl"));
  }

  @Test
  void certificateAndFeeSeedsCarryDocChromeLayout() {
    ReportTemplateService service = new ReportTemplateService(null, null, null, null, null, null);
    Map<String, Object> fee = service.templateForTests("fee_receipt");
    assertEquals(DocumentChromeTokens.LAYOUT_VERSION, fee.get("layoutVersion"));
    assertTrue(hasRole((List<?>) fee.get("elements"), "address"));

    Map<String, Object> bonafide = service.templateForTests("bonafide");
    // DOC-3: certificate layoutVersion is theme (cert-classic-v1); chrome lives on chromeLayout.
    assertEquals(DocumentChromeTokens.LAYOUT_VERSION, bonafide.get("chromeLayout"));
    assertTrue(hasCompactQr((List<?>) bonafide.get("elements")));

    Map<String, Object> admit = service.admitCardTemplate();
    assertEquals("admit-premium-v1", admit.get("layoutVersion"));
    assertEquals(DocumentChromeTokens.LAYOUT_VERSION, admit.get("chromeLayout"));
    assertTrue(hasCompactQr((List<?>) admit.get("elements")));
  }

  @Test
  void idCardSeedsStayCr80WithoutDocChromeLayoutVersion() {
    ReportTemplateService service = new ReportTemplateService(null, null, null, null, null, null);
    Map<String, Object> id = service.templateForTests("id_card");
    assertFalse(DocumentChromeTokens.LAYOUT_VERSION.equals(id.get("layoutVersion")));
    assertTrue(String.valueOf(id.get("layoutVersion")).startsWith("cr80"));
    @SuppressWarnings("unchecked")
    Map<String, Object> layout = (Map<String, Object>) id.get("layout");
    assertEquals("CR80", layout.get("paper"));
  }

  private static boolean hasRole(List<?> elements, String role) {
    for (Object item : elements) {
      if (item instanceof Map<?, ?> el && role.equals(String.valueOf(el.get("role")))) {
        return true;
      }
    }
    return false;
  }

  private static boolean hasCompactQr(List<?> elements) {
    for (Object item : elements) {
      if (item instanceof Map<?, ?> el && "qr".equals(String.valueOf(el.get("type")))) {
        int w = ((Number) el.get("width")).intValue();
        int h = ((Number) el.get("height")).intValue();
        return w <= 72 && h <= 72;
      }
    }
    return false;
  }
}
