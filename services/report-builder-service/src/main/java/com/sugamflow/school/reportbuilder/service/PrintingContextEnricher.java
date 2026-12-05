package com.sugamflow.school.reportbuilder.service;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.reportbuilder.integration.ConfigEngineClient;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * CM-5: stamp {@code module_settings.printing} visibility + Design Studio branding onto render
 * context so OpenPDF can honor ShowLogo / Address / Affiliation / Watermark without a second
 * settings catalog.
 */
@Service
public class PrintingContextEnricher {

  private static final Logger log = LoggerFactory.getLogger(PrintingContextEnricher.class);

  private final ConfigEngineClient engines;

  public PrintingContextEnricher(ConfigEngineClient engines) {
    this.engines = engines;
  }

  public Map<String, Object> enrich(String templateKey, Map<String, Object> data) {
    Map<String, Object> out = data == null ? new LinkedHashMap<>() : new LinkedHashMap<>(data);
    Map<String, Object> context = mutableMap(out.get("context"));
    out.put("context", context);

    PrintingVisibility.Flags flags = PrintingVisibility.Flags.defaults();
    Map<String, Object> branding = Map.of();
    try {
      TenantScope scope = TenantContext.get().orElse(null);
      if (scope != null) {
        Map<String, Object> module = engines.getModuleSettings(scope, "printing");
        flags = PrintingVisibility.fromSettings(templateKey, settingsMap(module));
        Map<String, Object> theme = engines.getDesignTheme(scope);
        branding = brandingMap(theme);
      }
    } catch (Exception ex) {
      log.warn("Printing context enrich skipped: {}", ex.getMessage());
    }

    Map<String, Object> printing = new LinkedHashMap<>();
    printing.put("documentKey", PrintingVisibility.documentKeyForTemplate(templateKey));
    printing.put("showLogo", flags.showLogo());
    printing.put("showAddress", flags.showAddress());
    printing.put("showAffiliation", flags.showAffiliation());
    printing.put("showWatermark", flags.showWatermark());
    printing.put("showName", flags.showName());
    context.put("printing", printing);

    String schoolName =
        firstNonBlank(
            branding.get("schoolName"),
            context.get("organizationName"),
            context.get("branchName"),
            "School");
    putIfAbsent(context, "organizationName", schoolName);
    putIfAbsent(context, "schoolName", schoolName);

    String logo = firstNonBlank(branding.get("schoolLogo"), context.get("logoUrl"));
    if (logo != null) {
      context.put("logoUrl", logo);
    }
    String watermarkAsset = firstNonBlank(branding.get("watermark"), context.get("watermarkUrl"));
    if (watermarkAsset != null) {
      context.put("watermarkUrl", watermarkAsset);
    }
    context.put(
        "watermarkText",
        firstNonBlank(context.get("watermarkText"), schoolName, "CONFIDENTIAL"));

    String address =
        firstNonBlank(
            branding.get("reportHeader"),
            branding.get("address"),
            context.get("schoolAddress"),
            context.get("address"));
    if (address != null) {
      context.put("schoolAddress", address);
      context.put("address", address);
    }

    String affiliation =
        firstNonBlank(
            branding.get("reportFooter"),
            branding.get("affiliation"),
            branding.get("productTagline"),
            context.get("affiliation"));
    if (affiliation != null) {
      context.put("affiliation", affiliation);
    }

    return out;
  }

  public List<Map<String, Object>> enrichAll(String templateKey, List<Map<String, Object>> pages) {
    if (pages == null || pages.isEmpty()) {
      return List.of(enrich(templateKey, Map.of()));
    }
    return pages.stream().map(page -> enrich(templateKey, page)).toList();
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> settingsMap(Map<String, Object> module) {
    if (module == null) {
      return Map.of();
    }
    Object settings = module.get("settings");
    if (settings instanceof Map<?, ?> map) {
      return (Map<String, Object>) map;
    }
    return module;
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> brandingMap(Map<String, Object> theme) {
    if (theme == null) {
      return Map.of();
    }
    Object branding = theme.get("branding");
    if (branding instanceof Map<?, ?> map) {
      return (Map<String, Object>) map;
    }
    return Map.of();
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> mutableMap(Object raw) {
    if (raw instanceof Map<?, ?> map) {
      return new LinkedHashMap<>((Map<String, Object>) map);
    }
    return new LinkedHashMap<>();
  }

  private static void putIfAbsent(Map<String, Object> map, String key, Object value) {
    if (value == null) {
      return;
    }
    Object existing = map.get(key);
    if (existing == null || String.valueOf(existing).isBlank()) {
      map.put(key, value);
    }
  }

  private static String firstNonBlank(Object... values) {
    if (values == null) {
      return null;
    }
    for (Object value : values) {
      if (value == null) {
        continue;
      }
      String text = String.valueOf(value).trim();
      if (!text.isEmpty() && !"null".equalsIgnoreCase(text)) {
        return text;
      }
    }
    return null;
  }
}
