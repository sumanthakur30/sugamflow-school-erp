package com.sugamflow.school.common.ops;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class DockerDnsUrlsTest {

  @Test
  void blankFallsBackToComposeDns() {
    assertEquals(
        "http://form-builder-service:8183",
        DockerDnsUrls.resolve("  ", "form-builder-service", 8183));
  }

  @Test
  void explicitHostPreserved() {
    assertEquals(
        "http://form-builder-service:8183",
        DockerDnsUrls.resolve("http://form-builder-service:8183", "form-builder-service", 8183));
  }

  @Test
  void loopbackRewrittenWhenDockerDnsForced() {
    System.setProperty("school.docker.dns", "true");
    try {
      assertTrue(DockerDnsUrls.shouldRewriteLoopback());
      assertEquals(
          "http://workflow-service:8184",
          DockerDnsUrls.resolve("http://localhost:8184", "workflow-service", 8184));
      assertEquals(
          "http://subscription-service:8182",
          DockerDnsUrls.resolve("http://127.0.0.1:8182/", "subscription-service", 8182));
    } finally {
      System.clearProperty("school.docker.dns");
    }
  }
}
