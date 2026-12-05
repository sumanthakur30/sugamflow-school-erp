package com.sugamflow.school.reportbuilder.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ReportPdfPrintingVisibilityTest {

  private final ReportPdfRenderService render = new ReportPdfRenderService();

  @Test
  void watermarkToggleChangesPdfBytes() {
    Map<String, Object> template = minimalTemplate();
    Map<String, Object> dataOff = sampleData(false);
    Map<String, Object> dataOn = sampleData(true);

    Map<String, Object> off = render.render(template, dataOff);
    Map<String, Object> on = render.render(template, dataOn);

    assertNotNull(off.get("contentBase64"));
    assertNotNull(on.get("contentBase64"));
    assertFalse(String.valueOf(off.get("contentBase64")).isBlank());
    // Watermark on should produce a different PDF payload.
    assertTrue(
        !String.valueOf(off.get("contentBase64"))
            .equals(String.valueOf(on.get("contentBase64"))));
  }

  @Test
  void logoFlagHidesLogoBoundImageElement() {
    Map<String, Object> template = minimalTemplate();
    List<Map<String, Object>> elements = new ArrayList<>();
    elements.add(
        Map.of(
            "type", "image",
            "bind", "context.logoUrl",
            "text", "{{context.logoUrl}}",
            "x", 40,
            "y", 40,
            "width", 80,
            "height", 80,
            "role", "logo"));
    elements.add(
        Map.of(
            "type", "text",
            "text", "Body",
            "x", 40,
            "y", 160,
            "width", 400,
            "height", 24));
    template.put("elements", elements);

    Map<String, Object> data = sampleData(false);
    @SuppressWarnings("unchecked")
    Map<String, Object> printing =
        (Map<String, Object>) ((Map<String, Object>) data.get("context")).get("printing");
    printing.put("showLogo", false);
    printing.put("showWatermark", false);

    Map<String, Object> hidden = render.render(template, data);
    printing.put("showLogo", true);
    Map<String, Object> shown = render.render(template, data);

    assertFalse(
        String.valueOf(hidden.get("contentBase64"))
            .equals(String.valueOf(shown.get("contentBase64"))));
  }

  private static Map<String, Object> minimalTemplate() {
    Map<String, Object> t = new LinkedHashMap<>();
    t.put("templateKey", "transfer_certificate");
    t.put("name", "Transfer Certificate");
    t.put("layout", Map.of("width", 794, "height", 1123, "units", "px", "paper", "A4"));
    t.put(
        "elements",
        List.of(
            Map.of(
                "type", "heading",
                "text", "TRANSFER CERTIFICATE",
                "x", 40,
                "y", 80,
                "width", 500,
                "height", 28,
                "fontSize", 18,
                "bold", true)));
    return t;
  }

  private static Map<String, Object> sampleData(boolean watermark) {
    Map<String, Object> printing = new LinkedHashMap<>();
    printing.put("showLogo", true);
    printing.put("showAddress", true);
    printing.put("showAffiliation", true);
    printing.put("showWatermark", watermark);
    Map<String, Object> context = new LinkedHashMap<>();
    context.put("organizationName", "Watermark School");
    context.put("watermarkText", "WATERMARK-SCHOOL");
    context.put("schoolAddress", "12 MG Road");
    context.put("affiliation", "CBSE Aff. 1");
    context.put("logoUrl", "");
    context.put("printing", printing);
    Map<String, Object> data = new LinkedHashMap<>();
    data.put("context", context);
    data.put("student", Map.of("name", "Priya"));
    return data;
  }
}
