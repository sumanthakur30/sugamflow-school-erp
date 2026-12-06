package com.sugamflow.school.reportbuilder.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** DOC-3 — Classic / Formal theme key mapping. */
class CertificateThemeCatalogTest {

  @Test
  void themesCatalogHasClassicAndFormal() {
    List<Map<String, Object>> themes = CertificateThemeCatalog.themes();
    assertEquals(2, themes.size());
    assertEquals("classic", themes.get(0).get("id"));
    assertEquals("formal", themes.get(1).get("id"));
  }

  @Test
  void resolveTemplateKeyMapsClassicToBaseAndFormalToSuffix() {
    assertEquals("bonafide", CertificateThemeCatalog.resolveTemplateKey("bonafide", "classic"));
    assertEquals(
        "bonafide_formal", CertificateThemeCatalog.resolveTemplateKey("bonafide", "formal"));
    assertEquals(
        "character_certificate_formal",
        CertificateThemeCatalog.resolveTemplateKey("character_certificate", "FORMAL"));
    assertEquals(
        "transfer_certificate",
        CertificateThemeCatalog.resolveTemplateKey("transfer_certificate_formal", "classic"));
  }

  @Test
  void identityKeysAreNotRemappedByTheme() {
    assertEquals("id_card", CertificateThemeCatalog.resolveTemplateKey("id_card", "formal"));
    assertEquals(
        "staff_id_card", CertificateThemeCatalog.resolveTemplateKey("staff_id_card", "classic"));
    assertTrue(CertificateThemeCatalog.isIdentityKey("id_card"));
    assertFalse(CertificateThemeCatalog.isIdentityKey("bonafide"));
  }

  @Test
  void inferThemeFromTemplateKey() {
    assertEquals("classic", CertificateThemeCatalog.inferTheme("bonafide"));
    assertEquals("formal", CertificateThemeCatalog.inferTheme("bonafide_formal"));
    assertEquals("formal", CertificateThemeCatalog.inferTheme("transfer_certificate_formal"));
  }
}
