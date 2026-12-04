package com.sugamflow.school.settings.integration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withBadRequest;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.config.SettingsProperties;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class AuditClientTest {

  private static final String URL = "http://audit-service:8188/api/audit/config-changes";

  private MockRestServiceServer server;
  private SimpleMeterRegistry meters;
  private AuditClient client;
  private final List<Long> sleeps = new ArrayList<>();

  @BeforeEach
  void setUp() {
    RestClient.Builder builder = RestClient.builder();
    server = MockRestServiceServer.bindTo(builder).build();
    SettingsProperties props = new SettingsProperties();
    props.getIntegrations().setAuditBaseUrl("http://audit-service:8188");
    props.getAudit().setMaxAttempts(3);
    props.getAudit().setRetryBackoffMs(100);
    meters = new SimpleMeterRegistry();
    client = new AuditClient(builder, props, new ObjectMapper(), meters);
    client.setSleeper(sleeps::add);
    TenantContext.set(new TenantScope("demo-school", "main", "2025-26", "admin", "SHOP_OWNER"));
  }

  @AfterEach
  void clear() {
    TenantContext.clear();
  }

  private double count(String outcome) {
    var c = meters.find(AuditClient.METRIC).tag("outcome", outcome).counter();
    return c == null ? 0 : c.count();
  }

  private boolean record() {
    return client.recordChange("MENU_CONFIG", "menu", Map.of("a", 1), Map.of("a", 2), "Menu saved");
  }

  @Test
  void deliversOnFirstAttemptWithTenantHeaders() {
    server
        .expect(ExpectedCount.once(), requestTo(URL))
        .andExpect(method(HttpMethod.POST))
        .andExpect(header("X-Tenant-Id", "demo-school"))
        .andRespond(withSuccess());

    assertTrue(record());
    server.verify();
    assertEquals(1, count("success"));
    assertTrue(sleeps.isEmpty());
  }

  @Test
  void retriesTransientFailureWithBackoffThenSucceeds() {
    server.expect(ExpectedCount.once(), requestTo(URL)).andRespond(withServerError());
    server.expect(ExpectedCount.once(), requestTo(URL)).andRespond(withSuccess());

    assertTrue(record());
    server.verify();
    assertEquals(List.of(100L), sleeps);
    assertEquals(1, count("retried"));
    assertEquals(1, count("success"));
    assertEquals(0, count("failure"));
  }

  @Test
  void auditOutageIsBoundedCountedAndNeverThrows() {
    server.expect(ExpectedCount.times(3), requestTo(URL)).andRespond(withServerError());

    assertFalse(record());
    server.verify();
    assertEquals(List.of(100L, 200L), sleeps, "exponential backoff between the 3 attempts");
    assertEquals(1, count("failure"));
  }

  @Test
  void clientErrorsAreNotRetried() {
    server.expect(ExpectedCount.once(), requestTo(URL)).andRespond(withBadRequest());

    assertFalse(record());
    server.verify();
    assertTrue(sleeps.isEmpty());
    assertEquals(1, count("failure"));
  }

  @Test
  void skipsWithoutTenantContext() {
    TenantContext.clear();
    assertFalse(record());
    server.verify();
    assertEquals(0, count("failure"));
  }
}
