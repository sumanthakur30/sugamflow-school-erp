package com.sugamflow.school.fee.payment;

import java.math.BigDecimal;

/**
 * What the server expects the gateway to report for a client-confirmed payment. {@code signature}
 * and {@code clientOrderId} are optional client echoes of the checkout result; the gateway is
 * always asked for the authoritative record.
 */
public record PaymentCheck(
    String gatewayOrderId,
    String paymentId,
    String clientOrderId,
    String signature,
    BigDecimal amount,
    String currency) {}
