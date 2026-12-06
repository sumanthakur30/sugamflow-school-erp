package com.sugamflow.school.reportbuilder.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** DOC-1 — premium admit_card seed shape + render smoke with exam sample data. */
class AdmitCardPremiumSeedTest {

  @Test
  void samplePreviewIncludesExamNameAndPapers() {
    Map<String, Object> data = ReportElementCatalog.samplePreviewData();
    @SuppressWarnings("unchecked")
    Map<String, Object> exam = (Map<String, Object>) data.get("exam");
    assertNotNull(exam);
    assertEquals("Mid-Term Examination", exam.get("name"));
    assertTrue(exam.get("papers") instanceof List<?>);
    assertFalse(((List<?>) exam.get("papers")).isEmpty());
    @SuppressWarnings("unchecked")
    Map<String, Object> student = (Map<String, Object>) data.get("student");
    assertEquals("8A12", student.get("rollNo"));
  }

  @Test
  void admitCardTemplateIsPremiumV1WithChromeRolesAndCompactQr() {
    ReportTemplateService service = new ReportTemplateService(null, null, null, null, null, null);
    Map<String, Object> template = service.admitCardTemplate();
    assertEquals("admit_card", template.get("templateKey"));
    assertEquals("admit-premium-v1", template.get("layoutVersion"));

    @SuppressWarnings("unchecked")
    List<Map<String, Object>> elements = (List<Map<String, Object>>) template.get("elements");
    assertNotNull(elements);
    assertTrue(elements.size() >= 12);

    boolean hasLogoRole = false;
    boolean hasAddressRole = false;
    boolean hasAffiliationRole = false;
    boolean hasNameRole = false;
    boolean hasExamBind = false;
    boolean hasPapersTable = false;
    boolean hasCompactQr = false;
    int titleY = Integer.MAX_VALUE;

    for (Map<String, Object> el : elements) {
      String role = String.valueOf(el.getOrDefault("role", ""));
      if ("logo".equals(role)) {
        hasLogoRole = true;
      }
      if ("address".equals(role)) {
        hasAddressRole = true;
      }
      if ("affiliation".equals(role)) {
        hasAffiliationRole = true;
      }
      if ("name".equals(role)) {
        hasNameRole = true;
      }
      String text = String.valueOf(el.getOrDefault("text", ""));
      if (text.contains("exam.name")) {
        hasExamBind = true;
      }
      if ("ADMIT CARD".equals(text)) {
        titleY = ((Number) el.get("y")).intValue();
      }
      if ("table".equals(String.valueOf(el.get("type")))
          && "exam.papers".equals(String.valueOf(el.get("rowsBind")))) {
        hasPapersTable = true;
      }
      if ("qr".equals(String.valueOf(el.get("type")))) {
        int w = ((Number) el.get("width")).intValue();
        int h = ((Number) el.get("height")).intValue();
        hasCompactQr = w <= 72 && h <= 72;
      }
    }

    assertTrue(hasLogoRole);
    assertTrue(hasAddressRole);
    assertTrue(hasAffiliationRole);
    assertTrue(hasNameRole);
    assertTrue(hasExamBind);
    assertTrue(hasPapersTable);
    assertTrue(hasCompactQr);
    // Title sits below reserved chrome band (~y 100+)
    assertTrue(titleY >= 100, "title y=" + titleY);
  }

  @Test
  void premiumAdmitCardRendersPdfWithSampleExam() {
    ReportTemplateService service = new ReportTemplateService(null, null, null, null, null, null);
    Map<String, Object> template = service.admitCardTemplate();
    Map<String, Object> data = ReportElementCatalog.samplePreviewData();
    // Mimic PrintingContextEnricher flags so chrome roles are honored.
    @SuppressWarnings("unchecked")
    Map<String, Object> context = (Map<String, Object>) data.get("context");
    context.put(
        "printing",
        Map.of(
            "showLogo", true,
            "showAddress", true,
            "showAffiliation", true,
            "showWatermark", false,
            "showName", true));
    context.put("schoolName", "Demo School");

    ReportPdfRenderService render = new ReportPdfRenderService();
    Map<String, Object> pdf = render.render(template, data);
    assertNotNull(pdf.get("contentBase64"));
    assertFalse(String.valueOf(pdf.get("contentBase64")).isBlank());
  }
}
