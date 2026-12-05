package com.sugamflow.school.fee.payment;

import java.math.BigDecimal;
import java.util.Map;

/** Pluggable payment gateway adapter (SIMULATED / RAZORPAY). */
public interface PaymentGatewayAdapter {

  String adapterKey();

  GatewayOrderResult createOrder(
      String reference,
      BigDecimal amount,
      String currency,
      String studentRef,
      Map<String, Object> notes);

  /** Verify webhook HMAC; return false if invalid. */
  boolean verifyWebhook(String payloadBody, String signatureHeader);

  /** Extract gateway order id from a verified webhook JSON body, or null. */
  String extractOrderId(Map<String, Object> webhookBody);

  /** Extract payment/txn id from webhook body, or null. */
  String extractPaymentId(Map<String, Object> webhookBody);

  /**
   * Confirm with the gateway itself that {@code check.paymentId()} paid {@code
   * check.gatewayOrderId()} in full. Returns the gateway's payment id, or throws {@link
   * com.sugamflow.school.fee.web.FeeException}. Adapters with no client-confirm flow keep this
   * default and reject.
   */
  default String verifyPayment(PaymentCheck check) {
    throw new com.sugamflow.school.fee.web.FeeException(
        "VALIDATION", adapterKey() + " payments cannot be confirmed from the client");
  }
}
