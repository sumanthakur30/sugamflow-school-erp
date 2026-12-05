package com.sugamflow.school.reportbuilder.service;

import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.RoundRectangle2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import javax.imageio.ImageIO;
import org.springframework.stereotype.Component;

/**
 * Lightweight CR80 / page preview PNG for certificate_type.thumbnail_base64. Draws layout boxes,
 * sample text, photo/QR placeholders from the report template — no second PDF engine.
 */
@Component
public class CertificateTypeThumbnailRenderer {

  static final int MAX_WIDTH = 160;
  static final int MAX_HEIGHT = 200;

  public String renderBase64Png(Map<String, Object> template) {
    BufferedImage image = renderImage(template);
    try {
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      ImageIO.write(image, "png", out);
      return Base64.getEncoder().encodeToString(out.toByteArray());
    } catch (Exception ex) {
      throw new IllegalStateException("Could not encode design thumbnail", ex);
    }
  }

  BufferedImage renderImage(Map<String, Object> template) {
    Map<String, Object> layout = layout(template);
    double canvasW = num(layout.get("width"), 324);
    double canvasH = num(layout.get("height"), 204);
    if (canvasW <= 0) {
      canvasW = 324;
    }
    if (canvasH <= 0) {
      canvasH = 204;
    }
    double scale = Math.min(MAX_WIDTH / canvasW, MAX_HEIGHT / canvasH);
    int w = Math.max(1, (int) Math.round(canvasW * scale));
    int h = Math.max(1, (int) Math.round(canvasH * scale));

    BufferedImage image = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
    Graphics2D g = image.createGraphics();
    try {
      g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
      g.setRenderingHint(
          RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
      g.setColor(Color.WHITE);
      g.fillRect(0, 0, w, h);

      List<Map<String, Object>> elements = elements(template);
      elements.sort(Comparator.comparingDouble(el -> num(el.get("z"), 0)));
      for (Map<String, Object> el : elements) {
        drawElement(g, el, scale, w, h);
      }
      g.setColor(new Color(0xC5, 0xD0, 0xDC));
      g.setStroke(new BasicStroke(1.2f));
      g.drawRoundRect(0, 0, w - 1, h - 1, 8, 8);
    } finally {
      g.dispose();
    }
    return image;
  }

  private void drawElement(Graphics2D g, Map<String, Object> el, double scale, int canvasW, int canvasH) {
    String type = String.valueOf(el.getOrDefault("type", "text")).toLowerCase(Locale.ROOT);
    float x = (float) (num(el.get("x"), 0) * scale);
    float y = (float) (num(el.get("y"), 0) * scale);
    float ew = (float) (num(el.get("width"), 40) * scale);
    float eh = (float) (num(el.get("height"), 16) * scale);
    if (ew <= 0 || eh <= 0) {
      return;
    }
    float radius = (float) (num(el.get("borderRadius"), 0) * scale);
    Color fill = parseColor(el.get("fillColor"), null);
    Color stroke = parseColor(el.get("borderColor"), new Color(0xCB, 0xD5, 0xE1));
    float border = (float) num(el.get("borderWidth"), 0);
    Color textColor = parseColor(el.get("color"), new Color(0x0F, 0x17, 0x2A));

    switch (type) {
      case "box", "rect" -> {
        if (fill != null) {
          g.setColor(fill);
          fillRound(g, x, y, ew, eh, radius);
        }
        if (border > 0) {
          g.setColor(stroke);
          g.setStroke(new BasicStroke(Math.max(0.6f, border * (float) scale)));
          drawRound(g, x, y, ew, eh, radius);
        }
      }
      case "line" -> {
        g.setColor(textColor);
        g.setStroke(new BasicStroke(Math.max(0.8f, (float) (num(el.get("borderWidth"), 1) * scale))));
        g.drawLine(Math.round(x), Math.round(y), Math.round(x + ew), Math.round(y));
      }
      case "image" -> {
        g.setColor(new Color(0xE2, 0xE8, 0xF0));
        fillRound(g, x, y, ew, eh, Math.max(radius, 2f));
        g.setColor(new Color(0x94, 0xA3, 0xB8));
        g.setStroke(new BasicStroke(1f));
        drawRound(g, x, y, ew, eh, Math.max(radius, 2f));
        // simple silhouette
        int cx = Math.round(x + ew / 2f);
        int cy = Math.round(y + eh * 0.38f);
        int r = Math.max(3, Math.round(Math.min(ew, eh) * 0.16f));
        g.fillOval(cx - r, cy - r, r * 2, r * 2);
        g.fillOval(
            Math.round(x + ew * 0.22f),
            Math.round(y + eh * 0.55f),
            Math.round(ew * 0.56f),
            Math.round(eh * 0.38f));
      }
      case "qr" -> {
        g.setColor(Color.WHITE);
        fillRound(g, x, y, ew, eh, 2f);
        g.setColor(new Color(0x0F, 0x17, 0x2A));
        int cells = 5;
        float cell = Math.min(ew, eh) / (cells + 1.5f);
        float ox = x + (ew - cell * cells) / 2f;
        float oy = y + (eh - cell * cells) / 2f;
        for (int row = 0; row < cells; row++) {
          for (int col = 0; col < cells; col++) {
            if ((row + col) % 2 == 0 || (row < 2 && col < 2) || (row < 2 && col > 2) || (row > 2 && col < 2)) {
              g.fillRect(
                  Math.round(ox + col * cell),
                  Math.round(oy + row * cell),
                  Math.max(1, Math.round(cell * 0.85f)),
                  Math.max(1, Math.round(cell * 0.85f)));
            }
          }
        }
        g.setColor(new Color(0xE2, 0xE8, 0xF0));
        g.setStroke(new BasicStroke(1f));
        drawRound(g, x, y, ew, eh, 2f);
      }
      case "barcode" -> {
        g.setColor(Color.WHITE);
        fillRound(g, x, y, ew, eh, 2f);
        g.setColor(new Color(0x0F, 0x17, 0x2A));
        int bars = Math.max(12, (int) (ew / 3f));
        float barW = ew / (bars * 1.35f);
        float gap = barW * 0.35f;
        float ox = x + (ew - bars * (barW + gap)) / 2f;
        float oy = y + eh * 0.18f;
        float bh = eh * 0.64f;
        for (int i = 0; i < bars; i++) {
          float thick = (i % 3 == 0) ? barW * 1.6f : barW;
          g.fillRect(Math.round(ox + i * (barW + gap)), Math.round(oy), Math.max(1, Math.round(thick)), Math.round(bh));
        }
        g.setColor(new Color(0xE2, 0xE8, 0xF0));
        g.setStroke(new BasicStroke(1f));
        drawRound(g, x, y, ew, eh, 2f);
      }
      case "id-fields" -> {
        g.setColor(textColor);
        int lines = Math.max(3, Math.min(6, (int) (eh / Math.max(6, 8 * scale))));
        float lineH = eh / (lines + 0.5f);
        for (int i = 0; i < lines; i++) {
          float lw = ew * (i % 2 == 0 ? 0.92f : 0.72f);
          g.fillRoundRect(
              Math.round(x),
              Math.round(y + i * lineH + 1),
              Math.round(lw),
              Math.max(2, Math.round(lineH * 0.45f)),
              2,
              2);
        }
      }
      case "heading", "text", "field" -> {
        String sample = sampleText(el, type);
        int fontSize =
            Math.max(7, (int) Math.round(num(el.get("fontSize"), "heading".equals(type) ? 11 : 8) * scale));
        boolean bold = truthy(el.get("bold")) || "heading".equals(type);
        g.setFont(new Font(Font.SANS_SERIF, bold ? Font.BOLD : Font.PLAIN, fontSize));
        g.setColor(textColor);
        String clipped = clip(g, sample, (int) ew);
        float ty = y + Math.min(eh - 1, fontSize + 1);
        String align = String.valueOf(el.getOrDefault("align", "left")).toLowerCase(Locale.ROOT);
        float tx = x;
        if ("center".equals(align)) {
          tx = x + (ew - g.getFontMetrics().stringWidth(clipped)) / 2f;
        } else if ("right".equals(align)) {
          tx = x + ew - g.getFontMetrics().stringWidth(clipped);
        }
        g.drawString(clipped, tx, Math.min(canvasH - 1, ty));
      }
      default -> {
        // ignore unknown designer stubs
      }
    }
  }

  private static String sampleText(Map<String, Object> el, String type) {
    String raw = String.valueOf(el.getOrDefault("text", ""));
    if (raw.isBlank() || "null".equalsIgnoreCase(raw)) {
      return "heading".equals(type) ? "School" : "Field";
    }
    if (raw.contains("{{") && raw.contains("}}")) {
      if (raw.toLowerCase(Locale.ROOT).contains("organization")) {
        return "School Name";
      }
      if (raw.toLowerCase(Locale.ROOT).contains("student.name") || raw.contains("fullName")) {
        return "Student Name";
      }
      if (raw.toLowerCase(Locale.ROOT).contains("session")) {
        return "2025-26";
      }
      if (raw.toLowerCase(Locale.ROOT).contains("issued")) {
        return "Issued";
      }
      if (raw.toLowerCase(Locale.ROOT).contains("valid") || raw.toLowerCase(Locale.ROOT).contains("expires")) {
        return "Valid";
      }
      if (raw.toLowerCase(Locale.ROOT).contains("principal")) {
        return "Principal";
      }
      if (raw.toLowerCase(Locale.ROOT).contains("seal")) {
        return "Seal";
      }
      if (raw.toLowerCase(Locale.ROOT).contains("scan")) {
        return "Scan";
      }
      if (raw.toLowerCase(Locale.ROOT).contains("branch")) {
        return "Campus";
      }
      return "Text";
    }
    return raw;
  }

  private static String clip(Graphics2D g, String text, int maxWidth) {
    if (g.getFontMetrics().stringWidth(text) <= maxWidth) {
      return text;
    }
    String ellipsis = "…";
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < text.length(); i++) {
      String next = sb.toString() + text.charAt(i) + ellipsis;
      if (g.getFontMetrics().stringWidth(next) > maxWidth) {
        break;
      }
      sb.append(text.charAt(i));
    }
    return sb.length() == 0 ? ellipsis : sb + ellipsis;
  }

  private static void fillRound(Graphics2D g, float x, float y, float w, float h, float r) {
    if (r <= 0) {
      g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      return;
    }
    g.fill(new RoundRectangle2D.Float(x, y, w, h, r * 2, r * 2));
  }

  private static void drawRound(Graphics2D g, float x, float y, float w, float h, float r) {
    if (r <= 0) {
      g.drawRect(Math.round(x), Math.round(y), Math.round(w) - 1, Math.round(h) - 1);
      return;
    }
    g.draw(new RoundRectangle2D.Float(x, y, w - 1, h - 1, r * 2, r * 2));
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> layout(Map<String, Object> template) {
    if (template != null && template.get("layout") instanceof Map<?, ?> m) {
      return (Map<String, Object>) m;
    }
    return Map.of();
  }

  @SuppressWarnings("unchecked")
  private static List<Map<String, Object>> elements(Map<String, Object> template) {
    List<Map<String, Object>> out = new ArrayList<>();
    if (template == null || !(template.get("elements") instanceof List<?> list)) {
      return out;
    }
    for (Object item : list) {
      if (item instanceof Map<?, ?> m) {
        out.add((Map<String, Object>) m);
      }
    }
    return out;
  }

  private static double num(Object value, double fallback) {
    if (value == null) {
      return fallback;
    }
    if (value instanceof Number n) {
      return n.doubleValue();
    }
    try {
      return Double.parseDouble(String.valueOf(value).trim());
    } catch (Exception ignored) {
      return fallback;
    }
  }

  private static Color parseColor(Object raw, Color fallback) {
    if (raw == null) {
      return fallback;
    }
    String s = String.valueOf(raw).trim();
    if (s.isEmpty() || "null".equalsIgnoreCase(s)) {
      return fallback;
    }
    try {
      if (s.startsWith("#")) {
        String hex = s.substring(1);
        if (hex.length() == 3) {
          hex =
              ""
                  + hex.charAt(0)
                  + hex.charAt(0)
                  + hex.charAt(1)
                  + hex.charAt(1)
                  + hex.charAt(2)
                  + hex.charAt(2);
        }
        int rgb = Integer.parseInt(hex, 16);
        return new Color((rgb >> 16) & 0xff, (rgb >> 8) & 0xff, rgb & 0xff);
      }
    } catch (Exception ignored) {
      return fallback;
    }
    return fallback;
  }

  private static boolean truthy(Object value) {
    if (value == null) {
      return false;
    }
    if (value instanceof Boolean b) {
      return b;
    }
    String s = String.valueOf(value).trim().toLowerCase(Locale.ROOT);
    return "1".equals(s) || "true".equals(s) || "yes".equals(s);
  }
}
