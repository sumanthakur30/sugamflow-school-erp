package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class CertificateNumberFormatTest {

  @Test
  void formatsPrefixSessionSeq() {
    assertEquals(
        "BNF-2025-26-0007",
        CertificateNumberFormat.format("BNF", true, "2025-26", 7, 4));
  }

  @Test
  void omitsSessionWhenDisabled() {
    assertEquals("ID-0012", CertificateNumberFormat.format("ID", false, "2025-26", 12, 4));
  }

  @Test
  void mapsDocumentTypesToSeriesKeys() {
    assertEquals("BNF", CertificateNumberFormat.seriesKeyForDocumentType("BONAFIDE"));
    assertEquals("CHR", CertificateNumberFormat.seriesKeyForDocumentType("CHARACTER_CERTIFICATE"));
    assertEquals("ID", CertificateNumberFormat.seriesKeyForDocumentType("ID_CARD"));
    assertEquals("TC", CertificateNumberFormat.seriesKeyForDocumentType("TRANSFER_CERTIFICATE"));
  }

  @Test
  void expandsPastPadWidthWithoutTruncating() {
    assertEquals("BNF-2025-26-10000", CertificateNumberFormat.format("bnf", true, "2025-26", 10000, 4));
  }
}
