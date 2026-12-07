package com.sugamflow.school.academic.integration;

import com.sugamflow.school.academic.config.AcademicProperties;
import com.sugamflow.school.common.tenant.TenantHeaders;
import com.sugamflow.school.common.tenant.TenantScope;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Cross-service dependency probes for CSR-4 hard-delete guards (D4a).
 *
 * <p>Transport failures fail open (log + treat as unused) so local academic-only runs stay usable;
 * a successful hit with dependents refuses delete.
 */
@Component
public class DeleteDependencyClient {

  private static final Logger log = LoggerFactory.getLogger(DeleteDependencyClient.class);
  private static final ParameterizedTypeReference<Map<String, Object>> MAP_TYPE =
      new ParameterizedTypeReference<>() {};

  private final RestClient.Builder restClientBuilder;
  private final AcademicProperties properties;

  public DeleteDependencyClient(RestClient.Builder restClientBuilder, AcademicProperties properties) {
    this.restClientBuilder = restClientBuilder;
    this.properties = properties;
  }

  /** True when student directory has ≥1 ACTIVE-ish row matching any enrollment label. */
  public boolean hasEnrolledStudents(TenantScope scope, Collection<String> labels) {
    Set<String> candidates = normalizeLabels(labels);
    if (candidates.isEmpty()) {
      return false;
    }
    for (String label : candidates) {
      if (directoryHasMatch(scope, "classSection", label)) {
        return true;
      }
      if (directoryHasMatch(scope, "classLike", label + "%")) {
        return true;
      }
    }
    return false;
  }

  public boolean hasExamDefinitions(TenantScope scope, UUID sectionId) {
    if (sectionId == null) {
      return false;
    }
    String base = trimSlash(properties.getIntegrations().getExamBaseUrl());
    if (base.isBlank()) {
      return false;
    }
    String url = base + "/api/exam/definitions?sectionId=" + sectionId;
    try {
      Map<String, Object> envelope =
          restClientBuilder
              .build()
              .get()
              .uri(url)
              .headers(h -> TenantHeaders.apply(h, scope))
              .retrieve()
              .body(MAP_TYPE);
      return !listData(envelope).isEmpty();
    } catch (Exception ex) {
      log.warn("Exam dependency lookup failed for section {}: {}", sectionId, ex.getMessage());
      return false;
    }
  }

  public boolean hasAttendanceSessions(TenantScope scope, UUID sectionId) {
    if (sectionId == null) {
      return false;
    }
    String base = trimSlash(properties.getIntegrations().getAttendanceBaseUrl());
    if (base.isBlank()) {
      return false;
    }
    String url = base + "/api/attendance/sections/" + sectionId + "/usage";
    try {
      Map<String, Object> envelope =
          restClientBuilder
              .build()
              .get()
              .uri(url)
              .headers(h -> TenantHeaders.apply(h, scope))
              .retrieve()
              .body(MAP_TYPE);
      if (envelope == null) {
        return false;
      }
      Object data = envelope.get("data");
      if (!(data instanceof Map<?, ?> map)) {
        return false;
      }
      Object referenced = map.get("referenced");
      if (referenced instanceof Boolean b) {
        return b;
      }
      return "true".equalsIgnoreCase(String.valueOf(referenced));
    } catch (Exception ex) {
      log.warn("Attendance dependency lookup failed for section {}: {}", sectionId, ex.getMessage());
      return false;
    }
  }

  private boolean directoryHasMatch(TenantScope scope, String param, String value) {
    String base = trimSlash(properties.getIntegrations().getStudentBaseUrl());
    if (base.isBlank() || value == null || value.isBlank()) {
      return false;
    }
    String url =
        base
            + "/api/student/directory/students?page=0&size=1&"
            + param
            + "="
            + URLEncoder.encode(value.trim(), StandardCharsets.UTF_8);
    try {
      Map<String, Object> envelope =
          restClientBuilder
              .build()
              .get()
              .uri(url)
              .headers(h -> TenantHeaders.apply(h, scope))
              .retrieve()
              .body(MAP_TYPE);
      if (envelope == null) {
        return false;
      }
      Object data = envelope.get("data");
      if (!(data instanceof Map<?, ?> page)) {
        return false;
      }
      Object total = page.get("totalElements");
      if (total instanceof Number n && n.longValue() > 0) {
        return true;
      }
      Object items = page.get("items");
      return items instanceof List<?> list && !list.isEmpty();
    } catch (Exception ex) {
      log.warn("Student enrollment lookup failed ({}={}): {}", param, value, ex.getMessage());
      return false;
    }
  }

  @SuppressWarnings("unchecked")
  private static List<Map<String, Object>> listData(Map<String, Object> envelope) {
    if (envelope == null) {
      return List.of();
    }
    Object data = envelope.get("data");
    if (!(data instanceof List<?> list)) {
      return List.of();
    }
    List<Map<String, Object>> out = new ArrayList<>();
    for (Object item : list) {
      if (item instanceof Map<?, ?> m) {
        out.add((Map<String, Object>) m);
      }
    }
    return out;
  }

  private static Set<String> normalizeLabels(Collection<String> labels) {
    Set<String> out = new LinkedHashSet<>();
    if (labels == null) {
      return out;
    }
    for (String raw : labels) {
      if (raw == null) {
        continue;
      }
      String value = raw.trim();
      if (!value.isEmpty()) {
        out.add(value);
      }
    }
    return out;
  }

  private static String trimSlash(String url) {
    if (url == null) {
      return "";
    }
    String value = url.trim();
    while (value.endsWith("/")) {
      value = value.substring(0, value.length() - 1);
    }
    return value;
  }
}
