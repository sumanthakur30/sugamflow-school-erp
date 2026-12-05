package com.sugamflow.school.reportbuilder.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Map;
import org.junit.jupiter.api.Test;

class PrintingVisibilityTest {

  @Test
  void mapsTemplateKeysToPrintingDocuments() {
    assertEquals("idCard", PrintingVisibility.documentKeyForTemplate("id_card"));
    assertEquals("admitCard", PrintingVisibility.documentKeyForTemplate("admit_card"));
    assertEquals("receipt", PrintingVisibility.documentKeyForTemplate("fee_receipt"));
    assertEquals("marksheet", PrintingVisibility.documentKeyForTemplate("semester_grade_sheet"));
    assertEquals(
        "transferCertificate", PrintingVisibility.documentKeyForTemplate("transfer_certificate"));
    assertEquals("transferCertificate", PrintingVisibility.documentKeyForTemplate("bonafide"));
    assertEquals("admissionForm", PrintingVisibility.documentKeyForTemplate("admission_form"));
  }

  @Test
  void readsFlagsFromPrintingSettingsWithDefaults() {
    PrintingVisibility.Flags flags =
        PrintingVisibility.fromSettings(
            "transfer_certificate",
            Map.of(
                "transferCertificateShowLogo", false,
                "transferCertificateShowWatermark", true));
    assertFalse(flags.showLogo());
    assertTrue(flags.showAddress());
    assertTrue(flags.showAffiliation());
    assertTrue(flags.showWatermark());
    assertTrue(flags.showName());
  }

  @Test
  void readsAdmissionFormShowNameInsteadOfAffiliation() {
    PrintingVisibility.Flags flags =
        PrintingVisibility.fromSettings(
            "admission_form",
            Map.of(
                "admissionFormShowLogo", false,
                "admissionFormShowName", false,
                "admissionFormShowAddress", true,
                "admissionFormShowWatermark", true));
    assertFalse(flags.showLogo());
    assertTrue(flags.showAddress());
    assertFalse(flags.showName());
    assertTrue(flags.showWatermark());
  }

  @Test
  void roleDetectionFromBindAndVisibilityGate() {
    assertEquals(
        PrintingVisibility.Role.LOGO,
        PrintingVisibility.roleOf(Map.of("bind", "context.logoUrl", "type", "image")));
    assertEquals(
        PrintingVisibility.Role.ADDRESS,
        PrintingVisibility.roleOf(Map.of("text", "{{context.schoolAddress}}")));
    assertEquals(
        PrintingVisibility.Role.AFFILIATION,
        PrintingVisibility.roleOf(Map.of("role", "affiliation")));
    assertEquals(
        PrintingVisibility.Role.NAME,
        PrintingVisibility.roleOf(Map.of("role", "name", "text", "{{context.schoolName}}")));

    PrintingVisibility.Flags offLogo =
        new PrintingVisibility.Flags(false, true, true, false);
    assertFalse(PrintingVisibility.isVisible(PrintingVisibility.Role.LOGO, offLogo));
    assertTrue(PrintingVisibility.isVisible(PrintingVisibility.Role.ADDRESS, offLogo));
  }
}
