package com.sugamflow.school.admission.service;

import com.sugamflow.school.admission.integration.ConfigEngineClient;
import com.sugamflow.school.admission.lead.LeadStatus;
import com.sugamflow.school.admission.persistence.entity.AdmissionLeadEntity;
import com.sugamflow.school.admission.persistence.repo.AdmissionLeadRepository;
import com.sugamflow.school.admission.web.AdmissionException;
import com.sugamflow.school.common.form.FormAnswerValidator;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Public custom forms: resolve published form by slug, sync admission_lead, optional payment
 * checkout payload (Razorpay / Easebuzz / Simulated).
 */
@Service
public class PublicCustomFormService {

  private final ConfigEngineClient engines;
  private final AdmissionLeadRepository leads;
  private final AdmissionApplicationService applications;

  public PublicCustomFormService(
      ConfigEngineClient engines,
      AdmissionLeadRepository leads,
      AdmissionApplicationService applications) {
    this.engines = engines;
    this.leads = leads;
    this.applications = applications;
  }

  public Map<String, Object> schema(String organizationId, String slug, String branchId) {
    TenantScope scope = publicScope(organizationId, branchId);
    TenantContext.set(scope);
    try {
      Map<String, Object> form = requirePublicForm(scope, slug);
      Map<String, Object> publicConfig = publicConfig(form);
      Map<String, Object> out = new LinkedHashMap<>();
      out.put("organizationId", scope.organizationId());
      out.put("branchId", scope.branchId());
      out.put("formKey", String.valueOf(form.getOrDefault("formKey", "")));
      out.put("formVersion", FormAnswerValidator.resolveFormVersion(null, form));
      out.put("layoutMode", form.getOrDefault("layoutMode", "SINGLE"));
      out.put("conditionalVisibility", form.getOrDefault("conditionalVisibility", List.of()));
      out.put("slug", publicConfig.get("slug"));
      out.put("title", form.getOrDefault("title", form.getOrDefault("name", "Registration form")));
      out.put("sections", form.getOrDefault("sections", List.of()));
      out.put("fields", form.getOrDefault("fields", List.of()));
      out.put("publicConfig", publicConfig);
      return out;
    } finally {
      TenantContext.clear();
    }
  }

  @Transactional
  public Map<String, Object> submit(Map<String, Object> body) {
    String organizationId = string(body.get("organizationId")).trim();
    String slug = string(body.get("slug")).trim();
    if (organizationId.isBlank() || slug.isBlank()) {
      throw new AdmissionException("VALIDATION", "organizationId and slug are required");
    }
    TenantScope scope = publicScope(organizationId, string(body.get("branchId")));
    TenantContext.set(scope);
    try {
      Map<String, Object> form = requirePublicForm(scope, slug);
      Map<String, Object> publicConfig = publicConfig(form);
      String formKey = String.valueOf(form.getOrDefault("formKey", "custom_public"));

      Map<String, Object> answers = new LinkedHashMap<>();
      Object rawAnswers = body.get("answers");
      if (rawAnswers instanceof Map<?, ?> map) {
        map.forEach((k, v) -> answers.put(String.valueOf(k), v));
      }
      FormAnswerValidator.Result validation = FormAnswerValidator.validate(form, answers);
      if (!validation.ok()) {
        throw new AdmissionException("VALIDATION", validation.firstMessage());
      }
      Integer formVersion = FormAnswerValidator.resolveFormVersion(body, form);
      String studentName =
          firstNonBlank(
              string(body.get("studentName")),
              string(body.get("fullName")),
              string(answers.get("studentName")),
              string(answers.get("fullName")));
      String phone =
          firstNonBlank(
              string(body.get("phone")),
              string(body.get("mobile")),
              string(answers.get("phone")),
              string(answers.get("mobile")));
      String classApplied =
          firstNonBlank(
              string(body.get("classApplied")),
              string(body.get("classAppliedFor")),
              string(answers.get("classApplied")),
              string(answers.get("classAppliedFor")));
      if (studentName.isBlank() || phone.isBlank()) {
        throw new AdmissionException("VALIDATION", "studentName and phone are required");
      }

      AdmissionLeadEntity lead = null;
      if (!Boolean.FALSE.equals(publicConfig.get("leadSync"))) {
        lead = new AdmissionLeadEntity();
        lead.setId(UUID.randomUUID());
        lead.setOrganizationId(scope.organizationId());
        lead.setStudentName(studentName);
        lead.setPhone(phone);
        lead.setFatherName(blankToNull(string(body.get("fatherName"))));
        lead.setMotherName(blankToNull(string(body.get("motherName"))));
        lead.setAddress(blankToNull(string(body.get("address"))));
        lead.setClassAppliedFor(blankToNull(classApplied));
        lead.setStatus(LeadStatus.INTERESTED.name());
        lead.setRemark("Public form: " + slug);
        lead.setCreatedBy("public-form");
        lead.setCreatedAt(Instant.now());
        lead.setUpdatedAt(Instant.now());
        lead.setFormKey(formKey);
        lead.setSourceSlug(slug);
        lead.setAnswers(answers);
        lead.setExampleSeed(false);
      }

      Map<String, Object> paymentIntent = null;
      if (Boolean.TRUE.equals(publicConfig.get("paymentEnabled"))) {
        BigDecimal amount = decimal(publicConfig.get("paymentAmount"));
        String gateway =
            String.valueOf(publicConfig.getOrDefault("paymentGateway", "SIMULATED"))
                .toUpperCase(Locale.ROOT);
        String paymentRef = "PF-" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
        paymentIntent = buildPaymentIntent(gateway, amount, paymentRef, studentName, phone, answers);
        if (lead != null) {
          lead.setPaymentStatus("PENDING");
          lead.setPaymentRef(paymentRef);
          lead.setPaymentGateway(gateway);
        }
      } else if (lead != null) {
        lead.setPaymentStatus("NOT_REQUIRED");
      }

      Map<String, Object> leadDto = null;
      if (lead != null) {
        leadDto = toLeadDto(leads.save(lead));
      }

      Map<String, Object> out = new LinkedHashMap<>();
      out.put("ok", true);
      out.put("formKey", formKey);
      out.put("formVersion", formVersion);
      out.put("slug", slug);
      out.put("lead", leadDto);
      out.put("paymentIntent", paymentIntent);
      out.put("createApplication", Boolean.TRUE.equals(publicConfig.get("createApplication")));
      out.put("studentName", studentName);
      out.put("phone", phone);
      out.put("classApplied", blankTo(classApplied, "Open"));
      out.put("email", firstNonBlank(string(body.get("email")), string(answers.get("email"))));
      out.put("answers", answers);
      out.put("organizationId", scope.organizationId());
      out.put("branchId", scope.branchId());
      out.put("academicSessionId", scope.academicSessionId());
      return out;
    } finally {
      TenantContext.clear();
    }
  }

  /** Optional application create after lead sync (separate tenant scope lifecycle). */
  @Transactional
  public Map<String, Object> submitWithOptionalApplication(Map<String, Object> body) {
    Map<String, Object> result = submit(body);
    if (!Boolean.TRUE.equals(result.get("createApplication"))) {
      result.remove("createApplication");
      result.remove("studentName");
      result.remove("phone");
      result.remove("classApplied");
      result.remove("email");
      result.remove("answers");
      result.remove("organizationId");
      result.remove("branchId");
      result.remove("academicSessionId");
      result.put("application", null);
      return result;
    }
    Map<String, Object> applyBody = new LinkedHashMap<>();
    applyBody.put("organizationId", result.get("organizationId"));
    applyBody.put("branchId", result.get("branchId"));
    applyBody.put("academicSessionId", result.get("academicSessionId"));
    applyBody.put("fullName", result.get("studentName"));
    applyBody.put("mobile", result.get("phone"));
    applyBody.put("email", result.get("email"));
    applyBody.put("classApplied", result.get("classApplied"));
    applyBody.put("answers", result.get("answers"));
    applyBody.put("formKey", result.get("formKey"));
    applyBody.put("formVersion", result.get("formVersion"));
    applyBody.put("message", "Submitted via public form " + result.get("slug"));
    Map<String, Object> application = applications.submitFromWebsite(applyBody);
    if (result.get("lead") instanceof Map<?, ?> leadMap && leadMap.get("id") != null) {
      try {
        UUID leadId = UUID.fromString(String.valueOf(leadMap.get("id")));
        leads
            .findById(leadId)
            .ifPresent(
                lead -> {
                  lead.setStatus(LeadStatus.ADMISSION_CREATED.name());
                  lead.setRemark("Public form + application " + application.get("id"));
                  try {
                    lead.setApplicationId(UUID.fromString(String.valueOf(application.get("id"))));
                  } catch (Exception ignored) {
                    // best-effort link for AM-6 idempotent convert
                  }
                  lead.setUpdatedAt(Instant.now());
                  leads.save(lead);
                  result.put("lead", toLeadDto(lead));
                });
      } catch (Exception ignored) {
        // lead update is best-effort after application create
      }
    }
    result.put("application", application);
    result.remove("createApplication");
    result.remove("studentName");
    result.remove("phone");
    result.remove("classApplied");
    result.remove("email");
    result.remove("answers");
    result.remove("organizationId");
    result.remove("branchId");
    result.remove("academicSessionId");
    return result;
  }

  @Transactional
  public Map<String, Object> confirmPayment(Map<String, Object> body) {
    String organizationId = string(body.get("organizationId")).trim();
    String paymentRef = string(body.get("paymentRef")).trim();
    if (organizationId.isBlank() || paymentRef.isBlank()) {
      throw new AdmissionException("VALIDATION", "organizationId and paymentRef are required");
    }
    AdmissionLeadEntity lead =
        leads
            .findByOrganizationIdAndPaymentRef(organizationId, paymentRef)
            .orElseThrow(() -> new AdmissionException("NOT_FOUND", "Payment reference not found"));
    lead.setPaymentStatus("PAID");
    lead.setUpdatedAt(Instant.now());
    String gatewayTxn = string(body.get("gatewayTxnId"));
    if (!gatewayTxn.isBlank()) {
      lead.setRemark(
          (lead.getRemark() == null ? "" : lead.getRemark() + " | ") + "paid:" + gatewayTxn);
    }
    return toLeadDto(leads.save(lead));
  }

  private Map<String, Object> requirePublicForm(TenantScope scope, String slug) {
    for (Map<String, Object> form : engines.listForms(scope)) {
      Map<String, Object> cfg = publicConfig(form);
      if (Boolean.TRUE.equals(cfg.get("enabled"))
          && slug.equalsIgnoreCase(String.valueOf(cfg.getOrDefault("slug", "")))) {
        return form;
      }
    }
    // Fallback: treat slug as formKey for early tenants.
    Map<String, Object> byKey = engines.getForm(scope, slug);
    if (byKey != null && !byKey.isEmpty()) {
      Map<String, Object> cfg = publicConfig(byKey);
      if (Boolean.TRUE.equals(cfg.get("enabled"))
          || Boolean.TRUE.equals(byKey.get("publicEnabled"))) {
        return byKey;
      }
    }
    throw new AdmissionException("NOT_FOUND", "Public form not found for slug: " + slug);
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> publicConfig(Map<String, Object> form) {
    Object raw = form.get("publicConfig");
    Map<String, Object> cfg =
        raw instanceof Map<?, ?> m
            ? new LinkedHashMap<>((Map<String, Object>) m)
            : new LinkedHashMap<>();
    if (cfg.isEmpty() && Boolean.TRUE.equals(form.get("publicEnabled"))) {
      cfg.put("enabled", true);
      cfg.put("slug", form.getOrDefault("publicSlug", form.getOrDefault("formKey", "")));
      cfg.put("leadSync", true);
      cfg.put("paymentEnabled", Boolean.TRUE.equals(form.get("paymentEnabled")));
      cfg.put("paymentGateway", form.getOrDefault("paymentGateway", "SIMULATED"));
      cfg.put("paymentAmount", form.getOrDefault("paymentAmount", 0));
      cfg.put("paymentLabel", form.getOrDefault("paymentLabel", "Registration fee"));
    }
    cfg.putIfAbsent("enabled", false);
    cfg.putIfAbsent("leadSync", true);
    cfg.putIfAbsent("createApplication", false);
    cfg.putIfAbsent("paymentEnabled", false);
    cfg.putIfAbsent("paymentGateway", "SIMULATED");
    cfg.putIfAbsent("paymentAmount", 0);
    cfg.putIfAbsent("paymentLabel", "Registration fee");
    return cfg;
  }

  private static Map<String, Object> buildPaymentIntent(
      String gateway,
      BigDecimal amount,
      String paymentRef,
      String studentName,
      String phone,
      Map<String, Object> answers) {
    Map<String, Object> checkout = new LinkedHashMap<>();
    checkout.put("reference", paymentRef);
    checkout.put("amount", amount);
    checkout.put("currency", "INR");
    checkout.put("studentName", studentName);
    checkout.put("phone", phone);
    checkout.put("email", answers.getOrDefault("email", "noreply@sugamflow.local"));
    if ("RAZORPAY".equals(gateway)) {
      checkout.put("mode", "RAZORPAY_CHECKOUT");
      checkout.put("note", "Complete Razorpay checkout using school fee gateway keys");
    } else if ("EASEBUZZ".equals(gateway)) {
      checkout.put("mode", "EASEBUZZ_CHECKOUT");
      checkout.put("note", "Complete Easebuzz checkout using school fee gateway keys");
    } else {
      checkout.put("mode", "SIMULATED");
      checkout.put(
          "simulatedCheckoutUrl",
          "/public/forms/payment/simulate?ref=" + paymentRef);
    }
    Map<String, Object> intent = new LinkedHashMap<>();
    intent.put("required", true);
    intent.put("gateway", gateway);
    intent.put("paymentRef", paymentRef);
    intent.put("amount", amount);
    intent.put("checkout", checkout);
    return intent;
  }

  private static Map<String, Object> toLeadDto(AdmissionLeadEntity lead) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", lead.getId().toString());
    dto.put("studentName", lead.getStudentName());
    dto.put("phone", lead.getPhone());
    dto.put("status", lead.getStatus());
    dto.put("formKey", lead.getFormKey());
    dto.put("sourceSlug", lead.getSourceSlug());
    dto.put("paymentStatus", lead.getPaymentStatus());
    dto.put("paymentRef", lead.getPaymentRef());
    dto.put("paymentGateway", lead.getPaymentGateway());
    dto.put(
        "applicationId",
        lead.getApplicationId() == null ? null : lead.getApplicationId().toString());
    return dto;
  }

  private TenantScope publicScope(String organizationId, String branchId) {
    if (organizationId == null || organizationId.isBlank()) {
      throw new AdmissionException("VALIDATION", "organizationId is required");
    }
    String branch = branchId == null || branchId.isBlank() ? "main" : branchId.trim();
    String session = engines.resolveCurrentAcademicSession(organizationId.trim(), branch);
    return new TenantScope(
        organizationId.trim(),
        branch,
        session,
        "public-form",
        "PUBLIC");
  }

  private static String string(Object raw) {
    return raw == null ? "" : String.valueOf(raw);
  }

  private static String firstNonBlank(String... values) {
    for (String value : values) {
      if (value != null && !value.isBlank()) {
        return value.trim();
      }
    }
    return "";
  }

  private static String blankTo(String raw, String fallback) {
    return raw == null || raw.isBlank() ? fallback : raw.trim();
  }

  private static String blankToNull(String raw) {
    return raw == null || raw.isBlank() ? null : raw.trim();
  }

  private static BigDecimal decimal(Object raw) {
    if (raw instanceof BigDecimal bd) {
      return bd;
    }
    if (raw instanceof Number n) {
      return BigDecimal.valueOf(n.doubleValue());
    }
    try {
      return new BigDecimal(String.valueOf(raw).trim());
    } catch (Exception ex) {
      return BigDecimal.ZERO;
    }
  }
}
