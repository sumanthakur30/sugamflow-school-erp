package com.sugamflow.school.student.idcard;

import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.web.StudentException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * IC-4 / D9: enforce seeded rule action {@code DISABLE_ID_CARD} (fee pending days) before ID card
 * issue. Does <strong>not</strong> auto-charge the {@code ID_CARD} fee head.
 */
public final class IdCardIssueGuard {

  public static final String ACTION_DISABLE_ID_CARD = "DISABLE_ID_CARD";

  private IdCardIssueGuard() {}

  /**
   * Evaluate fee clearance + rule engine. Throws {@link StudentException} with code {@link
   * #ACTION_DISABLE_ID_CARD} when blocked. No-ops for non-ID-card callers that somehow invoke it.
   */
  public static void requireAllowed(
      TenantScope scope,
      ConfigEngineClient engines,
      StudentRecordEntity student,
      Map<String, Object> body) {
    Map<String, Object> result = evaluate(scope, engines, student, body == null ? Map.of() : body);
    if (Boolean.TRUE.equals(result.get("allowed"))) {
      return;
    }
    String reason =
        stringOr(result.get("blockReason"), "ID card issue blocked by DISABLE_ID_CARD rule");
    throw new StudentException(ACTION_DISABLE_ID_CARD, reason, Map.copyOf(result));
  }

  @SuppressWarnings("unchecked")
  public static Map<String, Object> evaluate(
      TenantScope scope,
      ConfigEngineClient engines,
      StudentRecordEntity student,
      Map<String, Object> body) {
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("action", ACTION_DISABLE_ID_CARD);
    out.put("admissionNo", student.getAdmissionNo());
    out.put("studentId", student.getId() == null ? null : student.getId().toString());

    Map<String, Object> overrides =
        body.get("clearanceOverrides") instanceof Map<?, ?> m
            ? new LinkedHashMap<>((Map<String, Object>) m)
            : Map.of();

    Map<String, Object> fees;
    if (overrides.get("fees") instanceof Map<?, ?> fm) {
      fees = new LinkedHashMap<>((Map<String, Object>) fm);
    } else if (engines.isFeatureEnabled(scope, "FEATURE_FEE")) {
      Map<String, Object> fetched = engines.getFeeClearance(scope, student.getAdmissionNo());
      fees = fetched == null ? emptyFees(student.getAdmissionNo()) : fetched;
    } else {
      fees = emptyFees(student.getAdmissionNo());
    }

    Map<String, Object> studentCtx = new LinkedHashMap<>();
    studentCtx.put("id", student.getId() == null ? null : student.getId().toString());
    studentCtx.put("admissionNo", student.getAdmissionNo());
    studentCtx.put("status", student.getStatus());
    if (student.getAnswers() != null) {
      studentCtx.put("fullName", student.getAnswers().get("fullName"));
    }

    Map<String, Object> ruleContext = new LinkedHashMap<>();
    ruleContext.put("student", studentCtx);
    ruleContext.put("fees", fees);
    // Alias used by some fee rules / form samples.
    ruleContext.put(
        "payment",
        Map.of(
            "pendingDays",
            fees.getOrDefault("pendingDays", 0),
            "admissionNo",
            student.getAdmissionNo() == null ? "" : student.getAdmissionNo()));

    List<String> matched = engines.evaluateRules(scope, ruleContext);
    if (matched == null) {
      matched = List.of();
    }
    boolean blocked =
        matched.stream().anyMatch(a -> ACTION_DISABLE_ID_CARD.equalsIgnoreCase(String.valueOf(a)));

    out.put("fees", fees);
    out.put("matchedActions", matched);
    out.put("allowed", !blocked);
    if (blocked) {
      out.put("blockReason", buildBlockReason(fees, matched));
    }
    return out;
  }

  private static String buildBlockReason(Map<String, Object> fees, List<String> matched) {
    List<String> parts = new ArrayList<>();
    Object pendingDays = fees.get("pendingDays");
    Object pendingAmount = fees.get("pendingAmount");
    if (pendingDays != null) {
      parts.add("fee pending days " + pendingDays);
    }
    if (pendingAmount != null && !"0".equals(String.valueOf(pendingAmount))
        && !"0.00".equals(String.valueOf(pendingAmount))) {
      parts.add("pending amount " + pendingAmount);
    }
    if (parts.isEmpty()) {
      parts.add("matched actions: " + String.join(", ", matched));
    }
    return "Cannot issue ID card: fees overdue ("
        + String.join("; ", parts)
        + "). Clear pending fees or adjust the DISABLE_ID_CARD rule, then retry.";
  }

  private static Map<String, Object> emptyFees(String admissionNo) {
    Map<String, Object> fees = new LinkedHashMap<>();
    fees.put("admissionNo", admissionNo == null ? "" : admissionNo);
    fees.put("pendingAmount", 0);
    fees.put("pendingDays", 0);
    fees.put("openCollections", 0);
    fees.put("hasDues", false);
    return fees;
  }

  private static String stringOr(Object value, String fallback) {
    if (value == null) {
      return fallback;
    }
    String s = String.valueOf(value).trim();
    return s.isEmpty() || "null".equalsIgnoreCase(s) ? fallback : s;
  }
}
