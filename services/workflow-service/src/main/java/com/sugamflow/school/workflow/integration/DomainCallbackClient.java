package com.sugamflow.school.workflow.integration;

import com.sugamflow.school.common.tenant.TenantHeaders;
import com.sugamflow.school.common.tenant.TenantScope;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/** Best-effort sync back to domain services so legacy status columns stay aligned. */
@Component
public class DomainCallbackClient {

  private static final Logger log = LoggerFactory.getLogger(DomainCallbackClient.class);
  private static final ParameterizedTypeReference<Map<String, Object>> MAP_TYPE =
      new ParameterizedTypeReference<>() {};

  private final RestClient.Builder restClientBuilder;

  public DomainCallbackClient(RestClient.Builder restClientBuilder) {
    this.restClientBuilder = restClientBuilder;
  }

  public void post(TenantScope scope, String absoluteOrRelativeUrl, Map<String, Object> body) {
    if (absoluteOrRelativeUrl == null || absoluteOrRelativeUrl.isBlank()) {
      return;
    }
    try {
      restClientBuilder
          .build()
          .post()
          .uri(absoluteOrRelativeUrl)
          .contentType(MediaType.APPLICATION_JSON)
          .headers(h -> TenantHeaders.apply(h, scope))
          .body(body == null ? Map.of() : body)
          .retrieve()
          .body(MAP_TYPE);
    } catch (Exception ex) {
      log.warn("Workflow domain callback failed url={} err={}", absoluteOrRelativeUrl, ex.getMessage());
    }
  }
}
