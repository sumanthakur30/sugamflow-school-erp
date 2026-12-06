package com.sugamflow.school.reportbuilder.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** DOC-3 — Classic / Formal certificate seed aesthetics. */
class CertificateThemeSeedTest {

  private final ReportTemplateService service =
      new ReportTemplateService(null, null, null, null, null, null);

  @Test
  void classicCertificateUsesFrameSignatureSealAndChrome() {
    Map<String, Object> bonafide = service.templateForTests("bonafide");
    assertEquals(CertificateThemeCatalog.CLASSIC, bonafide.get("theme"));
    assertEquals(CertificateThemeCatalog.CLASSIC_LAYOUT, bonafide.get("layoutVersion"));
    assertEquals(DocumentChromeTokens.LAYOUT_VERSION, bonafide.get("chromeLayout"));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> elements = (List<Map<String, Object>>) bonafide.get("elements");
    assertTrue(hasType(elements, "box"));
    assertTrue(hasType(elements, "line"));
    assertTrue(hasTextContaining(elements, "Seal") || hasTextContaining(elements, "signatory"));
    assertTrue(hasCompactQr(elements));
    assertTrue(hasRole(elements, "name"));
  }

  @Test
  void formalCertificateUsesDoubleFrameCenteredTitle() {
    Map<String, Object> formal = service.templateForTests("bonafide_formal");
    assertEquals(CertificateThemeCatalog.FORMAL, formal.get("theme"));
    assertEquals(CertificateThemeCatalog.FORMAL_LAYOUT, formal.get("layoutVersion"));
    assertEquals(DocumentChromeTokens.LAYOUT_VERSION, formal.get("chromeLayout"));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> elements = (List<Map<String, Object>>) formal.get("elements");
    long borderBoxes =
        elements.stream()
            .filter(el -> "box".equals(String.valueOf(el.get("type"))))
            .filter(el -> el.get("borderWidth") != null)
            .count();
    assertTrue(borderBoxes >= 2, "Formal should draw an outer + inner frame");
    boolean centeredTitle =
        elements.stream()
            .anyMatch(
                el ->
                    "heading".equals(String.valueOf(el.get("type")))
                        && "center".equals(String.valueOf(el.get("align"))));
    assertTrue(centeredTitle);
    assertTrue(hasTextContaining(elements, "School Seal") || hasTextContaining(elements, "Seal"));
    assertTrue(hasCompactQr(elements));
  }

  @Test
  void transferCertificateFormalUsesFormalLayout() {
    Map<String, Object> tc = service.templateForTests("transfer_certificate_formal");
    assertEquals(CertificateThemeCatalog.FORMAL, tc.get("theme"));
    assertEquals(CertificateThemeCatalog.FORMAL_LAYOUT, tc.get("layoutVersion"));
  }

  @Test
  void idCardSeedsStayCr80WithoutCertificateThemeLayout() {
    Map<String, Object> id = service.templateForTests("id_card");
    assertFalse(CertificateThemeCatalog.CLASSIC_LAYOUT.equals(id.get("layoutVersion")));
    assertFalse(CertificateThemeCatalog.FORMAL_LAYOUT.equals(id.get("layoutVersion")));
    assertTrue(String.valueOf(id.get("layoutVersion")).startsWith("cr80"));
  }

  private static boolean hasType(List<Map<String, Object>> elements, String type) {
    return elements.stream().anyMatch(el -> type.equals(String.valueOf(el.get("type"))));
  }

  private static boolean hasRole(List<Map<String, Object>> elements, String role) {
    return elements.stream().anyMatch(el -> role.equals(String.valueOf(el.get("role"))));
  }

  private static boolean hasTextContaining(List<Map<String, Object>> elements, String needle) {
    return elements.stream()
        .anyMatch(el -> String.valueOf(el.getOrDefault("text", "")).contains(needle));
  }

  private static boolean hasCompactQr(List<Map<String, Object>> elements) {
    return elements.stream()
        .anyMatch(
            el ->
                "qr".equals(String.valueOf(el.get("type")))
                    && DocumentChromeTokens.QR_SIZE
                        == ((Number) el.get("width")).intValue());
  }
}
