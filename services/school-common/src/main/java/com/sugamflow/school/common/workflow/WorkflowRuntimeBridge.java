package com.sugamflow.school.common.workflow;

import com.sugamflow.school.common.tenant.TenantHeaders;
import com.sugamflow.school.common.tenant.TenantScope;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

/**
 * Fail-open helper so domain services can mirror approvals into workflow-service runtime without
 * breaking legacy status columns when the runtime is down.
 */
public final class WorkflowRuntimeBridge {

  private static final Logger log = LoggerFactory.getLogger(WorkflowRuntimeBridge.class);
  private static final ParameterizedTypeReference<Map<String, Object>> MAP_TYPE =
      new ParameterizedTypeReference<>() {};

  private final RestClient.Builder restClientBuilder;
  private final Supplier<String> workflowsBaseUrl;

  public WorkflowRuntimeBridge(RestClient.Builder restClientBuilder, Supplier<String> workflowsBaseUrl) {
    this.restClientBuilder = restClientBuilder;
    this.workflowsBaseUrl = workflowsBaseUrl;
  }

  public Map<String, Object> start(
      TenantScope scope,
      String workflowKey,
      String entityType,
      String entityId,
      String title,
      String callbackUrl,
      Map<String, Object> context) {
    return start(scope, workflowKey, entityType, entityId, title, callbackUrl, context, false);
  }

  public Map<String, Object> start(
      TenantScope scope,
      String workflowKey,
      String entityType,
      String entityId,
      String title,
      String callbackUrl,
      Map<String, Object> context,
      boolean autoComplete) {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("workflowKey", workflowKey);
    body.put("entityType", entityType);
    body.put("entityId", entityId);
    body.put("title", title);
    body.put("autoComplete", autoComplete);
    if (callbackUrl != null && !callbackUrl.isBlank()) {
      body.put("callbackUrl", callbackUrl);
    }
    if (context != null && !context.isEmpty()) {
      body.put("context", context);
      Object pct = context.get("concessionPercent");
      if (pct == null && context.get("fees") instanceof Map<?, ?> fees) {
        pct = fees.get("concessionPercent");
      }
      if (pct != null) {
        body.put("concessionPercent", pct);
      }
    }
    return post("/api/workflows/runtime/instances", scope, body);
  }

  public Map<String, Object> syncDecision(
      TenantScope scope,
      String workflowKey,
      String entityType,
      String entityId,
      String action,
      String remarks) {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("workflowKey", workflowKey);
    body.put("entityType", entityType);
    body.put("entityId", entityId);
    body.put("action", action);
    if (remarks != null) {
      body.put("remarks", remarks);
    }
    return post("/api/workflows/runtime/sync", scope, body);
  }

  private Map<String, Object> post(String path, TenantScope scope, Map<String, Object> body) {
    String base = workflowsBaseUrl.get();
    if (base == null || base.isBlank()) {
      return null;
    }
    String url = base.endsWith("/") ? base.substring(0, base.length() - 1) + path : base + path;
    try {
      Map<String, Object> envelope =
          restClientBuilder
              .build()
              .post()
              .uri(url)
              .contentType(MediaType.APPLICATION_JSON)
              .headers(h -> TenantHeaders.apply(h, scope))
              .body(body)
              .retrieve()
              .body(MAP_TYPE);
      if (envelope == null) {
        return null;
      }
      Object data = envelope.get("data");
      if (data instanceof Map<?, ?> map) {
        @SuppressWarnings("unchecked")
        Map<String, Object> typed = (Map<String, Object>) map;
        return typed;
      }
      return envelope;
    } catch (Exception ex) {
      log.warn("Workflow runtime {} failed (fail-open): {}", path, ex.getMessage());
      return null;
    }
  }
}
