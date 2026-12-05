package com.sugamflow.school.settings.dashboard;

import com.sugamflow.school.common.tenant.TenantHeaders;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.config.SettingsProperties;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/** Best-effort RestClient hops to sibling School services for dashboard aggregates. */
@Component
public class DashboardSummaryClient {

  private static final Logger log = LoggerFactory.getLogger(DashboardSummaryClient.class);
  private static final ParameterizedTypeReference<Map<String, Object>> MAP_TYPE =
      new ParameterizedTypeReference<>() {};

  private final ObjectProvider<RestClient.Builder> restClientBuilder;
  private final SettingsProperties properties;

  public DashboardSummaryClient(
      ObjectProvider<RestClient.Builder> restClientBuilder, SettingsProperties properties) {
    this.restClientBuilder = restClientBuilder;
    this.properties = properties;
  }

  public Map<String, Object> students(TenantScope scope) {
    return getMap(studentBase() + "/api/student/directory/summary", scope);
  }

  public Map<String, Object> staff(TenantScope scope) {
    return getMap(staffBase() + "/api/staff/directory/summary", scope);
  }

  public Map<String, Object> fees(TenantScope scope) {
    String branch =
        scope.branchId() == null || scope.branchId().isBlank() ? "main" : scope.branchId();
    StringBuilder url =
        new StringBuilder(feeBase())
            .append("/api/fee/finance/summary?branchIds=")
            .append(encode(branch));
    if (scope.academicSessionId() != null && !scope.academicSessionId().isBlank()) {
      url.append("&academicSessionId=").append(encode(scope.academicSessionId()));
    }
    return getMap(url.toString(), scope);
  }

  public Map<String, Object> admissions(TenantScope scope) {
    return getMap(admissionBase() + "/api/admission/applications/summary", scope);
  }

  public Map<String, Object> leads(TenantScope scope) {
    return getMap(admissionBase() + "/api/admission/leads/summary", scope);
  }

  public Map<String, Object> attendance(TenantScope scope) {
    return getMap(attendanceBase() + "/api/attendance/summary", scope);
  }

  public Map<String, Object> teacherScope(TenantScope scope) {
    return getMap(academicBase() + "/api/academic/teacher-scope", scope);
  }

  public Map<String, Object> accessScope(TenantScope scope) {
    return getMap(studentBase() + "/api/student/access-scope", scope);
  }

  @SuppressWarnings("unchecked")
  public List<Map<String, Object>> mySlots(TenantScope scope) {
    Map<String, Object> envelope =
        getRaw(academicBase() + "/api/academic/timetable/my-slots", scope, MAP_TYPE);
    if (envelope == null) {
      return List.of();
    }
    Object data = envelope.get("data");
    if (data instanceof List<?> list) {
      return (List<Map<String, Object>>) list;
    }
    return List.of();
  }

  public List<Map<String, Object>> feeExceptions(TenantScope scope) {
    return getList(feeBase() + "/api/fee/exceptions", scope);
  }

  public List<Map<String, Object>> attendanceExceptions(TenantScope scope) {
    return getList(attendanceBase() + "/api/attendance/exceptions", scope);
  }

  public List<Map<String, Object>> expiringDocuments(TenantScope scope) {
    return getList(studentBase() + "/api/student/documents/expiring", scope);
  }

  String studentBase() {
    return IntegrationBaseUrls.student(properties.getIntegrations().getStudentBaseUrl());
  }

  String staffBase() {
    return IntegrationBaseUrls.staff(properties.getIntegrations().getStaffBaseUrl());
  }

  String feeBase() {
    return IntegrationBaseUrls.fee(properties.getIntegrations().getFeeBaseUrl());
  }

  String admissionBase() {
    return IntegrationBaseUrls.admission(properties.getIntegrations().getAdmissionBaseUrl());
  }

  String attendanceBase() {
    return IntegrationBaseUrls.attendance(properties.getIntegrations().getAttendanceBaseUrl());
  }

  String academicBase() {
    return IntegrationBaseUrls.academic(properties.getIntegrations().getAcademicBaseUrl());
  }

  private Map<String, Object> getMap(String url, TenantScope scope) {
    Map<String, Object> envelope = getRaw(url, scope, MAP_TYPE);
    return unwrap(envelope);
  }

  private List<Map<String, Object>> getList(String url, TenantScope scope) {
    try {
      Map<String, Object> envelope = getRaw(url, scope, MAP_TYPE);
      if (envelope == null) {
        return List.of();
      }
      Object data = envelope.get("data");
      if (data instanceof List<?> list) {
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> cast = (List<Map<String, Object>>) list;
        return cast;
      }
      return List.of();
    } catch (Exception ex) {
      log.debug("List GET {} failed: {}", url, ex.toString());
      return List.of();
    }
  }

  private <T> T getRaw(String url, TenantScope scope, ParameterizedTypeReference<T> type) {
    try {
      return restClientBuilder
          .getObject()
          .build()
          .get()
          .uri(url)
          .headers(h -> TenantHeaders.apply(h, scope))
          .retrieve()
          .body(type);
    } catch (RestClientResponseException ex) {
      log.warn("GET {} failed: {}", url, ex.getStatusCode());
      return null;
    } catch (Exception ex) {
      log.warn("GET {} failed: {}", url, ex.getMessage());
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
    return envelope;
  }

  private static String encode(String value) {
    return URLEncoder.encode(value, StandardCharsets.UTF_8);
  }
}
