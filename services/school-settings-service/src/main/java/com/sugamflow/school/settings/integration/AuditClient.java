package com.sugamflow.school.settings.integration;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.common.tenant.TenantHeaders;
import com.sugamflow.school.settings.config.SettingsProperties;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/**
 * Sends config-change audit rows to audit-service. Delivery is best-effort for the caller (a save
 * never fails because audit is down) but never silent: transient failures (I/O, 5xx, 429) are
 * retried with bounded backoff, and every final failure is logged at ERROR with a structured
 * {@code event=config_audit_failed} line and counted in {@code school.config_audit.records}.
 */
@Component
public class AuditClient {

  public static final String SKIP_HEADER = "X-Skip-Config-Audit";
  static final String METRIC = "school.config_audit.records";

  private static final Logger log = LoggerFactory.getLogger(AuditClient.class);
  private static final int MAX_ATTEMPTS_CAP = 5;
  private static final long MAX_BACKOFF_MS = 2_000;

  @FunctionalInterface
  interface Sleeper {
    void sleep(long millis) throws InterruptedException;
  }

  private final RestClient.Builder restClientBuilder;
  private final SettingsProperties properties;
  private final ObjectMapper objectMapper;
  private final MeterRegistry meters;
  private Sleeper sleeper = Thread::sleep;

  @Autowired
  public AuditClient(
      RestClient.Builder restClientBuilder,
      SettingsProperties properties,
      ObjectMapper objectMapper,
      ObjectProvider<MeterRegistry> meters) {
    this(restClientBuilder, properties, objectMapper, meters.getIfAvailable());
  }

  AuditClient(
      RestClient.Builder restClientBuilder,
      SettingsProperties properties,
      ObjectMapper objectMapper,
      MeterRegistry meters) {
    this.restClientBuilder = restClientBuilder;
    this.properties = properties;
    this.objectMapper = objectMapper;
    this.meters = meters;
  }

  void setSleeper(Sleeper sleeper) {
    this.sleeper = sleeper;
  }

  /** @return true when audit-service accepted the row (false when skipped or failed). */
  public boolean recordChange(
      String entityType, String entityKey, Object oldValue, Object newValue, String reason) {
    if (shouldSkip()) {
      return false;
    }
    TenantScope scope = TenantContext.get().orElse(null);
    if (scope == null) {
      return false;
    }
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("entityType", entityType);
    body.put("entityKey", entityKey);
    body.put("oldValue", toAuditMap(oldValue));
    body.put("newValue", toAuditMap(newValue));
    body.put("reason", reason);
    body.put("status", "PENDING_APPROVAL");

    int maxAttempts = Math.max(1, Math.min(MAX_ATTEMPTS_CAP, properties.getAudit().getMaxAttempts()));
    String uri = properties.getIntegrations().getAuditBaseUrl() + "/api/audit/config-changes";
    String lastStatus = "";
    String lastError = "";
    int attempt = 0;
    while (attempt < maxAttempts) {
      attempt++;
      try {
        restClientBuilder
            .build()
            .post()
            .uri(uri)
            .contentType(MediaType.APPLICATION_JSON)
            .headers(h -> TenantHeaders.apply(h, scope))
            .body(body)
            .retrieve()
            .toBodilessEntity();
        count("success");
        if (attempt > 1) {
          log.info(
              "event=config_audit_recovered entityType={} entityKey={} tenantId={} attempts={}",
              entityType,
              entityKey,
              scope.organizationId(),
              attempt);
        }
        return true;
      } catch (RestClientResponseException ex) {
        lastStatus = String.valueOf(ex.getStatusCode().value());
        lastError = truncate(ex.getResponseBodyAsString());
        if (!isRetryable(ex.getStatusCode().value())) {
          break;
        }
      } catch (ResourceAccessException ex) {
        lastStatus = "IO";
        lastError = truncate(ex.getMessage());
      } catch (RuntimeException ex) {
        lastStatus = ex.getClass().getSimpleName();
        lastError = truncate(ex.getMessage());
        break;
      }
      if (attempt < maxAttempts) {
        count("retried");
        if (!backoff(attempt)) {
          break;
        }
      }
    }
    count("failure");
    log.error(
        "event=config_audit_failed entityType={} entityKey={} tenantId={} branchId={} userId={}"
            + " attempts={} status={} auditUrl={} error=\"{}\"",
        entityType,
        entityKey,
        scope.organizationId(),
        scope.branchId(),
        scope.userId(),
        attempt,
        lastStatus,
        uri,
        lastError);
    return false;
  }

  private static boolean isRetryable(int status) {
    return status >= 500 || status == 429;
  }

  private boolean backoff(int attempt) {
    long base = Math.max(0, properties.getAudit().getRetryBackoffMs());
    long delay = Math.min(MAX_BACKOFF_MS, base << (attempt - 1));
    if (delay == 0) {
      return true;
    }
    try {
      sleeper.sleep(delay);
      return true;
    } catch (InterruptedException ex) {
      Thread.currentThread().interrupt();
      return false;
    }
  }

  private void count(String outcome) {
    if (meters != null) {
      Counter.builder(METRIC).tag("outcome", outcome).register(meters).increment();
    }
  }

  private static String truncate(String value) {
    if (value == null) {
      return "";
    }
    String oneLine = value.replace('\n', ' ').replace('"', '\'');
    return oneLine.length() > 300 ? oneLine.substring(0, 300) + "..." : oneLine;
  }

  private boolean shouldSkip() {
    try {
      var attrs =
          org.springframework.web.context.request.RequestContextHolder.getRequestAttributes();
      if (attrs
          instanceof
          org.springframework.web.context.request.ServletRequestAttributes servletAttrs) {
        String skip = servletAttrs.getRequest().getHeader(SKIP_HEADER);
        return "true".equalsIgnoreCase(skip) || "1".equals(skip);
      }
    } catch (Exception ignored) {
      // no request context
    }
    return false;
  }

  private Map<String, Object> toAuditMap(Object value) {
    if (value == null) {
      return null;
    }
    if (value instanceof Map<?, ?> map) {
      return objectMapper.convertValue(map, new TypeReference<Map<String, Object>>() {});
    }
    if (value instanceof List<?> list) {
      Map<String, Object> wrap = new LinkedHashMap<>();
      wrap.put("nodes", objectMapper.convertValue(list, new TypeReference<List<Object>>() {}));
      return wrap;
    }
    return objectMapper.convertValue(value, new TypeReference<Map<String, Object>>() {});
  }
}
