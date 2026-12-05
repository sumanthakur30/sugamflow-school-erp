package com.sugamflow.school.workflow.integration;

import com.sugamflow.school.common.tenant.TenantHeaders;
import com.sugamflow.school.common.tenant.TenantScope;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class RuleEngineClient {

  private static final Logger log = LoggerFactory.getLogger(RuleEngineClient.class);
  private static final ParameterizedTypeReference<Map<String, Object>> MAP_TYPE =
      new ParameterizedTypeReference<>() {};

  private final RestClient.Builder restClientBuilder;
  private final String rulesBaseUrl;

  public RuleEngineClient(
      RestClient.Builder restClientBuilder,
      @Value("${school.integrations.rules-base-url:http://localhost:8185}") String rulesBaseUrl) {
    this.restClientBuilder = restClientBuilder;
    this.rulesBaseUrl = rulesBaseUrl;
  }

  @SuppressWarnings("unchecked")
  public List<String> evaluate(TenantScope scope, Map<String, Object> context) {
    try {
      Map<String, Object> envelope =
          restClientBuilder
              .build()
              .post()
              .uri(rulesBaseUrl + "/api/rules/evaluate")
              .contentType(MediaType.APPLICATION_JSON)
              .headers(h -> TenantHeaders.apply(h, scope))
              .body(context == null ? Map.of() : context)
              .retrieve()
              .body(MAP_TYPE);
      if (envelope == null) {
        return List.of();
      }
      Object data = envelope.get("data");
      Map<String, Object> body =
          data instanceof Map<?, ?> map ? (Map<String, Object>) map : envelope;
      Object matched = body.get("matchedActions");
      if (matched instanceof List<?> list) {
        List<String> out = new ArrayList<>();
        for (Object item : list) {
          out.add(String.valueOf(item));
        }
        return out;
      }
      return List.of();
    } catch (Exception ex) {
      log.warn("Rule engine evaluate failed (fail-open): {}", ex.getMessage());
      return List.of();
    }
  }

  public Map<String, Object> evaluateDetailed(TenantScope scope, Map<String, Object> context) {
    List<String> matched = evaluate(scope, context);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("matchedActions", matched);
    return out;
  }
}
