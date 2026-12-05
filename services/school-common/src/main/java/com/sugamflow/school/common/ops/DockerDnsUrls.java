package com.sugamflow.school.common.ops;

import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Rewrites loopback sibling URLs to Compose DNS names inside Docker.
 *
 * <p>When {@code SCHOOL_DOCKER_DNS=true} or {@code /.dockerenv} is present, {@code localhost} /
 * {@code 127.0.0.1} point at the calling container itself and every engine hop fails. Explicit
 * non-loopback hosts are left untouched.
 */
public final class DockerDnsUrls {

  private DockerDnsUrls() {}

  public static String resolve(String configured, String dockerHost, int port) {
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

  public static boolean shouldRewriteLoopback() {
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
