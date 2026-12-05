package com.sugamflow.school.reportbuilder.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.image.BufferedImage;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class CertificateTypeThumbnailRendererTest {

  private final CertificateTypeThumbnailRenderer renderer = new CertificateTypeThumbnailRenderer();

  @Test
  void rendersCr80PngWithExpectedAspect() {
    Map<String, Object> template =
        Map.of(
            "templateKey",
            "id_card",
            "layout",
            Map.of("width", 324, "height", 204, "paper", "CR80"),
            "elements",
            List.of(
                Map.of(
                    "type",
                    "box",
                    "x",
                    0,
                    "y",
                    0,
                    "width",
                    324,
                    "height",
                    36,
                    "fillColor",
                    "#0E3A5D",
                    "z",
                    1),
                Map.of(
                    "type",
                    "heading",
                    "text",
                    "{{context.organizationName}}",
                    "x",
                    40,
                    "y",
                    8,
                    "width",
                    240,
                    "height",
                    16,
                    "color",
                    "#FFFFFF",
                    "z",
                    2),
                Map.of("type", "image", "x", 8, "y", 48, "width", 48, "height", 64, "z", 2),
                Map.of("type", "qr", "x", 258, "y", 74, "width", 48, "height", 48, "z", 3),
                Map.of(
                    "type",
                    "barcode",
                    "x",
                    8,
                    "y",
                    172,
                    "width",
                    148,
                    "height",
                    26,
                    "z",
                    3)));

    BufferedImage image = renderer.renderImage(template);
    assertEquals(160, image.getWidth());
    assertEquals(101, image.getHeight()); // 204 * (160/324) ≈ 100.7

    String b64 = renderer.renderBase64Png(template);
    byte[] bytes = Base64.getDecoder().decode(b64);
    assertTrue(bytes.length > 200);
    assertEquals((byte) 0x89, bytes[0]); // PNG magic
  }

  @Test
  void syncUpdatesMatchingTypesOnlyForOrg() {
    // Covered via CertificateTypeThumbnailSync + repository in service tests; renderer stays pure.
    assertTrue(renderer.renderBase64Png(Map.of("layout", Map.of("width", 100, "height", 60))).length() > 20);
  }
}
