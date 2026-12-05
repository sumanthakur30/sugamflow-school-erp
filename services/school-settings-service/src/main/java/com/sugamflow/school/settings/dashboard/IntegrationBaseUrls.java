package com.sugamflow.school.settings.dashboard;

import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Resolves sibling service base URLs for the dashboard aggregator.
 *
 * <p>Inside Docker, {@code localhost}/{@code 127.0.0.1} points at the settings container itself, so
 * every sibling hop fails and Owner KPIs render as unavailable. When we detect a container runtime
 * (or {@code SCHOOL_DOCKER_DNS=true}), rewrite loopback hosts to Compose DNS names while leaving
 * explicit non-loopback URLs untouched.
 */
final class IntegrationBaseUrls {

  private IntegrationBaseUrls() {}

  static String student(String configured) {
    return resolve(configured, "student-service", 8191);
  }

  static String staff(String configured) {
    return resolve(configured, "staff-service", 8198);
  }

  static String fee(String configured) {
    return resolve(configured, "fee-service", 8190);
  }

  static String admission(String configured) {
    return resolve(configured, "admission-service", 8189);
  }

  static String attendance(String configured) {
    return resolve(configured, "attendance-service", 8192);
  }

  static String academic(String configured) {
    return resolve(configured, "academic-structure-service", 8199);
  }

  static String resolve(String configured, String dockerHost, int port) {
    String fallback = "http://" + dockerHost + ":" + port;
    if (configured == null || configured.isBlank()) {
      return fallback;
    }
    String trimmed = configured.trim().replaceAll("/$", "");
    if (!shouldRewriteLoopback()) {
      return trimmed;
    }
    try {
      URI uri = URI.create(trimmed);
      String host = uri.getHost();
      if (host == null) {
        return trimmed;
      }
      if ("localhost".equalsIgnoreCase(host) || "127.0.0.1".equals(host)) {
        return fallback;
      }
    } catch (IllegalArgumentException ignored) {
      return trimmed;
    }
    return trimmed;
  }

  static boolean shouldRewriteLoopback() {
    if ("true".equalsIgnoreCase(System.getenv("SCHOOL_DOCKER_DNS"))) {
      return true;
    }
    if ("true".equalsIgnoreCase(System.getProperty("school.docker.dns"))) {
      return true;
    }
    try {
      return Files.exists(Path.of("/.dockerenv"));
    } catch (Exception ignored) {
      return false;
    }
  }
}
