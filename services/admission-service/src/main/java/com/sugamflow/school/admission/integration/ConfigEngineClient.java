package com.sugamflow.school.admission.integration;

import com.sugamflow.school.admission.config.AdmissionProperties;
import com.sugamflow.school.common.cache.TtlCache;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.common.tenant.TenantHeaders;
import com.sugamflow.school.common.workflow.WorkflowRuntimeBridge;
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

/**
 * Calls config engines over HTTP. Business behaviour stays in forms / workflows / rules /
 * subscription / settings — this client only orchestrates.
 */
@Component
public class ConfigEngineClient {

  private static final Logger log = LoggerFactory.getLogger(ConfigEngineClient.class);
  private static final ParameterizedTypeReference<Map<String, Object>> MAP_TYPE =
      new ParameterizedTypeReference<>() {};

  private final RestClient.Builder restClientBuilder;
  private final AdmissionProperties properties;
  private final WorkflowRuntimeBridge workflowRuntime;

  public ConfigEngineClient(RestClient.Builder restClientBuilder, AdmissionProperties properties) {
    this.restClientBuilder = restClientBuilder;
    this.properties = properties;
    this.workflowRuntime =
        new WorkflowRuntimeBridge(
            restClientBuilder, () -> properties.getIntegrations().getWorkflowsBaseUrl());
  }

  public Map<String, Object> startWorkflowRuntime(
      TenantScope scope,
      String workflowKey,
      String entityType,
      String entityId,
      String title,
      String callbackUrl,
      Map<String, Object> context) {
    return workflowRuntime.start(
        scope, workflowKey, entityType, entityId, title, callbackUrl, context);
  }

  public Map<String, Object> syncWorkflowRuntime(
      TenantScope scope,
      String workflowKey,
      String entityType,
      String entityId,
      String action,
      String remarks) {
    return workflowRuntime.syncDecision(
        scope, workflowKey, entityType, entityId, action, remarks);
  }

  private final TtlCache<String, Boolean> featureFlagCache = TtlCache.forConfig();
  private final TtlCache<String, Map<String, Object>> moduleSettingsCache = TtlCache.forConfig();
  private final TtlCache<String, Map<String, Object>> formCache = TtlCache.forConfig();
  private final TtlCache<String, Map<String, Object>> workflowCache = TtlCache.forConfig();

  public boolean isFeatureEnabled(TenantScope scope, String flag) {
    String cacheKey = scope.organizationId() + "|" + flag;
    Boolean enabled =
        featureFlagCache.get(
            cacheKey,
            key -> {
              Map<String, Object> body =
                  get(
                      properties.getIntegrations().getSubscriptionBaseUrl()
                          + "/api/subscription/feature-flags/"
                          + flag,
                      scope);
              return body == null ? null : Boolean.TRUE.equals(body.get("enabled"));
            });
    return Boolean.TRUE.equals(enabled);
  }

  public Map<String, Object> getModuleSettings(TenantScope scope, String moduleKey) {
    String cacheKey =
        scope.organizationId()
            + "|"
            + scope.branchId()
            + "|"
            + scope.academicSessionId()
            + "|"
            + moduleKey;
    Map<String, Object> body =
        moduleSettingsCache.get(
            cacheKey,
            key ->
                get(
                    properties.getIntegrations().getSettingsBaseUrl()
                        + "/api/config/modules/"
                        + moduleKey,
                    scope));
    return body != null ? body : Map.of();
  }

  /**
   * Tenant current academic session from student module {@code currentSessionKey} (AM-9). Used by
   * public apply paths when the client omits {@code academicSessionId}. Seeded default is
   * {@code 2025-26} when settings are unavailable.
   */
  @SuppressWarnings("unchecked")
  public String resolveCurrentAcademicSession(String organizationId, String branchId) {
    String org = organizationId == null ? "" : organizationId.trim();
    String branch =
        branchId == null || branchId.isBlank() ? "main" : branchId.trim();
    if (org.isBlank()) {
      return "2025-26";
    }
    TenantScope probe = new TenantScope(org, branch, "", "website-public", "PUBLIC");
    try {
      Map<String, Object> module = getModuleSettings(probe, "student");
      Object nested = module.get("settings");
      Map<String, Object> settings =
          nested instanceof Map<?, ?> m ? (Map<String, Object>) m : module;
      Object key = settings.get("currentSessionKey");
      if (key != null && !String.valueOf(key).isBlank()) {
        return String.valueOf(key).trim();
      }
    } catch (Exception ex) {
      log.warn(
          "resolveCurrentAcademicSession failed for org={}: {}", org, ex.getMessage());
    }
    return "2025-26";
  }

  public Map<String, Object> getForm(TenantScope scope, String formKey) {
    String cacheKey = scope.organizationId() + "|form|" + formKey;
    return formCache.get(
        cacheKey,
        key ->
            get(
                properties.getIntegrations().getFormsBaseUrl() + "/api/forms/" + formKey, scope));
  }

  /** Tenant + platform form definitions (for public slug resolution). */
  @SuppressWarnings("unchecked")
  public List<Map<String, Object>> listForms(TenantScope scope) {
    try {
      Map<String, Object> envelope =
          restClientBuilder
              .build()
              .get()
              .uri(properties.getIntegrations().getFormsBaseUrl() + "/api/forms")
              .headers(h -> applyTenant(h, scope))
              .retrieve()
              .body(MAP_TYPE);
      if (envelope == null) {
        return List.of();
      }
      Object data = envelope.get("data");
      if (data instanceof List<?> list) {
        return list.stream()
            .filter(Map.class::isInstance)
            .map(row -> (Map<String, Object>) row)
            .toList();
      }
      return List.of();
    } catch (Exception ex) {
      log.warn("listForms failed: {}", ex.getMessage());
      return List.of();
    }
  }

  public Map<String, Object> getWorkflow(TenantScope scope, String workflowKey) {
    String cacheKey = scope.organizationId() + "|workflow|" + workflowKey;
    return workflowCache.get(
        cacheKey,
        key ->
            get(
                properties.getIntegrations().getWorkflowsBaseUrl()
                    + "/api/workflows/"
                    + workflowKey,
                scope));
  }

  @SuppressWarnings("unchecked")
  public List<String> evaluateRules(TenantScope scope, Map<String, Object> context) {
    Map<String, Object> wrapped = post(
        properties.getIntegrations().getRulesBaseUrl() + "/api/rules/evaluate",
        scope,
        context);
    if (wrapped == null) {
      return List.of();
    }
    Object matched = wrapped.get("matchedActions");
    if (matched instanceof List<?> list) {
      return list.stream().map(String::valueOf).toList();
    }
    return List.of();
  }

  public Map<String, Object> previewNotification(
      TenantScope scope, String event, List<String> channels, String template) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("event", event);
    payload.put("channels", channels);
    payload.put("template", template);
    payload.put("intent", template);
    Map<String, Object> result =
        post(
            properties.getIntegrations().getNotificationConfigBaseUrl()
                + "/api/school/notification-config/preview",
            scope,
            payload);
    return result != null ? result : Map.of();
  }

  public Map<String, Object> resolveNotification(
      TenantScope scope, String event, String intent, Map<String, Object> variables) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("event", event);
    payload.put("intent", intent);
    payload.put("variables", variables != null ? variables : Map.of());
    Map<String, Object> result =
        post(
            properties.getIntegrations().getNotificationConfigBaseUrl()
                + "/api/school/notification-config/templates/resolve",
            scope,
            payload);
    return result != null ? result : Map.of();
  }

  public Map<String, Object> renderReport(
      TenantScope scope, String templateKey, Map<String, Object> data) {
    return renderReport(scope, templateKey, data, "PDF");
  }

  public Map<String, Object> renderReport(
      TenantScope scope, String templateKey, Map<String, Object> data, String format) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("format", format == null || format.isBlank() ? "PDF" : format);
    payload.put("data", data != null ? data : Map.of());
    Map<String, Object> result =
        post(
            properties.getIntegrations().getReportsBaseUrl()
                + "/api/reports/templates/"
                + templateKey
                + "/render",
            scope,
            payload);
    return result != null ? result : Map.of();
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

  private Map<String, Object> post(String url, TenantScope scope, Object body) {
    try {
      Map<String, Object> envelope =
          restClientBuilder
              .build()
              .post()
              .uri(url)
              .contentType(MediaType.APPLICATION_JSON)
              .headers(h -> applyTenant(h, scope))
              .body(body)
              .retrieve()
              .body(MAP_TYPE);
      return unwrap(envelope);
    } catch (RestClientResponseException ex) {
      log.warn("POST {} failed: {}", url, ex.getStatusCode());
      return null;
    } catch (Exception ex) {
      log.warn("POST {} failed: {}", url, ex.getMessage());
      return null;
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
    // evaluate returns { matchedActions: [...] } inside data
    Map<String, Object> wrap = new LinkedHashMap<>();
    wrap.put("value", data);
    if (data instanceof List) {
      wrap.put("matchedActions", data);
    }
    return wrap;
  }

  private static void applyTenant(
      org.springframework.http.HttpHeaders headers, TenantScope scope) {
    TenantHeaders.apply(headers, scope);
  }
}
