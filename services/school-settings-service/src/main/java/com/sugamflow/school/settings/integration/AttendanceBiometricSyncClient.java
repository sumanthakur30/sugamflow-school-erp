package com.sugamflow.school.settings.integration;

import com.sugamflow.school.common.tenant.TenantHeaders;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.config.SettingsProperties;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/**
 * D1: after attendance module_settings save, push punchIn/Out and halfDayThresholdMinutes into
 * biometric_rule. Best-effort — settings save still succeeds if attendance-service is down.
 */
@Component
public class AttendanceBiometricSyncClient {

  private static final Logger log = LoggerFactory.getLogger(AttendanceBiometricSyncClient.class);

  private final RestClient.Builder restClientBuilder;
  private final SettingsProperties properties;

  public AttendanceBiometricSyncClient(
      RestClient.Builder restClientBuilder, SettingsProperties properties) {
    this.restClientBuilder = restClientBuilder;
    this.properties = properties;
  }

  public void syncSchoolDay(TenantScope scope, Map<String, Object> settings) {
    if (scope == null || settings == null || settings.isEmpty()) {
      return;
    }
    Map<String, Object> body = new LinkedHashMap<>();
    String punchIn = text(settings.get("punchInTime"));
    String punchOut = text(settings.get("punchOutTime"));
    Object half = settings.get("halfDayThresholdMinutes");
    if (punchIn != null) {
      body.put("schoolStart", punchIn);
    }
    if (punchOut != null) {
      body.put("schoolEnd", punchOut);
    }
    if (half != null) {
      body.put("halfDayMinutes", half);
    }
    if (scope.branchId() != null && !scope.branchId().isBlank()) {
      body.put("branchId", scope.branchId());
    }
    if (body.isEmpty()) {
      return;
    }
    String url =
        properties.getIntegrations().getAttendanceBaseUrl() + "/api/attendance/biometric/rules";
    try {
      restClientBuilder
          .build()
          .put()
          .uri(url)
          .headers(h -> TenantHeaders.apply(h, scope))
          .body(body)
          .retrieve()
          .toBodilessEntity();
    } catch (RestClientResponseException ex) {
      log.warn(
          "Biometric school-day sync failed status={} org={} msg={}",
          ex.getStatusCode().value(),
          scope.organizationId(),
          ex.getResponseBodyAsString());
    } catch (RuntimeException ex) {
      log.warn(
          "Biometric school-day sync failed org={}: {}", scope.organizationId(), ex.getMessage());
    }
  }

  private static String text(Object raw) {
    if (raw == null) {
      return null;
    }
    String s = String.valueOf(raw).trim();
    return s.isEmpty() || "null".equalsIgnoreCase(s) ? null : s;
  }
}
