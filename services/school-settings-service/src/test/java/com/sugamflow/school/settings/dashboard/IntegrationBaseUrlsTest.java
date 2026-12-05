package com.sugamflow.school.settings.dashboard;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

class IntegrationBaseUrlsTest {

  @AfterEach
  void clearFlag() {
    System.clearProperty("school.docker.dns");
  }

  @Test
  void leavesNonLoopbackUntouched() {
    System.setProperty("school.docker.dns", "true");
    assertEquals(
        "http://student-service:8191",
        IntegrationBaseUrls.student("http://student-service:8191"));
    assertEquals(
        "http://custom-host:9000", IntegrationBaseUrls.fee("http://custom-host:9000"));
  }

  @Test
  void rewritesLocalhostWhenDockerDnsEnabled() {
    System.setProperty("school.docker.dns", "true");
    assertEquals("http://student-service:8191", IntegrationBaseUrls.student("http://localhost:8191"));
    assertEquals("http://staff-service:8198", IntegrationBaseUrls.staff("http://127.0.0.1:8198"));
    assertEquals("http://fee-service:8190", IntegrationBaseUrls.fee("http://localhost:8190/"));
    assertEquals(
        "http://admission-service:8189", IntegrationBaseUrls.admission("http://localhost:8189"));
    assertEquals(
        "http://attendance-service:8192", IntegrationBaseUrls.attendance("http://localhost:8192"));
    assertEquals(
        "http://academic-structure-service:8199",
        IntegrationBaseUrls.academic("http://localhost:8199"));
  }

  @Test
  void blankFallsBackToDockerHost() {
    System.setProperty("school.docker.dns", "true");
    assertEquals("http://student-service:8191", IntegrationBaseUrls.student("  "));
    assertTrue(IntegrationBaseUrls.shouldRewriteLoopback());
  }

  @Test
  void keepsLocalhostWhenNotInDockerMode() {
    System.clearProperty("school.docker.dns");
    // Without SCHOOL_DOCKER_DNS / /.dockerenv, loopback stays for local jar runs.
    if (!IntegrationBaseUrls.shouldRewriteLoopback()) {
      assertEquals("http://localhost:8191", IntegrationBaseUrls.student("http://localhost:8191"));
    }
  }
}
