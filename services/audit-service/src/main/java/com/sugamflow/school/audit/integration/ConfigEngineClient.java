package com.sugamflow.school.audit.integration;

import com.sugamflow.school.audit.config.AuditProperties;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.common.tenant.TenantHeaders;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

@Component
public class ConfigEngineClient {

  private static final Logger log = LoggerFactory.getLogger(ConfigEngineClient.class);
  private static final ParameterizedTypeReference<Map<String, Object>> MAP_TYPE =
      new ParameterizedTypeReference<>() {};

  private final RestClient.Builder restClientBuilder;
  private final AuditProperties properties;

  public ConfigEngineClient(RestClient.Builder restClientBuilder, AuditProperties properties) {
    this.restClientBuilder = restClientBuilder;
    this.properties = properties;
  }

  public boolean isFeatureEnabled(TenantScope scope, String flag) {
    Map<String, Object> body =
        get(
            properties.getIntegrations().getSubscriptionBaseUrl()
                + "/api/subscription/feature-flags/"
                + flag,
            scope);
    return body != null && Boolean.TRUE.equals(body.get("enabled"));
  }

  public void restoreDesignTheme(TenantScope scope, Map<String, Object> theme) {
    put(
        properties.getIntegrations().getSettingsBaseUrl() + "/api/config/design-studio/theme",
        scope,
        theme != null ? theme : Map.of());
  }

  public void restoreModuleSettings(TenantScope scope, String moduleKey, Map<String, Object> body) {
    put(
        properties.getIntegrations().getSettingsBaseUrl() + "/api/config/modules/" + moduleKey,
        scope,
        body != null ? body : Map.of());
  }

  /**
   * Restores a module document at the tier it was originally written to. {@code scope} already
   * carries that tier's branch and session, so the settings service addresses the same row.
   */
  public void restoreModuleSettingsAtTier(
      TenantScope scope, String moduleKey, Map<String, Object> body, String tier) {
    put(
        properties.getIntegrations().getSettingsBaseUrl()
            + "/api/config/modules/"
            + moduleKey
            + "?tier="
            + tier,
        scope,
        body != null ? body : Map.of());
  }

  /** Undoes the creation of a tier override by removing it. */
  public void deleteModuleOverride(TenantScope scope, String moduleKey, String tier) {
    delete(
        properties.getIntegrations().getSettingsBaseUrl()
            + "/api/config/modules/"
            + moduleKey
            + "?tier="
            + tier,
        scope);
  }

  public void restoreLocalization(TenantScope scope, Map<String, Object> body) {
    put(
        properties.getIntegrations().getSettingsBaseUrl() + "/api/config/localization",
        scope,
        body != null ? body : Map.of());
  }

  public void restoreMenus(TenantScope scope, Object menus) {
    Object payload = menus;
    if (menus instanceof Map<?, ?> map && map.containsKey("nodes")) {
      payload = map.get("nodes");
    } else if (menus instanceof Map<?, ?> map && map.containsKey("value")) {
      payload = map.get("value");
    }
    put(
        properties.getIntegrations().getSettingsBaseUrl() + "/api/config/menus",
        scope,
        payload != null ? payload : List.of());
  }

  /**
   * List Phase 8 — restore a list-view override. {@code entityKey} is {@code
   * pageKey|SCOPE|branchOr-|roleOr-}. A snapshot with {@code cleared=true} deletes the override.
   */
  public void restoreListViewConfig(
      TenantScope scope, String entityKey, Map<String, Object> snapshot) {
    String[] parts = entityKey == null ? new String[0] : entityKey.split("\\|", -1);
    String pageKey = parts.length > 0 ? parts[0] : "";
    String scopeKind = parts.length > 1 && !parts[1].isBlank() ? parts[1] : "SCHOOL";
    String branchId = parts.length > 2 && !"-".equals(parts[2]) ? parts[2] : "";
    String roleCode = parts.length > 3 && !"-".equals(parts[3]) ? parts[3] : "";
    if (pageKey.isBlank()) {
      throw new IllegalStateException("LIST_VIEW_CONFIG rollback missing pageKey");
    }
    StringBuilder url =
        new StringBuilder(properties.getIntegrations().getSettingsBaseUrl())
            .append("/api/config/lists/config/")
            .append(pageKey)
            .append("?scope=")
            .append(scopeKind);
    if (!branchId.isBlank()) {
      url.append("&branchId=").append(branchId);
    }
    if (!roleCode.isBlank()) {
      url.append("&roleCode=").append(roleCode);
    }
    if (snapshot != null && Boolean.TRUE.equals(snapshot.get("cleared"))) {
      delete(url.toString(), scope);
      return;
    }
    put(url.toString(), scope, snapshot != null ? snapshot : Map.of());
  }

  /**
   * Form Layout Phase 8 — restore a form-layout override. {@code entityKey} is {@code
   * formKey|SCOPE|branchOr-|roleOr-}. A snapshot with {@code cleared=true} deletes the override.
   * Tenant headers are applied; {@code X-Skip-Config-Audit} avoids restore noise.
   */
  public void restoreFormLayoutConfig(
      TenantScope scope, String entityKey, Map<String, Object> snapshot) {
    String[] parts = entityKey == null ? new String[0] : entityKey.split("\\|", -1);
    String formKey = parts.length > 0 ? parts[0] : "";
    String scopeKind = parts.length > 1 && !parts[1].isBlank() ? parts[1] : "SCHOOL";
    String branchId = parts.length > 2 && !"-".equals(parts[2]) ? parts[2] : "";
    String roleCode = parts.length > 3 && !"-".equals(parts[3]) ? parts[3] : "";
    if (formKey.isBlank()) {
      throw new IllegalStateException("FORM_LAYOUT_CONFIG rollback missing formKey");
    }
    StringBuilder url =
        new StringBuilder(properties.getIntegrations().getSettingsBaseUrl())
            .append("/api/config/form-layouts/config/")
            .append(formKey)
            .append("?scope=")
            .append(scopeKind);
    if (!branchId.isBlank()) {
      url.append("&branchId=").append(branchId);
    }
    if (!roleCode.isBlank()) {
      url.append("&roleCode=").append(roleCode);
    }
    if (snapshot != null && Boolean.TRUE.equals(snapshot.get("cleared"))) {
      delete(url.toString(), scope);
      return;
    }
    put(url.toString(), scope, snapshotBodyForFormLayout(snapshot));
  }

  /** Strip audit-only keys so the settings PUT matches SchoolFormLayoutSaveRequest. */
  private static Map<String, Object> snapshotBodyForFormLayout(Map<String, Object> snapshot) {
    if (snapshot == null || snapshot.isEmpty()) {
      return Map.of();
    }
    Map<String, Object> body = new LinkedHashMap<>();
    if (snapshot.get("tabs") != null) {
      body.put("tabs", snapshot.get("tabs"));
    }
    if (snapshot.get("layoutMode") != null) {
      body.put("layoutMode", snapshot.get("layoutMode"));
    }
    if (snapshot.get("locked") != null) {
      body.put("locked", snapshot.get("locked"));
    }
    return body;
  }

  private void delete(String url, TenantScope scope) {
    try {
      restClientBuilder
          .build()
          .delete()
          .uri(url)
          .headers(
              h -> {
                applyTenant(h, scope);
                h.set("X-Skip-Config-Audit", "true");
              })
          .retrieve()
          .toBodilessEntity();
    } catch (RestClientResponseException ex) {
      log.warn("DELETE {} failed: {}", url, ex.getStatusCode());
      throw new IllegalStateException("Failed to apply rollback to settings: " + ex.getStatusCode());
    } catch (Exception ex) {
      log.warn("DELETE {} failed: {}", url, ex.getMessage());
      throw new IllegalStateException("Failed to apply rollback to settings: " + ex.getMessage());
    }
  }

  private Map<String, Object> get(String url, TenantScope scope) {
    try {
      Map<String, Object> envelope =
          restClientBuilder
              .build()
              .get()
              .uri(url)
              .headers(h -> applyTenant(h, scope))
              .retrieve()
              .body(MAP_TYPE);
      return unwrap(envelope);
    } catch (RestClientResponseException ex) {
      log.warn("GET {} failed: {}", url, ex.getStatusCode());
      return null;
    } catch (Exception ex) {
      log.warn("GET {} failed: {}", url, ex.getMessage());
      return null;
    }
  }

  private void put(String url, TenantScope scope, Object body) {
    try {
      restClientBuilder
          .build()
          .put()
          .uri(url)
          .contentType(MediaType.APPLICATION_JSON)
          .headers(
              h -> {
                applyTenant(h, scope);
                // Avoid re-auditing restores (would loop / noise).
                h.set("X-Skip-Config-Audit", "true");
              })
          .body(body)
          .retrieve()
          .toBodilessEntity();
    } catch (RestClientResponseException ex) {
      log.warn("PUT {} failed: {}", url, ex.getStatusCode());
      throw new IllegalStateException("Failed to apply rollback to settings: " + ex.getStatusCode());
    } catch (Exception ex) {
      log.warn("PUT {} failed: {}", url, ex.getMessage());
      throw new IllegalStateException("Failed to apply rollback to settings: " + ex.getMessage());
    }
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> unwrap(Map<String, Object> envelope) {
    if (envelope == null) {
      return null;
    }
    Object data = envelope.get("data");
    if (data instanceof Map<?, ?> map) {
      return (Map<String, Object>) map;
    }
    if (data == null) {
      return envelope;
    }
    Map<String, Object> wrap = new LinkedHashMap<>();
    wrap.put("value", data);
    return wrap;
  }

  private static void applyTenant(
      org.springframework.http.HttpHeaders headers, TenantScope scope) {
    TenantHeaders.apply(headers, scope);
  }
}
