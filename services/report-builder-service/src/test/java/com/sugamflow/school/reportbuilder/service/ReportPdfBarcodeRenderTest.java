package com.sugamflow.school.reportbuilder.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** IC-3: optional CODE_128 barcode companion to QR on CR80 / report templates. */
class ReportPdfBarcodeRenderTest {

  private final ReportPdfRenderService render = new ReportPdfRenderService();

  @Test
  void barcodeElementRendersNonEmptyPdf() {
    Map<String, Object> out = render.render(barcodeTemplate("{{student.admissionNo}}"), sampleStudent());
    assertNotNull(out.get("contentBase64"));
    assertFalse(String.valueOf(out.get("contentBase64")).isBlank());
    assertTrue(((Number) out.get("byteLength")).intValue() > 200);
  }

  @Test
  void barcodePayloadChangeAltersPdfBytes() {
    Map<String, Object> template = barcodeTemplate("{{student.admissionNo}}");
    Map<String, Object> a = sampleStudent("ADM-1001");
    Map<String, Object> b = sampleStudent("ADM-9999");

    String pdfA = String.valueOf(render.render(template, a).get("contentBase64"));
    String pdfB = String.valueOf(render.render(template, b).get("contentBase64"));

    assertFalse(pdfA.isBlank());
    assertFalse(pdfB.isBlank());
    assertFalse(pdfA.equals(pdfB));
  }

  @Test
  void employeeNoBindRendersDistinctFromAdmission() {
    Map<String, Object> template = barcodeTemplate("{{employee.employeeNo}}");
    template.put(
        "elements",
        List.of(
            Map.of(
                "type",
                "barcode",
                "bind",
                "employee.employeeNo",
                "text",
                "{{employee.employeeNo}}",
                "format",
                "CODE_128",
                "x",
                40,
                "y",
                80,
                "width",
                180,
                "height",
                40)));

    Map<String, Object> data = sampleStudent("ADM-1001");
    @SuppressWarnings("unchecked")
    Map<String, Object> employee = new LinkedHashMap<>((Map<String, Object>) data.get("employee"));
    employee.put("employeeNo", "EMP-204");
    data.put("employee", employee);

    Map<String, Object> out = render.render(template, data);
    assertFalse(String.valueOf(out.get("contentBase64")).isBlank());

    employee.put("employeeNo", "EMP-999");
    data.put("employee", employee);
    Map<String, Object> other = render.render(template, data);
    assertFalse(
        String.valueOf(out.get("contentBase64"))
            .equals(String.valueOf(other.get("contentBase64"))));
  }

  @Test
  void emptyBarcodePayloadDrawsWithoutThrowing() {
    Map<String, Object> template = barcodeTemplate("{{student.admissionNo}}");
    Map<String, Object> data = sampleStudent("");
    Map<String, Object> out = render.render(template, data);
    assertNotNull(out.get("contentBase64"));
    assertFalse(String.valueOf(out.get("contentBase64")).isBlank());
  }

  @Test
  void idCardSeedKeepsQrAndAddsBarcodeCompanion() {
    Map<String, Object> template = cr80WithQrAndBarcode();
    Map<String, Object> data = sampleStudent("ADM-1001");
    data.put(
        "context",
        Map.of(
            "organizationName",
            "Demo School",
            "branchName",
            "Main",
            "sessionLabel",
            "2025-26",
            "issuedAt",
            "16 Jul 2026",
            "expiresAt",
            "31 Mar 2027",
            "verifyUrl",
            "https://example.local/verify/document/demo-token",
            "logoUrl",
            ""));

    Map<String, Object> withBoth = render.render(template, data);

    // Strip barcode — QR-only should still render and differ (barcode contributed bytes).
    List<Map<String, Object>> withoutBarcode = new ArrayList<>();
    for (Map<String, Object> el : elements(template)) {
      if (!"barcode".equals(el.get("type"))) {
        withoutBarcode.add(el);
      }
    }
    Map<String, Object> qrOnly = new LinkedHashMap<>(template);
    qrOnly.put("elements", withoutBarcode);
    Map<String, Object> without = render.render(qrOnly, data);

    assertFalse(String.valueOf(withBoth.get("contentBase64")).isBlank());
    assertFalse(String.valueOf(without.get("contentBase64")).isBlank());
    assertFalse(
        String.valueOf(withBoth.get("contentBase64"))
            .equals(String.valueOf(without.get("contentBase64"))));

    // Blank verify URL still produces PDF (QR placeholder) — path unchanged / non-throwing.
    Map<String, Object> noVerify = sampleStudent("ADM-1001");
    noVerify.put(
        "context",
        Map.of(
            "organizationName",
            "Demo School",
            "verifyUrl",
            "",
            "logoUrl",
            ""));
    Map<String, Object> qrBlank = render.render(qrOnly, noVerify);
    assertNotNull(qrBlank.get("contentBase64"));
  }

  @Test
  void catalogExposesBarcodeDefaultsBoundToAdmissionNo() {
    assertTrue(
        ReportElementCatalog.ELEMENT_TYPES.stream()
            .anyMatch(t -> "barcode".equals(t.get("type"))));
    Map<String, Object> el = ReportElementCatalog.newElement("barcode", 10, 20);
    assertEquals("barcode", el.get("type"));
    assertEquals("student.admissionNo", el.get("bind"));
    assertEquals("{{student.admissionNo}}", el.get("text"));
    assertEquals("CODE_128", el.get("format"));
    assertEquals(160, el.get("width"));
    assertEquals(40, el.get("height"));
  }

  private static Map<String, Object> barcodeTemplate(String text) {
    Map<String, Object> t = new LinkedHashMap<>();
    t.put("templateKey", "barcode_smoke");
    t.put("layout", Map.of("width", 794, "height", 1123, "units", "px", "paper", "A4"));
    t.put(
        "elements",
        List.of(
            Map.of(
                "type",
                "barcode",
                "bind",
                "student.admissionNo",
                "text",
                text,
                "format",
                "CODE_128",
                "x",
                40,
                "y",
                80,
                "width",
                200,
                "height",
                48)));
    return t;
  }

  private static Map<String, Object> cr80WithQrAndBarcode() {
    Map<String, Object> t = new LinkedHashMap<>();
    t.put("templateKey", "id_card");
    t.put("layoutVersion", "cr80-v8");
    t.put("layout", Map.of("width", 324, "height", 204, "units", "px", "paper", "CR80"));
    t.put(
        "elements",
        List.of(
            Map.of(
                "type",
                "qr",
                "bind",
                "context.verifyUrl",
                "text",
                "{{context.verifyUrl}}",
                "x",
                258,
                "y",
                74,
                "width",
                48,
                "height",
                48),
            Map.of(
                "type",
                "barcode",
                "bind",
                "student.admissionNo",
                "text",
                "{{student.admissionNo}}",
                "format",
                "CODE_128",
                "x",
                8,
                "y",
                172,
                "width",
                148,
                "height",
                26)));
    return t;
  }

  @SuppressWarnings("unchecked")
  private static List<Map<String, Object>> elements(Map<String, Object> template) {
    Object raw = template.get("elements");
    if (!(raw instanceof List<?> list)) {
      return List.of();
    }
    List<Map<String, Object>> out = new ArrayList<>();
    for (Object item : list) {
      if (item instanceof Map<?, ?> m) {
        out.add(new LinkedHashMap<>((Map<String, Object>) m));
      }
    }
    return out;
  }

  private static Map<String, Object> sampleStudent() {
    return sampleStudent("ADM-1001");
  }

  private static Map<String, Object> sampleStudent(String admissionNo) {
    Map<String, Object> student = new LinkedHashMap<>();
    student.put("name", "Priya Nair");
    student.put("admissionNo", admissionNo);
    Map<String, Object> employee = new LinkedHashMap<>();
    employee.put("employeeNo", "EMP-204");
    employee.put("fullName", "Anita Rao");
    Map<String, Object> data = new LinkedHashMap<>();
    data.put("student", student);
    data.put("employee", employee);
    data.put("context", Map.of("organizationName", "Demo School", "verifyUrl", ""));
    return data;
  }
}
