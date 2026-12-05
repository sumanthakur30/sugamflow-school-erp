package com.sugamflow.school.fee.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.fee.config.FeeProperties;
import com.sugamflow.school.fee.integration.ConfigEngineClient;
import com.sugamflow.school.fee.integration.StudentProfileClient;
import com.sugamflow.school.fee.payment.PaymentGatewayRegistry;
import com.sugamflow.school.fee.payment.RazorpayPaymentAdapter;
import com.sugamflow.school.fee.payment.SimulatedPaymentAdapter;
import com.sugamflow.school.fee.persistence.entity.FinanceTransactionEntity;
import com.sugamflow.school.fee.persistence.repo.FinanceDefinitionRepository;
import com.sugamflow.school.fee.persistence.repo.FinanceTransactionRepository;
import com.sugamflow.school.fee.web.FeeException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class FinanceServiceConfirmCaptureTest {

  private static final String KEY_SECRET = "rzp-secret";
  private static final String ORDER = "order_live_1";
  private static final UUID INTENT_ID = UUID.fromString("22222222-2222-2222-2222-222222222222");
  private static final UUID COLLECTION_ID = UUID.fromString("33333333-3333-3333-3333-333333333333");

  @Mock private FinanceDefinitionRepository definitionRepo;
  @Mock private FinanceTransactionRepository transactionRepo;
  @Mock private ConfigEngineClient engines;
  @Mock private FeeProperties properties;
  @Mock private PaymentGatewayRegistry gatewayRegistry;
  @Mock private FeeCollectionService feeCollections;
  @Mock private StudentProfileClient studentProfiles;
  @Mock private StudentFeeAdjustmentService feeAdjustments;
  @Mock private FeeClearanceService clearance;

  private FakeGatewayRazorpay razorpay;
  private FinanceService service;
  private final List<FinanceTransactionEntity> saved = new ArrayList<>();

  @BeforeEach
  void setUp() {
    FeeProperties props = new FeeProperties();
    props.getPayment().getRazorpay().setKeyId("rzp_key");
    props.getPayment().getRazorpay().setKeySecret(KEY_SECRET);
    razorpay = new FakeGatewayRazorpay(props);
    when(gatewayRegistry.byKey("RAZORPAY")).thenReturn(razorpay);
    when(engines.isFeatureEnabled(any(), any())).thenReturn(true);
    when(transactionRepo.findByOrganizationIdAndIdempotencyKey(any(), any()))
        .thenReturn(Optional.empty());
    when(transactionRepo.save(any()))
        .thenAnswer(
            invocation -> {
              FinanceTransactionEntity entity = invocation.getArgument(0);
              saved.add(entity);
              return entity;
            });
    service =
        new FinanceService(
            definitionRepo,
            transactionRepo,
            engines,
            properties,
            gatewayRegistry,
            feeCollections,
            studentProfiles,
            feeAdjustments,
            clearance,
            new ObjectMapper());
    parentOf("SCH-A");
  }

  @AfterEach
  void clear() {
    TenantContext.clear();
  }

  private void parentOf(String org) {
    TenantContext.set(new TenantScope(org, "main", "2026-27", "parent-9876543210", "PARENT"));
  }

  private FinanceTransactionEntity intent(String org, String adapter) {
    FinanceTransactionEntity intent = new FinanceTransactionEntity();
    intent.setId(INTENT_ID);
    intent.setOrganizationId(org);
    intent.setBranchId("main");
    intent.setAcademicSessionId("2026-27");
    intent.setTransactionType("PAYMENT_INTENT");
    intent.setStatus("PENDING");
    intent.setStudentRef("ADM-1");
    intent.setCurrency("INR");
    intent.setGrossAmount(new BigDecimal("2500.00"));
    intent.setNetAmount(new BigDecimal("2500.00"));
    intent.setReferenceNo("PI-TEST");
    intent.setSourceCollectionId(COLLECTION_ID);
    intent.setPayload(new LinkedHashMap<>());
    intent.getPayload().put("gatewayOrderId", ORDER);
    intent.getPayload().put("adapter", adapter);
    intent.getPayload().put("providerKey", "razorpay");
    when(transactionRepo.findByIdAndOrganizationId(INTENT_ID, org)).thenReturn(Optional.of(intent));
    return intent;
  }

  private static Map<String, Object> gatewayPayment(
      String id, String order, long paise, String status) {
    Map<String, Object> payment = new LinkedHashMap<>();
    payment.put("id", id);
    payment.put("order_id", order);
    payment.put("amount", paise);
    payment.put("currency", "INR");
    payment.put("status", status);
    return payment;
  }

  private static Map<String, Object> confirm(String paymentId) {
    return Map.of("razorpayPaymentId", paymentId, "gatewayTxnId", paymentId);
  }

  private void assertRejected(FinanceTransactionEntity intent, String code, Map<String, Object> body) {
    FeeException ex =
        assertThrows(FeeException.class, () -> service.confirmCapture(INTENT_ID, body));
    assertEquals(code, ex.getCode());
    assertEquals("PENDING", intent.getStatus());
    assertFalse(intent.getPayload().containsKey("gatewayTxnId"));
    assertEquals(0, saved.size());
    verify(feeCollections, never()).markPaidFromGateway(any(), any(), any(), any());
  }

  @Test
  void forgedPaymentIdTheGatewayDoesNotKnowIsRejected() {
    FinanceTransactionEntity intent = intent("SCH-A", "RAZORPAY");
    razorpay.failWith(new FeeException("PAYMENT_NOT_VERIFIED", "Gateway has no such payment"));

    assertRejected(intent, "PAYMENT_NOT_VERIFIED", confirm("pay_forged"));
    assertEquals(1, razorpay.fetches.size());
  }

  @Test
  void missingPaymentIdIsRejectedInsteadOfInventingOne() {
    FinanceTransactionEntity intent = intent("SCH-A", "RAZORPAY");

    assertRejected(intent, "VALIDATION", Map.of());
    assertEquals(0, razorpay.fetches.size());
  }

  @Test
  void realPaymentFromAnotherOrderIsRejected() {
    FinanceTransactionEntity intent = intent("SCH-A", "RAZORPAY");
    razorpay.respondWith(gatewayPayment("pay_other", "order_someone_else", 250000, "captured"));

    assertRejected(intent, "PAYMENT_MISMATCH", confirm("pay_other"));
  }

  @Test
  void underpaidPaymentIsRejected() {
    FinanceTransactionEntity intent = intent("SCH-A", "RAZORPAY");
    razorpay.respondWith(gatewayPayment("pay_small", ORDER, 100, "captured"));

    assertRejected(intent, "PAYMENT_MISMATCH", confirm("pay_small"));
  }

  @Test
  void paymentThatIsNotCapturedYetIsRejected() {
    FinanceTransactionEntity intent = intent("SCH-A", "RAZORPAY");
    razorpay.respondWith(gatewayPayment("pay_auth", ORDER, 250000, "authorized"));

    assertRejected(intent, "PAYMENT_NOT_CAPTURED", confirm("pay_auth"));
  }

  @Test
  void clientOrderIdThatDiffersFromTheIntentIsRejectedBeforeCallingTheGateway() {
    FinanceTransactionEntity intent = intent("SCH-A", "RAZORPAY");

    assertRejected(
        intent,
        "PAYMENT_MISMATCH",
        Map.of("razorpayPaymentId", "pay_1", "razorpayOrderId", "order_other"));
    assertEquals(0, razorpay.fetches.size());
  }

  @Test
  void conflictingClientPaymentIdsAreRejected() {
    FinanceTransactionEntity intent = intent("SCH-A", "RAZORPAY");

    assertRejected(
        intent,
        "PAYMENT_MISMATCH",
        Map.of("razorpayPaymentId", "pay_1", "gatewayTxnId", "pay_2"));
  }

  @Test
  void badCheckoutSignatureIsRejectedBeforeCallingTheGateway() {
    FinanceTransactionEntity intent = intent("SCH-A", "RAZORPAY");

    assertRejected(
        intent,
        "PAYMENT_NOT_VERIFIED",
        Map.of(
            "razorpayPaymentId", "pay_1",
            "razorpayOrderId", ORDER,
            "razorpaySignature", "deadbeef"));
    assertEquals(0, razorpay.fetches.size());
  }

  @Test
  void gatewayConfirmedPaymentCapturesTheIntentAndSettlesTheFee() {
    FinanceTransactionEntity intent = intent("SCH-A", "RAZORPAY");
    razorpay.respondWith(gatewayPayment("pay_real", ORDER, 250000, "captured"));

    Map<String, Object> out = service.confirmCapture(INTENT_ID, confirm("pay_real"));

    assertEquals("CAPTURED", out.get("status"));
    assertEquals("pay_real", intent.getPayload().get("gatewayTxnId"));
    assertEquals("client-confirm", intent.getPayload().get("captureSource"));
    assertEquals(
        1, saved.stream().filter(t -> "PAYMENT_CAPTURE".equals(t.getTransactionType())).count());
    verify(feeCollections).markPaidFromGateway(COLLECTION_ID, "pay_real", "PI-TEST", "razorpay");
    assertEquals(List.of("pay_real"), razorpay.fetches);
  }

  @Test
  void parentPortalPayloadWithValidSignatureAlsoCaptures() throws Exception {
    FinanceTransactionEntity intent = intent("SCH-A", "RAZORPAY");
    razorpay.respondWith(gatewayPayment("pay_real", ORDER, 250000, "captured"));
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(KEY_SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
    String signature =
        HexFormat.of().formatHex(mac.doFinal((ORDER + "|pay_real").getBytes(StandardCharsets.UTF_8)));

    Map<String, Object> out =
        service.confirmCapture(
            INTENT_ID,
            Map.of(
                "razorpayPaymentId", "pay_real",
                "razorpayOrderId", ORDER,
                "razorpaySignature", signature,
                "gatewayTxnId", "pay_real"));

    assertEquals("CAPTURED", out.get("status"));
    assertEquals("pay_real", intent.getPayload().get("gatewayTxnId"));
  }

  @Test
  void confirmingAnAlreadyCapturedIntentNeverCallsTheGateway() {
    FinanceTransactionEntity intent = intent("SCH-A", "RAZORPAY");
    intent.setStatus("CAPTURED");

    Map<String, Object> out = service.confirmCapture(INTENT_ID, confirm("pay_whatever"));

    assertEquals("CAPTURED", out.get("status"));
    assertEquals(0, razorpay.fetches.size());
    assertEquals(0, saved.size());
  }

  @Test
  void simulatedIntentsCannotBeConfirmedOutsideTheDemoSchool() {
    FinanceTransactionEntity intent = intent("SCH-A", "SIMULATED");
    when(gatewayRegistry.byKey("SIMULATED")).thenReturn(new SimulatedPaymentAdapter());

    assertRejected(intent, "DEMO_ONLY", confirm("anything"));
  }

  @Test
  void simulatedIntentsStillConfirmInTheDemoSchool() {
    parentOf("demo-school");
    FinanceTransactionEntity intent = intent("demo-school", "SIMULATED");

    Map<String, Object> out = service.confirmCapture(INTENT_ID, Map.of());

    assertEquals("CAPTURED", out.get("status"));
    assertEquals("CAPTURED", intent.getStatus());
  }

  /** Razorpay adapter whose gateway lookup is scripted, so no network is touched. */
  private static final class FakeGatewayRazorpay extends RazorpayPaymentAdapter {
    final List<String> fetches = new ArrayList<>();
    private Map<String, Object> response;
    private FeeException failure;

    FakeGatewayRazorpay(FeeProperties props) {
      super(props, null);
    }

    void respondWith(Map<String, Object> payment) {
      this.response = payment;
    }

    void failWith(FeeException ex) {
      this.failure = ex;
    }

    @Override
    public Map<String, Object> fetchPayment(String paymentId) {
      fetches.add(paymentId);
      if (failure != null) {
        throw failure;
      }
      return response;
    }
  }
}
