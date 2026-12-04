package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AttachmentUrlSignerTest {

  private static final UUID ID = UUID.fromString("7d3c3b2e-4b1a-4f0e-9c1e-2a6c1b9f0d11");
  private static final Instant NOW = Instant.parse("2026-12-04T05:00:10Z");

  private static AttachmentUrlSigner signer(String secret, Instant at) {
    return new AttachmentUrlSigner(secret, 900, Clock.fixed(at, ZoneOffset.UTC));
  }

  private static String param(String url, String name) {
    for (String part : url.substring(url.indexOf('?') + 1).split("&")) {
      if (part.startsWith(name + "=")) {
        return part.substring(name.length() + 1);
      }
    }
    return null;
  }

  @Test
  void signedUrlUsesPublicPathAndVerifies() {
    AttachmentUrlSigner s = signer("secret-1", NOW);
    AttachmentUrlSigner.SignedUrl signed = s.sign(ID, "demo-school");

    assertTrue(signed.url().startsWith("/api/student/public/attachments/" + ID + "/content?org=demo-school&exp="));
    long exp = Long.parseLong(param(signed.url(), "exp"));
    assertEquals(signed.expiresAtEpochSeconds(), exp);
    assertTrue(exp >= NOW.getEpochSecond() + 900, "expiry must cover at least the TTL");
    assertTrue(s.verify(ID, "demo-school", exp, param(signed.url(), "sig")));
  }

  @Test
  void expiryIsBucketedSoRepeatedSigningReusesUrl() {
    AttachmentUrlSigner first = signer("secret-1", NOW);
    AttachmentUrlSigner later = signer("secret-1", NOW.plusSeconds(30));
    assertEquals(first.sign(ID, "demo-school").url(), later.sign(ID, "demo-school").url());
  }

  @Test
  void rejectsTamperedOrgIdExpiryOrSignature() {
    AttachmentUrlSigner s = signer("secret-1", NOW);
    String url = s.sign(ID, "demo-school").url();
    long exp = Long.parseLong(param(url, "exp"));
    String sig = param(url, "sig");

    assertFalse(s.verify(ID, "HCP-01", exp, sig), "cross-tenant replay");
    assertFalse(s.verify(UUID.randomUUID(), "demo-school", exp, sig), "other attachment");
    assertFalse(s.verify(ID, "demo-school", exp + 300, sig), "extended expiry");
    assertFalse(s.verify(ID, "demo-school", exp, sig.substring(1) + "A"), "forged signature");
    assertFalse(s.verify(ID, "demo-school", exp, ""), "missing signature");
    assertFalse(s.verify(ID, "demo-school", exp, null), "null signature");
  }

  @Test
  void rejectsExpiredAndFarFutureLinks() {
    AttachmentUrlSigner issuer = signer("secret-1", NOW);
    String url = issuer.sign(ID, "demo-school").url();
    long exp = Long.parseLong(param(url, "exp"));
    String sig = param(url, "sig");

    AttachmentUrlSigner afterExpiry = signer("secret-1", Instant.ofEpochSecond(exp + 1));
    assertFalse(afterExpiry.verify(ID, "demo-school", exp, sig));

    AttachmentUrlSigner farFuture = signer("secret-1", NOW);
    long tooFar = NOW.getEpochSecond() + 10 * 3600;
    assertFalse(farFuture.verify(ID, "demo-school", tooFar, sig));
  }

  @Test
  void differentSecretsProduceIncompatibleSignatures() {
    String a = param(signer("secret-1", NOW).sign(ID, "demo-school").url(), "sig");
    String b = param(signer("secret-2", NOW).sign(ID, "demo-school").url(), "sig");
    assertNotEquals(a, b);
    long exp = signer("secret-1", NOW).sign(ID, "demo-school").expiresAtEpochSeconds();
    assertFalse(signer("secret-2", NOW).verify(ID, "demo-school", exp, a));
  }

  @Test
  void blankSecretFallsBackToEphemeralKeyThatStillVerifiesLocally() {
    AttachmentUrlSigner s = signer("  ", NOW);
    AttachmentUrlSigner.SignedUrl signed = s.sign(ID, "demo-school");
    assertTrue(s.verify(ID, "demo-school", signed.expiresAtEpochSeconds(), param(signed.url(), "sig")));
    AttachmentUrlSigner other = signer("", NOW);
    assertFalse(
        other.verify(ID, "demo-school", signed.expiresAtEpochSeconds(), param(signed.url(), "sig")),
        "ephemeral keys must be random, never a shared default");
  }

  @Test
  void orgIsUrlEncoded() {
    String url = signer("secret-1", NOW).sign(ID, "Demo School&x=1").url();
    assertTrue(url.contains("org=Demo+School%26x%3D1&"));
  }
}
