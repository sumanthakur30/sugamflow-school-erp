package com.sugamflow.school.fee.payment;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Locale;

/** Easebuzz hash helpers (SHA-512, pipe-joined initiate string). */
public final class EasebuzzHashRules {

  private EasebuzzHashRules() {}

  public static String initiateHash(
      String key,
      String txnId,
      String amount,
      String productInfo,
      String firstName,
      String email,
      String salt) {
    // key|txnid|amount|productinfo|firstname|email|||||||||||salt
    String payload =
        String.join(
            "|",
            nullToEmpty(key),
            nullToEmpty(txnId),
            nullToEmpty(amount),
            nullToEmpty(productInfo),
            nullToEmpty(firstName),
            nullToEmpty(email),
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            nullToEmpty(salt));
    return sha512(payload);
  }

  public static String sha512(String payload) {
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-512");
      byte[] hash = digest.digest(payload.getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(hash).toLowerCase(Locale.ROOT);
    } catch (Exception ex) {
      throw new IllegalStateException("Easebuzz hash failed: " + ex.getMessage(), ex);
    }
  }

  private static String nullToEmpty(String raw) {
    return raw == null ? "" : raw.trim();
  }
}
