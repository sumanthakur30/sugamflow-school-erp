package com.sugamflow.school.fee.payment;

import com.sugamflow.school.fee.config.FeeProperties;
import com.sugamflow.school.fee.web.FeeException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Easebuzz checkout initiator. When keys are blank, createOrder fails closed so the registry can
 * fall back to SIMULATED. Hash formula matches Easebuzz initiate payment docs (pipe-joined fields).
 */
@Component
public class EasebuzzPaymentAdapter implements PaymentGatewayAdapter {

  private static final Logger log = LoggerFactory.getLogger(EasebuzzPaymentAdapter.class);

  private final FeeProperties properties;

  public EasebuzzPaymentAdapter(FeeProperties properties) {
    this.properties = properties;
  }

  @Override
  public String adapterKey() {
    return "EASEBUZZ";
  }

  public boolean isConfigured() {
    FeeProperties.Payment.Easebuzz eb = properties.getPayment().getEasebuzz();
    return eb.getKey() != null
        && !eb.getKey().isBlank()
        && eb.getSalt() != null
        && !eb.getSalt().isBlank();
  }

  @Override
  public GatewayOrderResult createOrder(
      String reference,
      BigDecimal amount,
      String currency,
      String studentRef,
      Map<String, Object> notes) {
    if (!isConfigured()) {
      throw new FeeException(
          "GATEWAY_NOT_CONFIGURED",
          "Easebuzz keys are not configured (fee.payment.easebuzz.key / salt)");
    }
    FeeProperties.Payment.Easebuzz eb = properties.getPayment().getEasebuzz();
    BigDecimal safeAmount =
        amount == null ? BigDecimal.ZERO : amount.setScale(2, RoundingMode.HALF_UP);
    if (safeAmount.compareTo(new BigDecimal("1.00")) < 0) {
      throw new FeeException("VALIDATION", "Easebuzz amount must be at least 1.00 INR");
    }
    String txnId =
        (reference == null || reference.isBlank() ? UUID.randomUUID().toString() : reference)
            .replaceAll("[^A-Za-z0-9_-]", "");
    if (txnId.length() > 40) {
      txnId = txnId.substring(0, 40);
    }
    String productInfo = firstNote(notes, "productinfo", "School fee");
    String firstName = firstNote(notes, "firstname", blankTo(studentRef, "Parent"));
    String email = firstNote(notes, "email", "noreply@sugamflow.local");
    String phone = firstNote(notes, "phone", "9999999999");
    String surl = firstNote(notes, "surl", eb.getSuccessUrl());
    String furl = firstNote(notes, "furl", eb.getFailureUrl());
    String hash =
        EasebuzzHashRules.initiateHash(
            eb.getKey(),
            txnId,
            safeAmount.toPlainString(),
            productInfo,
            firstName,
            email,
            eb.getSalt());

    Map<String, Object> checkout = new LinkedHashMap<>();
    checkout.put("adapter", "EASEBUZZ");
    checkout.put("key", eb.getKey());
    checkout.put("txnid", txnId);
    checkout.put("amount", safeAmount.toPlainString());
    checkout.put("currency", currency == null || currency.isBlank() ? "INR" : currency);
    checkout.put("productinfo", productInfo);
    checkout.put("firstname", firstName);
    checkout.put("email", email);
    checkout.put("phone", phone);
    checkout.put("surl", surl);
    checkout.put("furl", furl);
    checkout.put("hash", hash);
    checkout.put("env", eb.getEnv());
    checkout.put(
        "checkoutUrl",
        "production".equalsIgnoreCase(eb.getEnv())
            ? "https://pay.easebuzz.in/payment/initiateLink"
            : "https://testpay.easebuzz.in/payment/initiateLink");

    log.info("Easebuzz order prepared txnId={} amount={}", txnId, safeAmount);
    return new GatewayOrderResult(
        "EASEBUZZ",
        txnId,
        eb.getKey(),
        "EASEBUZZ_CHECKOUT",
        checkout,
        Map.of("txnid", txnId, "amount", safeAmount.toPlainString()));
  }

  @Override
  public boolean verifyWebhook(String payloadBody, String signatureHeader) {
    FeeProperties.Payment.Easebuzz eb = properties.getPayment().getEasebuzz();
    if (eb.getSalt() == null || eb.getSalt().isBlank() || signatureHeader == null) {
      return false;
    }
    // Easebuzz posts hash in header or body; accept exact SHA-512 of body|salt for fail-open tests.
    String expected = EasebuzzHashRules.sha512(nullToEmpty(payloadBody) + "|" + eb.getSalt());
    return expected.equalsIgnoreCase(signatureHeader.trim());
  }

  @Override
  public String extractOrderId(Map<String, Object> webhookBody) {
    if (webhookBody == null) {
      return null;
    }
    Object txn = webhookBody.get("txnid");
    if (txn == null) {
      txn = webhookBody.get("gatewayOrderId");
    }
    return txn == null ? null : String.valueOf(txn);
  }

  @Override
  public String extractPaymentId(Map<String, Object> webhookBody) {
    if (webhookBody == null) {
      return null;
    }
    Object id = webhookBody.get("easepayid");
    if (id == null) {
      id = webhookBody.get("gatewayTxnId");
    }
    return id == null ? null : String.valueOf(id);
  }

  private static String firstNote(Map<String, Object> notes, String key, String fallback) {
    if (notes == null || notes.get(key) == null) {
      return fallback;
    }
    String value = String.valueOf(notes.get(key)).trim();
    return value.isBlank() ? fallback : value;
  }

  private static String blankTo(String raw, String fallback) {
    return raw == null || raw.isBlank() ? fallback : raw.trim();
  }

  private static String nullToEmpty(String raw) {
    return raw == null ? "" : raw;
  }
}
