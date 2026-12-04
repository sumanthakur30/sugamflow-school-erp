package com.sugamflow.school.student.service;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.Base64;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Short-lived HMAC-SHA256 signed URLs for student photo content, so {@code <img src>} works without
 * an {@code Authorization} header. The signature binds attachment id + organization + expiry.
 * Expiry is rounded up to a bucket boundary so repeated page loads reuse one URL (browser cache).
 */
@Component
public class AttachmentUrlSigner {

  public static final String PUBLIC_CONTENT_PREFIX = "/api/student/public/attachments/";

  private static final Logger log = LoggerFactory.getLogger(AttachmentUrlSigner.class);
  private static final String HMAC = "HmacSHA256";
  private static final String KEY_CONTEXT = "sugamflow.student-attachment-url.v1";
  private static final long MIN_TTL_SECONDS = 60;
  private static final long MAX_TTL_SECONDS = 24 * 3600;

  private final byte[] key;
  private final long ttlSeconds;
  private final long bucketSeconds;
  private final Clock clock;

  @Autowired
  public AttachmentUrlSigner(
      @Value("${student.attachments.signing-secret:}") String signingSecret,
      @Value("${SECURITY_INTERNAL_API_KEY:}") String internalApiKey,
      @Value("${SECURITY_INVITE_INTERNAL_KEY:}") String inviteInternalKey,
      @Value("${student.attachments.signed-url-ttl-seconds:900}") long ttlSeconds) {
    this(firstNonBlank(signingSecret, internalApiKey, inviteInternalKey), ttlSeconds, Clock.systemUTC());
  }

  AttachmentUrlSigner(String secret, long ttlSeconds, Clock clock) {
    this.clock = clock;
    this.ttlSeconds = Math.max(MIN_TTL_SECONDS, Math.min(MAX_TTL_SECONDS, ttlSeconds));
    this.bucketSeconds = Math.max(MIN_TTL_SECONDS, this.ttlSeconds / 3);
    byte[] base;
    if (secret == null || secret.isBlank()) {
      base = new byte[32];
      new SecureRandom().nextBytes(base);
      log.warn(
          "event=attachment_signing_secret_missing detail=\"Using an ephemeral per-process key;"
              + " set STUDENT_ATTACHMENT_SIGNING_SECRET or SECURITY_INTERNAL_API_KEY so signed"
              + " photo URLs survive restarts and work across replicas\"");
    } else {
      base = secret.trim().getBytes(StandardCharsets.UTF_8);
    }
    // Derived key: a leaked photo signature never doubles as a signature for other uses of the base secret.
    this.key = hmac(base, KEY_CONTEXT.getBytes(StandardCharsets.UTF_8));
  }

  public record SignedUrl(String url, long expiresAtEpochSeconds) {}

  public SignedUrl sign(UUID attachmentId, String organizationId) {
    long now = clock.instant().getEpochSecond();
    long exp = ((now + ttlSeconds + bucketSeconds - 1) / bucketSeconds) * bucketSeconds;
    String sig = signature(attachmentId, organizationId, exp);
    String url =
        PUBLIC_CONTENT_PREFIX
            + attachmentId
            + "/content?org="
            + URLEncoder.encode(organizationId, StandardCharsets.UTF_8)
            + "&exp="
            + exp
            + "&sig="
            + sig;
    return new SignedUrl(url, exp);
  }

  /** Constant-time check of signature plus expiry window (rejects expired and far-future URLs). */
  public boolean verify(UUID attachmentId, String organizationId, long exp, String sig) {
    if (attachmentId == null
        || organizationId == null
        || organizationId.isBlank()
        || sig == null
        || sig.isBlank()) {
      return false;
    }
    long now = clock.instant().getEpochSecond();
    if (exp < now || exp > now + ttlSeconds + bucketSeconds) {
      return false;
    }
    byte[] expected =
        signature(attachmentId, organizationId, exp).getBytes(StandardCharsets.US_ASCII);
    byte[] presented = sig.trim().getBytes(StandardCharsets.US_ASCII);
    return MessageDigest.isEqual(expected, presented);
  }

  public long remainingSeconds(long exp) {
    return Math.max(0, exp - clock.instant().getEpochSecond());
  }

  private String signature(UUID attachmentId, String organizationId, long exp) {
    String payload = "v1\n" + attachmentId + "\n" + organizationId.trim() + "\n" + exp;
    return Base64.getUrlEncoder()
        .withoutPadding()
        .encodeToString(hmac(key, payload.getBytes(StandardCharsets.UTF_8)));
  }

  private static String firstNonBlank(String... values) {
    for (String v : values) {
      if (v != null && !v.isBlank()) {
        return v;
      }
    }
    return null;
  }

  private static byte[] hmac(byte[] key, byte[] data) {
    try {
      Mac mac = Mac.getInstance(HMAC);
      mac.init(new SecretKeySpec(key, HMAC));
      return mac.doFinal(data);
    } catch (GeneralSecurityException ex) {
      throw new IllegalStateException("HmacSHA256 unavailable", ex);
    }
  }
}
