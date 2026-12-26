package com.sugamflow.school.reportbuilder.service;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.reportbuilder.integration.ConfigEngineClient;
import com.sugamflow.school.reportbuilder.persistence.entity.ReportTemplateEntity;
import com.sugamflow.school.reportbuilder.persistence.repo.ReportTemplateRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReportTemplateService {

  public static final String FEATURE_REPORT_BUILDER = "FEATURE_REPORT_BUILDER";

  private final ReportTemplateRepository repo;
  private final ReportPdfRenderService pdfRenderService;
  private final ReportTabularExportService tabularExportService;
  private final ConfigEngineClient engines;
  private final PrintingContextEnricher printingContext;
  private final CertificateTypeThumbnailSync thumbnailSync;

  public ReportTemplateService(
      ReportTemplateRepository repo,
      ReportPdfRenderService pdfRenderService,
      ReportTabularExportService tabularExportService,
      ConfigEngineClient engines,
      PrintingContextEnricher printingContext,
      CertificateTypeThumbnailSync thumbnailSync) {
    this.repo = repo;
    this.pdfRenderService = pdfRenderService;
    this.tabularExportService = tabularExportService;
    this.engines = engines;
    this.printingContext = printingContext;
    this.thumbnailSync = thumbnailSync;
  }

  @Transactional
  public Map<String, Object> bootstrap() {
    TenantScope scope = TenantContext.require();
    boolean enabled = engines.isFeatureEnabled(scope, FEATURE_REPORT_BUILDER);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("featureEnabled", enabled);
    out.put("requiredFeatureFlag", FEATURE_REPORT_BUILDER);
    out.put("elementTypes", ReportElementCatalog.ELEMENT_TYPES);
    out.put("samplePreviewData", ReportElementCatalog.samplePreviewData());
    out.put("fieldTokens", ReportElementCatalog.fieldTokens());
    out.put(
        "defaultLayout",
        Map.of("width", 794, "height", 1123, "units", "px", "paper", "A4"));
    out.put("exportFormats", List.of("PDF", "EXCEL", "CSV", "PRINT"));
    if (enabled) {
      out.put("templates", list(scope.organizationId()));
    } else {
      out.put("templates", List.of());
    }
    return out;
  }

  @Transactional
  public List<Map<String, Object>> list(String org) {
    ensureDefaults();
    Map<String, Map<String, Object>> byKey = new LinkedHashMap<>();
    for (ReportTemplateEntity e : repo.findVisible(org)) {
      if (e.getOrganizationId() == null) {
        byKey.put(e.getTemplateKey(), normalizeTemplate(e.getPayload()));
      }
    }
    for (ReportTemplateEntity e : repo.findVisible(org)) {
      if (org.equals(e.getOrganizationId())) {
        byKey.put(e.getTemplateKey(), normalizeTemplate(e.getPayload()));
      }
    }
    return new ArrayList<>(byKey.values());
  }

  @Transactional
  public Map<String, Object> get(String org, String key) {
    ensureDefaults();
    var orgEntity = repo.findByOrganizationIdAndTemplateKey(org, key);
    var globalEntity = repo.findByOrganizationIdIsNullAndTemplateKey(key);
    if (orgEntity.isPresent()) {
      Map<String, Object> orgTemplate = normalizeTemplate(orgEntity.get().getPayload());
      if (hasRenderableElements(orgTemplate)) {
        return orgTemplate;
      }
    }
    return globalEntity.map(e -> normalizeTemplate(e.getPayload())).orElse(null);
  }

  @Transactional
  public Map<String, Object> save(String org, String key, Map<String, Object> body) {
    requireFeature();
    Map<String, Object> normalized = normalizeTemplate(body != null ? body : Map.of());
    normalized.put("templateKey", key);
    normalized.put("organizationId", org);
    ReportTemplateEntity e =
        repo.findByOrganizationIdAndTemplateKey(org, key).orElseGet(ReportTemplateEntity::new);
    e.setOrganizationId(org);
    e.setTemplateKey(key);
    e.setPayload(normalized);
    e.setUpdatedAt(Instant.now());
    Map<String, Object> saved = normalizeTemplate(repo.save(e).getPayload());
    // IC-2: refresh Identity/certificate design thumbs for this template overlay.
    thumbnailSync.syncFromTemplate(org, key, saved);
    return saved;
  }

  @Transactional
  public Map<String, Object> render(String org, String key, Map<String, Object> body) {
    requireFeature();
    return renderDocument(org, key, body);
  }

  /** Parent ID card and transfer certificate. Caller already checked the child. */
  @Transactional
  public Map<String, Object> renderIssued(String org, String key, Map<String, Object> body) {
    return renderDocument(org, key, body);
  }

  private Map<String, Object> renderDocument(String org, String key, Map<String, Object> body) {
    Map<String, Object> template = get(org, key);
    if (template == null) {
      throw new IllegalArgumentException("Template not found: " + key);
    }
    @SuppressWarnings("unchecked")
    Map<String, Object> data =
        body != null && body.get("data") instanceof Map<?, ?> m
            ? (Map<String, Object>) m
            : (body != null ? body : Map.of());
    if (data.isEmpty()) {
      data = ReportElementCatalog.samplePreviewData();
    }
    String format = String.valueOf(body != null ? body.getOrDefault("format", "PDF") : "PDF");
    String fmt = format.trim().toUpperCase();
    boolean registerKey =
        key != null
            && (key.endsWith("_register")
                || "student_directory".equals(key)
                || "student_profile".equals(key)
                || "class_gender_count".equals(key));
    if (tabularExportService.isTabular(data)
        && (registerKey || !"PDF".equals(fmt) || "PRINT".equals(fmt))) {
      // Prefer explicit title from template name when missing.
      if (!data.containsKey("title") || String.valueOf(data.get("title")).isBlank()) {
        data = new LinkedHashMap<>(data);
        data.put("title", String.valueOf(template.getOrDefault("name", key)));
      }
      return tabularExportService.export(fmt, data);
    }
    if (!"PDF".equals(fmt) && !"PRINT".equals(fmt)) {
      if (tabularExportService.isTabular(data)) {
        return tabularExportService.export(fmt, data);
      }
      throw new IllegalArgumentException(
          "Unsupported format: " + format + " (provide data.columns + data.rows for EXCEL/CSV)");
    }
    List<Map<String, Object>> records = recordPages(body);
    Map<String, Object> rendered;
    if (records != null) {
      rendered = pdfRenderService.renderMany(template, printingContext.enrichAll(key, records));
    } else {
      rendered = pdfRenderService.render(template, printingContext.enrich(key, data));
    }
    // IC-2: keep desk thumbs current when staff preview/render a design.
    thumbnailSync.syncFromTemplate(org, key, template);
    return rendered;
  }

  @Transactional
  public Map<String, Object> previewLayout(Map<String, Object> body) {
    requireFeature();
    Map<String, Object> template = normalizeTemplate(body != null ? body : Map.of());
    template.remove("records");
    template.remove("data");
    template.remove("format");
    String key = String.valueOf(template.getOrDefault("templateKey", "report"));
    List<Map<String, Object>> records = recordPages(body);
    if (records != null) {
      return pdfRenderService.renderMany(template, printingContext.enrichAll(key, records));
    }
    @SuppressWarnings("unchecked")
    Map<String, Object> data =
        body != null && body.get("data") instanceof Map<?, ?> m
            ? (Map<String, Object>) m
            : ReportElementCatalog.samplePreviewData();
    return pdfRenderService.render(template, printingContext.enrich(key, data));
  }

  /** Runtime pages. Empty when the caller did not send a records list. Capped so one request cannot load the whole school. */
  @SuppressWarnings("unchecked")
  private List<Map<String, Object>> recordPages(Map<String, Object> body) {
    if (body == null || !(body.get("records") instanceof List<?> list) || list.isEmpty()) {
      return null;
    }
    List<Map<String, Object>> pages = new ArrayList<>();
    for (Object item : list) {
      if (item instanceof Map<?, ?> map) {
        pages.add(new LinkedHashMap<>((Map<String, Object>) map));
      }
      if (pages.size() >= 80) {
        break;
      }
    }
    return pages.isEmpty() ? null : pages;
  }

  private void requireFeature() {
    TenantScope scope = TenantContext.require();
    if (!engines.isFeatureEnabled(scope, FEATURE_REPORT_BUILDER)) {
      throw new IllegalStateException(
          "FEATURE_REPORT_BUILDER is off for this subscription plan.");
    }
  }

  private Map<String, Object> normalizeTemplate(Map<String, Object> raw) {
    Map<String, Object> t = new LinkedHashMap<>(raw != null ? raw : Map.of());
    if (!t.containsKey("layout") || !(t.get("layout") instanceof Map<?, ?>)) {
      t.put("layout", Map.of("width", 794, "height", 1123, "units", "px", "paper", "A4"));
    }
    t.put("elements", ReportElementCatalog.normalizeElements(t.get("elements")));
    if (!t.containsKey("charts")) {
      t.put("charts", List.of());
    }
    if (!t.containsKey("filters")) {
      t.put("filters", List.of());
    }
    if (!t.containsKey("calculatedFields")) {
      t.put("calculatedFields", List.of());
    }
    if (!t.containsKey("schedule")) {
      t.put("schedule", Map.of("enabled", false, "channels", List.of("EMAIL")));
    }
    return t;
  }

  @Transactional
  public void ensureDefaults() {
    if (repo.count() == 0) {
      for (String key :
          List.of(
              "certificate",
              "id_card",
              "staff_id_card",
              "admit_card",
              "fee_receipt",
              "salary_slip",
              "report_card",
              "transfer_certificate",
              "bonafide",
              "character_certificate",
              "admission_form",
              "student_directory",
              "class_gender_count",
              "library_card",
              "transport_pass",
              "hostel_id",
              "offer_letter",
              "semester_grade_sheet",
              "consolidated_transcript",
              "provisional_degree",
              "migration_certificate")) {
        ReportTemplateEntity e = new ReportTemplateEntity();
        e.setOrganizationId(null);
        e.setTemplateKey(key);
        e.setPayload(template(key));
        e.setUpdatedAt(Instant.now());
        repo.save(e);
      }
      return;
    }
    ensureTemplate("offer_letter");
    ensureTemplate("attendance_register");
    ensureTemplate("admission_register");
    ensureTemplate("student_directory");
    ensureTemplate("class_gender_count");
    ensureTemplate("student_profile");
    ensureFeeReceiptEnriched();
    ensureTransferCertificateEnriched();
    ensureAdmissionFormEnriched();
    ensureStudentDocumentTemplates();
    ensureTemplate("staff_id_card");
    ensureCollegeDocumentTemplates();
  }

  private void ensureTemplate(String key) {
    if (repo.findByOrganizationIdIsNullAndTemplateKey(key).isPresent()) {
      return;
    }
    ReportTemplateEntity e = new ReportTemplateEntity();
    e.setOrganizationId(null);
    e.setTemplateKey(key);
    e.setPayload(template(key));
    e.setUpdatedAt(Instant.now());
    repo.save(e);
  }

  private void ensureFeeReceiptEnriched() {
    if (repo.findByOrganizationIdIsNullAndTemplateKey("fee_receipt").isEmpty()) {
      ensureTemplate("fee_receipt");
    }
    Map<String, Object> canonical = feeReceiptTemplate();
    for (ReportTemplateEntity e : repo.findByTemplateKey("fee_receipt")) {
      if (!needsFeeReceiptEnrichment(e.getPayload())) {
        continue;
      }
      Map<String, Object> repaired = new LinkedHashMap<>(canonical);
      if (e.getOrganizationId() != null) {
        repaired.put("organizationId", e.getOrganizationId());
      }
      e.setPayload(repaired);
      e.setUpdatedAt(Instant.now());
      repo.save(e);
    }
  }

  private boolean needsFeeReceiptEnrichment(Map<String, Object> payload) {
    if (payload == null) {
      return true;
    }
    Map<String, Object> normalized = normalizeTemplate(payload);
    if (!hasRenderableElements(normalized)) {
      return true;
    }
    String serialized = String.valueOf(payload);
    // DOC-2: upgrade stock fee receipts that still lack the shared A4 chrome band.
    if (!DocumentChromeTokens.hasChromeLayout(serialized)) {
      return true;
    }
    return !serialized.contains("{{payment.") && !serialized.contains("payment.studentName");
  }

  private static boolean hasRenderableElements(Map<String, Object> template) {
    Object raw = template.get("elements");
    return raw instanceof List<?> list && !list.isEmpty();
  }

  /** Package-visible for DOC-2 seed/chrome tests. */
  Map<String, Object> templateForTests(String key) {
    return template(key);
  }

  private Map<String, Object> template(String key) {
    if ("offer_letter".equals(key)) {
      return offerLetterTemplate();
    }
    if ("admission_form".equals(key)) {
      return admissionFormTemplate();
    }
    if ("fee_receipt".equals(key)) {
      return feeReceiptTemplate();
    }
    if ("transfer_certificate".equals(key)) {
      return transferCertificateTemplate();
    }
    if ("transfer_certificate_formal".equals(key)) {
      return transferCertificateTemplate(key, CertificateThemeCatalog.FORMAL);
    }
    if (CertificateThemeCatalog.isFormalKey(key)) {
      String base = CertificateThemeCatalog.stripFormalSuffix(key);
      if ("bonafide".equals(base)) {
        return certificateFormalTemplate(
            key,
            "BONAFIDE CERTIFICATE",
            "This is to certify that {{student.name}} (Admission No: {{student.admissionNo}}) is a bona fide student of {{student.classSection}}.");
      }
      if ("character_certificate".equals(base)) {
        return certificateFormalTemplate(
            key,
            "CHARACTER CERTIFICATE",
            "This is to certify that {{student.name}} (Admission No: {{student.admissionNo}}) of {{student.classSection}} bears a good moral character.");
      }
      if ("certificate".equals(base)) {
        return certificateFormalTemplate(
            key,
            "CERTIFICATE",
            "This is to certify that {{student.name}} (Admission No: {{student.admissionNo}}) of {{student.classSection}}.");
      }
      if ("migration_certificate".equals(base)) {
        return certificateFormalTemplate(
            key,
            "MIGRATION CERTIFICATE",
            "This is to certify that {{student.name}} (PRN: {{student.prn}}) is permitted to migrate from {{student.program}}. No dues are pending as on the date of issue.");
      }
      // Generic formal wrapper for custom type keys.
      return certificateFormalTemplate(
          key,
          base.replace('_', ' ').toUpperCase(),
          "This is to certify that {{student.name}} (Admission No: {{student.admissionNo}}) of {{student.classSection}}.");
    }
    if ("semester_grade_sheet".equals(key)) {
      return collegeCertificateTemplate(
          "semester_grade_sheet",
          "SEMESTER GRADE SHEET",
          "This grade sheet certifies that {{student.name}} (PRN: {{student.prn}}) earned SGPA {{result.sgpa}} in {{result.termName}}.");
    }
    if ("consolidated_transcript".equals(key)) {
      return collegeCertificateTemplate(
          "consolidated_transcript",
          "CONSOLIDATED TRANSCRIPT",
          "This transcript certifies that {{student.name}} (PRN: {{student.prn}}) has cumulative CGPA {{result.cgpa}} across {{result.cumulativeCredits}} credits.");
    }
    if ("provisional_degree".equals(key)) {
      return collegeCertificateTemplate(
          "provisional_degree",
          "PROVISIONAL DEGREE CERTIFICATE",
          "This is to certify that {{student.name}} (PRN: {{student.prn}}) has completed the requirements of {{student.program}} and is awarded a provisional degree.");
    }
    if ("migration_certificate".equals(key)) {
      return collegeCertificateTemplate(
          "migration_certificate",
          "MIGRATION CERTIFICATE",
          "This is to certify that {{student.name}} (PRN: {{student.prn}}) is permitted to migrate from {{student.program}}. No dues are pending as on the date of issue.");
    }
    if ("id_card".equals(key)) {
      return idCardTemplate();
    }
    if ("staff_id_card".equals(key) || "teacher_id_card".equals(key)) {
      return staffIdCardTemplate();
    }
    if ("admit_card".equals(key)) {
      return admitCardTemplate();
    }
    if ("attendance_register".equals(key)
        || "admission_register".equals(key)
        || "student_directory".equals(key)
        || "class_gender_count".equals(key)
        || "student_profile".equals(key)) {
      return tabularTemplate(key);
    }
    if ("bonafide".equals(key)) {
      return certificateTemplate(
          "bonafide",
          "BONAFIDE CERTIFICATE",
          "This is to certify that {{student.name}} (Admission No: {{student.admissionNo}}) is a bona fide student of {{student.classSection}}.");
    }
    if ("character_certificate".equals(key)) {
      return certificateTemplate(
          "character_certificate",
          "CHARACTER CERTIFICATE",
          "This is to certify that {{student.name}} (Admission No: {{student.admissionNo}}) of {{student.classSection}} bears a good moral character.");
    }
    Map<String, Object> t = new LinkedHashMap<>();
    t.put("templateKey", key);
    t.put("name", key.replace('_', ' '));
    t.put("layout", Map.of("width", 794, "height", 1123, "units", "px", "paper", "A4"));
    t.put(
        "elements",
        List.of(
            Map.of(
                "type",
                "heading",
                "text",
                key.replace('_', ' ').toUpperCase(),
                "x",
                40,
                "y",
                48,
                "fontSize",
                18,
                "width",
                500,
                "height",
                28),
            Map.of(
                "type",
                "field",
                "bind",
                "student.name",
                "text",
                "{{student.name}}",
                "x",
                40,
                "y",
                100,
                "fontSize",
                12,
                "width",
                280,
                "height",
                24),
            Map.of("type", "line", "x", 40, "y", 140, "width", 500, "height", 2)));
    t.put("charts", List.of());
    t.put("filters", List.of());
    t.put("calculatedFields", List.of());
    t.put("schedule", Map.of("enabled", false, "channels", List.of("EMAIL", "WHATSAPP")));
    return normalizeTemplate(t);
  }

  private Map<String, Object> offerLetterTemplate() {
    Map<String, Object> t = new LinkedHashMap<>();
    t.put("templateKey", "offer_letter");
    t.put("name", "Offer Letter");
    t.put("layout", Map.of("width", 794, "height", 1123, "units", "px", "paper", "A4"));
    t.put(
        "elements",
        List.of(
            element("heading", "OFFER OF ADMISSION", 40, 60, 18, 500, 28),
            element("text", "Dear {{application.fullName}},", 40, 120, 12, 500, 24),
            element(
                "text",
                "We are pleased to offer you admission to class {{application.classApplied}} for session {{context.academicSessionId}}.",
                40,
                160,
                11,
                520,
                48),
            element(
                "text",
                "Organization: {{context.organizationId}} · Branch: {{context.branchId}}",
                40,
                230,
                10,
                520,
                24),
            element(
                "text",
                "Contact on file: {{application.email}} / {{application.mobile}}",
                40,
                270,
                10,
                520,
                24),
            element(
                "text",
                "Please retain this letter for your records. Download: {{context.offerLetterUrl}}",
                40,
                310,
                10,
                520,
                40),
            element("line", "", 40, 370, 11, 520, 2),
            element("text", "Issued at {{context.issuedAt}}", 40, 390, 10, 400, 24)));
    t.put("charts", List.of());
    t.put("filters", List.of());
    t.put("calculatedFields", List.of());
    t.put("schedule", Map.of("enabled", false, "channels", List.of("EMAIL")));
    return normalizeTemplate(t);
  }

  /** AM-8 — printable admission application; chrome roles honor printing.admissionFormShow*. */
  private Map<String, Object> admissionFormTemplate() {
    Map<String, Object> t = new LinkedHashMap<>();
    t.put("templateKey", "admission_form");
    t.put("name", "Admission Form");
    t.put("layout", Map.of("width", 794, "height", 1123, "units", "px", "paper", "A4"));
    List<Map<String, Object>> elements = new ArrayList<>();
    elements.add(
        styled(
            element("image", "", 40, 36, 11, 56, 56),
            "role",
            "logo",
            "bind",
            "context.logoUrl"));
    elements.add(
        styled(
            element("text", "{{context.schoolName}}", 110, 40, 14, 420, 24),
            "role",
            "name",
            "bold",
            true));
    elements.add(
        styled(
            element("text", "{{context.schoolAddress}}", 110, 66, 9, 420, 20),
            "role",
            "address"));
    elements.add(element("heading", "ADMISSION FORM", 40, 110, 18, 500, 28));
    elements.add(
        element(
            "text",
            "Application ID: {{context.applicationId}} · Status: {{context.status}} · Session: {{context.academicSessionId}}",
            40,
            148,
            10,
            700,
            20));
    elements.add(element("line", "", 40, 176, 11, 700, 2));
    elements.add(element("text", "Applicant name: {{application.fullName}}", 40, 200, 11, 340, 22));
    elements.add(element("text", "Father name: {{application.fatherName}}", 400, 200, 11, 340, 22));
    elements.add(element("text", "Mobile: {{application.mobile}}", 40, 230, 11, 340, 22));
    elements.add(element("text", "Email: {{application.email}}", 400, 230, 11, 340, 22));
    elements.add(element("text", "Date of birth: {{application.dateOfBirth}}", 40, 260, 11, 340, 22));
    elements.add(element("text", "Applied for: {{application.classApplied}}", 400, 260, 11, 340, 22));
    elements.add(element("text", "Section letter: {{application.sectionLetter}}", 40, 290, 11, 340, 22));
    elements.add(element("text", "Roll no: {{application.rollNo}}", 400, 290, 11, 340, 22));
    elements.add(element("text", "Admission no: {{application.admissionNo}}", 40, 320, 11, 340, 22));
    elements.add(element("text", "Aadhaar: {{application.aadhaar}}", 400, 320, 11, 340, 22));
    elements.add(element("text", "PEN: {{application.penNumber}}", 40, 350, 11, 340, 22));
    elements.add(element("text", "APAAR: {{application.apaarId}}", 400, 350, 11, 340, 22));
    elements.add(element("line", "", 40, 390, 11, 700, 2));
    elements.add(
        element(
            "text",
            "Printed at {{context.printedAt}}",
            40,
            410,
            9,
            400,
            20));
    // Dynamic rows from form showOnPrint metadata (admission-service stamps printFields).
    elements.add(
        styled(
            element("table", "", 40, 450, 10, 700, 400),
            "rowsBind",
            "printFields",
            "columns",
            List.of(
                Map.of("key", "label", "label", "Field", "width", 220),
                Map.of("key", "value", "label", "Value", "width", 480))));
    t.put("elements", elements);
    t.put("charts", List.of());
    t.put("filters", List.of());
    t.put("calculatedFields", List.of());
    t.put("schedule", Map.of("enabled", false, "channels", List.of("EMAIL")));
    return normalizeTemplate(t);
  }

  private void ensureAdmissionFormEnriched() {
    if (repo.findByOrganizationIdIsNullAndTemplateKey("admission_form").isEmpty()) {
      ensureTemplate("admission_form");
    }
    Map<String, Object> canonical = admissionFormTemplate();
    for (ReportTemplateEntity e : repo.findByTemplateKey("admission_form")) {
      if (!needsAdmissionFormEnrichment(e.getPayload())) {
        continue;
      }
      Map<String, Object> repaired = new LinkedHashMap<>(canonical);
      if (e.getOrganizationId() != null) {
        repaired.put("organizationId", e.getOrganizationId());
      }
      e.setPayload(repaired);
      e.setUpdatedAt(Instant.now());
      repo.save(e);
    }
  }

  private boolean needsAdmissionFormEnrichment(Map<String, Object> payload) {
    if (payload == null) {
      return true;
    }
    String serialized = String.valueOf(payload);
    return !serialized.contains("application.fullName") || !serialized.contains("ADMISSION FORM");
  }

  private void ensureTransferCertificateEnriched() {
    repo.findByOrganizationIdIsNullAndTemplateKey("transfer_certificate")
        .ifPresentOrElse(
            e -> {
              String payload = String.valueOf(e.getPayload());
              if (payload.contains("tc.leavingDate") || payload.contains("{{tc.")) {
                return;
              }
              e.setPayload(transferCertificateTemplate());
              e.setUpdatedAt(Instant.now());
              repo.save(e);
            },
            () -> ensureTemplate("transfer_certificate"));
  }

  private Map<String, Object> transferCertificateTemplate() {
    return transferCertificateTemplate("transfer_certificate", CertificateThemeCatalog.CLASSIC);
  }

  private Map<String, Object> transferCertificateTemplate(String key, String theme) {
    if (CertificateThemeCatalog.FORMAL.equals(theme)) {
      return certificateFormalTemplate(
          key,
          "TRANSFER CERTIFICATE",
          "This is to certify that {{student.name}} (Admission No: {{student.admissionNo}}) was a student of {{student.classSection}}. Leaving date: {{tc.leavingDate}}. Reason: {{tc.reason}}. Remarks: {{tc.remarks}}. Certificate No: {{document.referenceNo}}.");
    }
    Map<String, Object> t = new LinkedHashMap<>();
    t.put("templateKey", key);
    t.put("name", "Transfer Certificate");
    t.put("layoutVersion", CertificateThemeCatalog.CLASSIC_LAYOUT);
    t.put("chromeLayout", DocumentChromeTokens.LAYOUT_VERSION);
    t.put("theme", CertificateThemeCatalog.CLASSIC);
    t.put("layout", Map.of("width", 794, "height", 1123, "units", "px", "paper", "A4"));
    List<Map<String, Object>> elements = new ArrayList<>();
    elements.add(
        styled(
            element("box", "", 28, 28, 0, 738, 1067),
            "borderWidth",
            1.2,
            "borderColor",
            "#1F2937",
            "fillColor",
            "#FFFFFF"));
    DocumentChromeTokens.appendHeaderBand(elements);
    int y = DocumentChromeTokens.CONTENT_START_Y;
    elements.add(
        styled(
            element("heading", "TRANSFER CERTIFICATE", DocumentChromeTokens.MARGIN_X, y, 18, 600, 28),
            "bold",
            true));
    y += 40;
    elements.add(
        element(
            "text",
            "This is to certify that {{student.name}} (Admission No: {{student.admissionNo}})",
            DocumentChromeTokens.MARGIN_X,
            y,
            12,
            700,
            24));
    y += 36;
    elements.add(
        element(
            "text",
            "was a student of {{student.classSection}} in session {{context.academicSessionId}}.",
            DocumentChromeTokens.MARGIN_X,
            y,
            11,
            700,
            36));
    y += 48;
    elements.add(
        element(
            "text",
            "Leaving date: {{tc.leavingDate}} · Reason: {{tc.reason}}",
            DocumentChromeTokens.MARGIN_X,
            y,
            11,
            700,
            24));
    y += 36;
    elements.add(element("text", "Remarks: {{tc.remarks}}", DocumentChromeTokens.MARGIN_X, y, 10, 700, 48));
    y += 60;
    elements.add(
        element(
            "text",
            "Certificate No: {{document.referenceNo}}",
            DocumentChromeTokens.MARGIN_X,
            y,
            11,
            700,
            24));
    y += 48;
    DocumentChromeTokens.appendVerifyQr(elements, DocumentChromeTokens.MARGIN_X, y);
    y += DocumentChromeTokens.QR_SIZE + 36;
    elements.add(styled(element("line", "", DocumentChromeTokens.MARGIN_X, y, 11, 220, 2), "color", "#334155"));
    elements.add(
        styled(
            element("box", "", 560, y - 40, 0, 72, 72),
            "borderWidth",
            1,
            "borderColor",
            "#94A3B8",
            "borderRadius",
            36));
    elements.add(element("text", "Seal", 560, y - 12, 9, 72, 18));
    y += 12;
    elements.add(element("text", "Authorized signatory", DocumentChromeTokens.MARGIN_X, y, 10, 240, 20));
    y += 28;
    elements.add(element("text", "Issued at {{tc.issuedAt}}", DocumentChromeTokens.MARGIN_X, y, 10, 400, 24));
    t.put("elements", elements);
    t.put("charts", List.of());
    t.put("filters", List.of());
    t.put("calculatedFields", List.of());
    t.put("schedule", Map.of("enabled", false, "channels", List.of("EMAIL")));
    return normalizeTemplate(t);
  }

  private Map<String, Object> feeReceiptTemplate() {
    Map<String, Object> t = new LinkedHashMap<>();
    t.put("templateKey", "fee_receipt");
    t.put("name", "Fee Receipt");
    t.put("layoutVersion", DocumentChromeTokens.LAYOUT_VERSION);
    t.put("layout", Map.of("width", 794, "height", 1123, "units", "px", "paper", "A4"));
    List<Map<String, Object>> elements = new ArrayList<>();
    DocumentChromeTokens.appendHeaderBand(elements);
    int y = DocumentChromeTokens.CONTENT_START_Y;
    elements.add(styled(element("heading", "FEE RECEIPT", DocumentChromeTokens.MARGIN_X, y, 18, 500, 28), "bold", true));
    y += 44;
    elements.add(
        element(
            "text",
            "Received from {{payment.studentName}} ({{payment.admissionNo}})",
            DocumentChromeTokens.MARGIN_X,
            y,
            12,
            700,
            24));
    y += 36;
    elements.add(
        element(
            "text",
            "Fee head: {{payment.feeHead}} · Amount: {{payment.amount}} · Mode: {{payment.paymentMode}}",
            DocumentChromeTokens.MARGIN_X,
            y,
            11,
            700,
            24));
    y += 36;
    elements.add(
        element(
            "text",
            "Session: {{context.sessionLabel}} · {{context.academicSessionId}} · Branch: {{context.branchId}}",
            DocumentChromeTokens.MARGIN_X,
            y,
            10,
            700,
            24));
    y += 40;
    elements.add(
        styled(
            element("box", "", DocumentChromeTokens.MARGIN_X, y, 11, 400, 80),
            "borderWidth",
            0.8,
            "borderColor",
            "#9CA3AF"));
    y += 100;
    elements.add(
        element(
            "text",
            "Download: {{context.feeReceiptUrl}}",
            DocumentChromeTokens.MARGIN_X,
            y,
            10,
            700,
            24));
    y += 36;
    elements.add(
        element("text", "Issued at {{context.issuedAt}}", DocumentChromeTokens.MARGIN_X, y, 10, 400, 24));
    t.put("elements", elements);
    t.put("charts", List.of());
    t.put("filters", List.of());
    t.put("calculatedFields", List.of());
    t.put("schedule", Map.of("enabled", false, "channels", List.of("EMAIL")));
    return normalizeTemplate(t);
  }

  private void ensureStudentDocumentTemplates() {
    refreshIdCardTemplates(idCardTemplate());
    refreshAdmitCardTemplates(admitCardTemplate());
    refreshCertificateThemeTemplates(
        "transfer_certificate", transferCertificateTemplate());
    refreshCertificateThemeTemplates(
        "bonafide",
        certificateTemplate(
            "bonafide",
            "BONAFIDE CERTIFICATE",
            "This is to certify that {{student.name}} (Admission No: {{student.admissionNo}}) is a bona fide student of {{student.classSection}}."));
    refreshCertificateThemeTemplates(
        "character_certificate",
        certificateTemplate(
            "character_certificate",
            "CHARACTER CERTIFICATE",
            "This is to certify that {{student.name}} (Admission No: {{student.admissionNo}}) of {{student.classSection}} bears a good moral character."));
    refreshCertificateThemeTemplates(
        "certificate",
        certificateTemplate(
            "certificate",
            "CERTIFICATE",
            "This is to certify that {{student.name}} (Admission No: {{student.admissionNo}}) of {{student.classSection}}."));
    ensureCertificateFormalVariants();
  }

  /** DOC-3 — seed Formal template keys so Certificate Types can point templateKey at them. */
  private void ensureCertificateFormalVariants() {
    refreshCertificateThemeTemplates(
        "bonafide_formal",
        certificateFormalTemplate(
            "bonafide_formal",
            "BONAFIDE CERTIFICATE",
            "This is to certify that {{student.name}} (Admission No: {{student.admissionNo}}) is a bona fide student of {{student.classSection}}."));
    refreshCertificateThemeTemplates(
        "character_certificate_formal",
        certificateFormalTemplate(
            "character_certificate_formal",
            "CHARACTER CERTIFICATE",
            "This is to certify that {{student.name}} (Admission No: {{student.admissionNo}}) of {{student.classSection}} bears a good moral character."));
    refreshCertificateThemeTemplates(
        "transfer_certificate_formal",
        transferCertificateTemplate("transfer_certificate_formal", CertificateThemeCatalog.FORMAL));
    refreshCertificateThemeTemplates(
        "certificate_formal",
        certificateFormalTemplate(
            "certificate_formal",
            "CERTIFICATE",
            "This is to certify that {{student.name}} (Admission No: {{student.admissionNo}}) of {{student.classSection}}."));
    refreshCertificateThemeTemplates(
        "migration_certificate_formal",
        certificateFormalTemplate(
            "migration_certificate_formal",
            "MIGRATION CERTIFICATE",
            "This is to certify that {{student.name}} (PRN: {{student.prn}}) is permitted to migrate from {{student.program}}. No dues are pending as on the date of issue."));
  }

  /** Slice 7 Higher-Ed templates. Additive; K-12 templates unchanged. */
  private void ensureCollegeDocumentTemplates() {
    refreshDocumentChromeTemplates(
        "semester_grade_sheet",
        collegeCertificateTemplate(
            "semester_grade_sheet",
            "SEMESTER GRADE SHEET",
            "This grade sheet certifies that {{student.name}} (PRN: {{student.prn}}) earned SGPA {{result.sgpa}} in {{result.termName}}."));
    refreshDocumentChromeTemplates(
        "consolidated_transcript",
        collegeCertificateTemplate(
            "consolidated_transcript",
            "CONSOLIDATED TRANSCRIPT",
            "This transcript certifies that {{student.name}} (PRN: {{student.prn}}) has cumulative CGPA {{result.cgpa}} across {{result.cumulativeCredits}} credits."));
    refreshDocumentChromeTemplates(
        "provisional_degree",
        collegeCertificateTemplate(
            "provisional_degree",
            "PROVISIONAL DEGREE CERTIFICATE",
            "This is to certify that {{student.name}} (PRN: {{student.prn}}) has completed the requirements of {{student.program}} and is awarded a provisional degree."));
    refreshDocumentChromeTemplates(
        "migration_certificate",
        collegeCertificateTemplate(
            "migration_certificate",
            "MIGRATION CERTIFICATE",
            "This is to certify that {{student.name}} (PRN: {{student.prn}}) is permitted to migrate from {{student.program}}. No dues are pending as on the date of issue."));
  }

  private Map<String, Object> collegeCertificateTemplate(String key, String title, String body) {
    // Migration certificate shares QR + reference binds with transfer certificates (CM-4).
    if ("migration_certificate".equals(key)) {
      Map<String, Object> t = certificateTemplate(key, title, body);
      t.put("name", "Migration Certificate");
      return t;
    }
    return certificateTemplate(key, title, body);
  }

  /**
   * Keep the global id_card seed current (CR80 + optional barcode). Org overlays that already
   * use CR80 are left alone so custom designs are not overwritten. Pre-CR80 A4 leftovers migrate.
   */
  private void refreshIdCardTemplates(Map<String, Object> canonical) {
    boolean hasGlobal = false;
    for (ReportTemplateEntity row : repo.findByTemplateKey("id_card")) {
      String payload = String.valueOf(row.getPayload());
      if (row.getOrganizationId() == null) {
        hasGlobal = true;
        // Upgrade stock global seed when barcode companion or CR80-v8 is missing.
        if (payload.contains("cr80-v8") && payload.contains("\"type\":\"barcode\"")) {
          continue;
        }
      } else if (payload.contains("CR80")
          || payload.contains("cr80-v7")
          || payload.contains("cr80-v8")
          || payload.contains("\"type\":\"barcode\"")) {
        // Leave org-customized CR80 / barcode designs alone.
        continue;
      }
      Map<String, Object> copy = new LinkedHashMap<>(canonical);
      if (row.getOrganizationId() != null) {
        copy.put("organizationId", row.getOrganizationId());
      }
      row.setPayload(copy);
      row.setUpdatedAt(Instant.now());
      repo.save(row);
    }
    if (!hasGlobal) {
      ReportTemplateEntity created = new ReportTemplateEntity();
      created.setOrganizationId(null);
      created.setTemplateKey("id_card");
      created.setPayload(canonical);
      created.setUpdatedAt(Instant.now());
      repo.save(created);
    }
  }

  /**
   * DOC-2 — upgrade A4 certificate/fee seeds missing {@link DocumentChromeTokens#LAYOUT_VERSION}.
   * Does not touch CR80 ID-card keys. Org rows that already carry doc-chrome-v1 are left alone.
   */
  private void refreshDocumentChromeTemplates(String key, Map<String, Object> canonical) {
    refreshTemplateSeed(key, canonical, DocumentChromeTokens.LAYOUT_VERSION);
  }

  /**
   * DOC-3 — upgrade Classic/Formal certificate seeds when the target layoutVersion is missing.
   */
  private void refreshCertificateThemeTemplates(String key, Map<String, Object> canonical) {
    String version = String.valueOf(canonical.getOrDefault("layoutVersion", ""));
    if (version.isBlank() || "null".equalsIgnoreCase(version)) {
      version = CertificateThemeCatalog.CLASSIC_LAYOUT;
    }
    refreshTemplateSeed(key, canonical, version);
  }

  private void refreshTemplateSeed(String key, Map<String, Object> canonical, String marker) {
    boolean hasGlobal = false;
    for (ReportTemplateEntity row : repo.findByTemplateKey(key)) {
      String payload = String.valueOf(row.getPayload());
      if (marker != null && !marker.isBlank() && payload.contains(marker)) {
        if (row.getOrganizationId() == null) {
          hasGlobal = true;
        }
        continue;
      }
      Map<String, Object> copy = new LinkedHashMap<>(canonical);
      if (row.getOrganizationId() != null) {
        copy.put("organizationId", row.getOrganizationId());
      }
      row.setPayload(copy);
      row.setUpdatedAt(Instant.now());
      repo.save(row);
      if (row.getOrganizationId() == null) {
        hasGlobal = true;
      }
    }
    if (!hasGlobal) {
      ReportTemplateEntity created = new ReportTemplateEntity();
      created.setOrganizationId(null);
      created.setTemplateKey(key);
      created.setPayload(canonical);
      created.setUpdatedAt(Instant.now());
      repo.save(created);
    }
  }

  /**
   * DOC-1 — upgrade sparse legacy {@code admit_card} seeds to the premium layout. Skips rows that
   * already carry {@code admit-premium-v1} (org customizations kept after upgrade).
   */
  private void refreshAdmitCardTemplates(Map<String, Object> canonical) {
    boolean hasGlobal = false;
    for (ReportTemplateEntity row : repo.findByTemplateKey("admit_card")) {
      String payload = String.valueOf(row.getPayload());
      if (payload.contains("admit-premium-v1")) {
        if (row.getOrganizationId() == null) {
          hasGlobal = true;
        }
        continue;
      }
      Map<String, Object> copy = new LinkedHashMap<>(canonical);
      if (row.getOrganizationId() != null) {
        copy.put("organizationId", row.getOrganizationId());
      }
      row.setPayload(copy);
      row.setUpdatedAt(Instant.now());
      repo.save(row);
      if (row.getOrganizationId() == null) {
        hasGlobal = true;
      }
    }
    if (!hasGlobal) {
      ReportTemplateEntity created = new ReportTemplateEntity();
      created.setOrganizationId(null);
      created.setTemplateKey("admit_card");
      created.setPayload(canonical);
      created.setUpdatedAt(Instant.now());
      repo.save(created);
    }
  }

  private void upsertCanonicalTemplate(
      String key, Map<String, Object> canonical, String marker) {
    repo.findByOrganizationIdIsNullAndTemplateKey(key)
        .ifPresentOrElse(
            e -> {
              String payload = String.valueOf(e.getPayload());
              // Refresh when QR/verify marker missing, reference bind missing, or id_card photo slot.
              boolean hasQr =
                  payload.contains("\"type\":\"qr\"") && payload.contains("context.verifyUrl");
              boolean needsReference =
                  ("bonafide".equals(key)
                          || "character_certificate".equals(key)
                          || "transfer_certificate".equals(key)
                          || "migration_certificate".equals(key)
                          || "certificate".equals(key))
                      && !payload.contains("document.referenceNo");
              boolean needsQr =
                  ("transfer_certificate".equals(key) || "migration_certificate".equals(key))
                      && !hasQr;
              boolean needsPhoto =
                  "id_card".equals(key)
                      && (!payload.contains("photoBase64") || !payload.contains("penNumber"));
              if (hasQr && !needsPhoto && !needsReference && !needsQr && payload.contains(marker)) {
                if ("id_card".equals(key) && !payload.contains("photoDirectUrl")) {
                  rewriteIdCardPhotoBind(e);
                }
                return;
              }
              e.setPayload(canonical);
              e.setUpdatedAt(Instant.now());
              repo.save(e);
            },
            () -> {
              ReportTemplateEntity e = new ReportTemplateEntity();
              e.setOrganizationId(null);
              e.setTemplateKey(key);
              e.setPayload(canonical);
              e.setUpdatedAt(Instant.now());
              repo.save(e);
            });
  }

  @SuppressWarnings("unchecked")
  private void rewriteIdCardPhotoBind(ReportTemplateEntity entity) {
    Map<String, Object> payload = entity.getPayload();
    if (payload == null) {
      return;
    }
    Object raw = payload.get("elements");
    if (!(raw instanceof List<?> list)) {
      return;
    }
    List<Object> elements = new ArrayList<>();
    boolean changed = false;
    for (Object item : list) {
      if (!(item instanceof Map<?, ?> source)) {
        elements.add(item);
        continue;
      }
      Map<String, Object> el = new LinkedHashMap<>((Map<String, Object>) source);
      String text = String.valueOf(el.getOrDefault("text", ""));
      String bind = String.valueOf(el.getOrDefault("bind", ""));
      if (text.contains("student.photoBase64") || "student.photoBase64".equals(bind)) {
        el.put("text", "{{student.photoDirectUrl}}");
        el.put("bind", "student.photoDirectUrl");
        el.putIfAbsent("objectFit", "cover");
        changed = true;
      }
      elements.add(el);
    }
    if (!changed) {
      return;
    }
    Map<String, Object> copy = new LinkedHashMap<>(payload);
    copy.put("elements", elements);
    entity.setPayload(copy);
    entity.setUpdatedAt(Instant.now());
    repo.save(entity);
  }

  /**
   * CR80 landscape card. Canvas is 324×204 CSS px (3.375in × 2.125in at 96dpi). The PDF page is
   * the same size in points, so print at 100% matches a physical ID card.
   */
  private Map<String, Object> idCardTemplate() {
    Map<String, Object> t = new LinkedHashMap<>();
    t.put("templateKey", "id_card");
    t.put("name", "Student ID Card");
    t.put("layoutVersion", "cr80-v8");
    t.put("layout", Map.of("width", 324, "height", 204, "units", "px", "paper", "CR80"));
    t.put(
        "elements",
        List.of(
            styled(element("box", "", 0, 0, 0, 324, 204), "z", 0, "fillColor", "#FFFFFF", "borderWidth", 0),
            styled(element("box", "", 0, 0, 0, 324, 36), "z", 1, "fillColor", "#0E3A5D", "borderWidth", 0),
            styled(
                element("image", "{{context.logoUrl}}", 6, 5, 8, 26, 26),
                "z", 2,
                "bind", "context.logoUrl",
                "fillColor", "#FFFFFF",
                "borderRadius", 4,
                "borderWidth", 0,
                "objectFit", "cover"),
            styled(
                element("heading", "{{context.organizationName}}", 38, 5, 10, 278, 14),
                "z", 2, "bold", true, "color", "#FFFFFF"),
            styled(
                element(
                    "text",
                    "{{context.branchName}}  ·  {{context.sessionLabel}}",
                    38,
                    20,
                    7,
                    278,
                    12),
                "z", 2, "color", "#E2E8F0"),
            styled(
                element("image", "{{student.photoDirectUrl}}", 8, 42, 8, 48, 64),
                "z", 2,
                "bind", "student.photoDirectUrl",
                "objectFit", "cover",
                "borderWidth", 1,
                "borderColor", "#CBD5E1",
                "borderRadius", 4),
            styled(
                element("text", "{{student.name}}", 62, 52, 11, 180, 14),
                "z", 2, "bold", true, "color", "#0F172A"),
            styled(
                element("id-fields", "", 62, 68, 8, 182, 84),
                "z", 2, "bind", "student.idCardLines", "color", "#1E293B"),
            styled(
                element("box", "", 250, 68, 0, 66, 68),
                "z", 2,
                "fillColor", "#FFFFFF",
                "borderWidth", 1,
                "borderColor", "#E2E8F0",
                "borderRadius", 6),
            // QR verify path unchanged (D6) — linear barcode is an optional companion.
            styled(
                element("qr", "{{context.verifyUrl}}", 258, 74, 8, 48, 48),
                "z", 3, "bind", "context.verifyUrl", "quietZone", 4),
            styled(
                element("text", "Scan to verify", 250, 122, 7, 66, 12),
                "z", 3, "align", "center", "color", "#1E293B"),
            styled(element("box", "", 0, 156, 0, 324, 48), "z", 1, "fillColor", "#F4F7FB", "borderWidth", 0),
            styled(
                element("text", "Issued  {{context.issuedAt}}", 8, 160, 7, 140, 10),
                "z", 2, "color", "#1E293B"),
            styled(
                element("barcode", "{{student.admissionNo}}", 8, 172, 8, 148, 26),
                "z",
                3,
                "bind",
                "student.admissionNo",
                "format",
                "CODE_128",
                "quietZone",
                2),
            styled(element("line", "", 168, 176, 6, 70, 2), "z", 2, "color", "#334155", "borderWidth", 0.8),
            styled(
                element("text", "Principal", 156, 186, 6, 94, 12),
                "z", 2, "align", "center", "color", "#334155"),
            styled(
                element("box", "", 286, 164, 0, 26, 26),
                "z", 2,
                "fillColor", "#FFFFFF",
                "borderWidth", 1,
                "borderColor", "#94A3B8",
                "borderRadius", 13),
            styled(
                element("text", "Seal", 286, 171, 6, 26, 12),
                "z", 3, "align", "center", "color", "#334155"),
            styled(
                element("box", "", 1, 1, 0, 322, 202),
                "z", 9,
                "borderWidth", 1.25,
                "borderColor", "#C5D0DC",
                "borderRadius", 10)));
    t.put("charts", List.of());
    t.put("filters", List.of());
    t.put("calculatedFields", List.of());
    t.put("schedule", Map.of("enabled", false, "channels", List.of("EMAIL")));
    return normalizeTemplate(t);
  }

  /** IC-5 CR80 staff/teacher card — same spine as student id_card; binds employee.* . */
  private Map<String, Object> staffIdCardTemplate() {
    Map<String, Object> t = new LinkedHashMap<>();
    t.put("templateKey", "staff_id_card");
    t.put("name", "Staff ID Card");
    t.put("layoutVersion", "cr80-staff-v1");
    t.put("layout", Map.of("width", 324, "height", 204, "units", "px", "paper", "CR80"));
    t.put(
        "elements",
        List.of(
            styled(element("box", "", 0, 0, 0, 324, 204), "z", 0, "fillColor", "#FFFFFF", "borderWidth", 0),
            styled(element("box", "", 0, 0, 0, 324, 36), "z", 1, "fillColor", "#1B4D3E", "borderWidth", 0),
            styled(
                element("image", "{{context.logoUrl}}", 6, 5, 8, 26, 26),
                "z", 2,
                "bind", "context.logoUrl",
                "fillColor", "#FFFFFF",
                "borderRadius", 4,
                "borderWidth", 0,
                "objectFit", "cover"),
            styled(
                element("heading", "{{context.organizationName}}", 38, 5, 10, 278, 14),
                "z", 2, "bold", true, "color", "#FFFFFF"),
            styled(
                element(
                    "text",
                    "{{context.branchName}}  ·  {{context.sessionLabel}}",
                    38,
                    20,
                    7,
                    278,
                    12),
                "z", 2, "color", "#E2E8F0"),
            styled(
                element("image", "{{employee.photoDirectUrl}}", 8, 42, 8, 48, 64),
                "z", 2,
                "bind", "employee.photoDirectUrl",
                "objectFit", "cover",
                "borderWidth", 1,
                "borderColor", "#CBD5E1",
                "borderRadius", 4),
            styled(
                element("text", "{{employee.fullName}}", 62, 52, 11, 180, 14),
                "z", 2, "bold", true, "color", "#0F172A"),
            styled(
                element("text", "{{employee.designation}}", 62, 70, 9, 180, 14),
                "z", 2, "color", "#1E293B"),
            styled(
                element("text", "{{employee.department}}", 62, 88, 9, 180, 14),
                "z", 2, "color", "#1E293B"),
            styled(
                element("text", "Emp  {{employee.employeeNo}}", 62, 106, 9, 180, 14),
                "z", 2, "color", "#1E293B"),
            styled(
                element("box", "", 250, 68, 0, 66, 68),
                "z", 2,
                "fillColor", "#FFFFFF",
                "borderWidth", 1,
                "borderColor", "#E2E8F0",
                "borderRadius", 6),
            styled(
                element("qr", "{{context.verifyUrl}}", 258, 74, 8, 48, 48),
                "z", 3, "bind", "context.verifyUrl", "quietZone", 4),
            styled(
                element("text", "Scan to verify", 250, 122, 7, 66, 12),
                "z", 3, "align", "center", "color", "#1E293B"),
            styled(element("box", "", 0, 156, 0, 324, 48), "z", 1, "fillColor", "#F4F7FB", "borderWidth", 0),
            styled(
                element("text", "Issued  {{context.issuedAt}}", 8, 160, 7, 140, 10),
                "z", 2, "color", "#1E293B"),
            styled(
                element("barcode", "{{employee.employeeNo}}", 8, 172, 8, 148, 26),
                "z",
                3,
                "bind",
                "employee.employeeNo",
                "format",
                "CODE_128",
                "quietZone",
                2),
            styled(element("line", "", 168, 176, 6, 70, 2), "z", 2, "color", "#334155", "borderWidth", 0.8),
            styled(
                element("text", "Principal", 156, 186, 6, 94, 12),
                "z", 2, "align", "center", "color", "#334155"),
            styled(
                element("box", "", 286, 164, 0, 26, 26),
                "z", 2,
                "fillColor", "#FFFFFF",
                "borderWidth", 1,
                "borderColor", "#94A3B8",
                "borderRadius", 13),
            styled(
                element("text", "Seal", 286, 171, 6, 26, 12),
                "z", 3, "align", "center", "color", "#334155"),
            styled(
                element("box", "", 1, 1, 0, 322, 202),
                "z", 9,
                "borderWidth", 1.25,
                "borderColor", "#C5D0DC",
                "borderRadius", 10)));
    t.put("charts", List.of());
    t.put("filters", List.of());
    t.put("calculatedFields", List.of());
    t.put("schedule", Map.of("enabled", false, "channels", List.of("EMAIL")));
    return normalizeTemplate(t);
  }

  private Map<String, Object> tabularTemplate(String key) {
    Map<String, Object> t = new LinkedHashMap<>();
    t.put("templateKey", key);
    t.put("name", key.replace('_', ' '));
    t.put("layoutMode", "TABULAR");
    t.put("layout", Map.of("width", 1123, "height", 794, "units", "px", "paper", "A4-landscape"));
    t.put(
        "elements",
        List.of(
            element("heading", key.replace('_', ' ').toUpperCase(), 40, 40, 16, 600, 28),
            element("text", "Tabular register — supply data.columns + data.rows", 40, 80, 10, 600, 24)));
    t.put("charts", List.of());
    t.put("filters", List.of());
    t.put("calculatedFields", List.of());
    t.put("schedule", Map.of("enabled", false, "channels", List.of("EMAIL")));
    return normalizeTemplate(t);
  }

  /** DOC-3 Classic certificate aesthetics (default for type keys without {@code _formal}). */
  private Map<String, Object> certificateTemplate(String key, String title, String body) {
    Map<String, Object> t = new LinkedHashMap<>();
    t.put("templateKey", key);
    t.put("name", key.replace('_', ' '));
    t.put("layoutVersion", CertificateThemeCatalog.CLASSIC_LAYOUT);
    t.put("chromeLayout", DocumentChromeTokens.LAYOUT_VERSION);
    t.put("theme", CertificateThemeCatalog.CLASSIC);
    t.put("layout", Map.of("width", 794, "height", 1123, "units", "px", "paper", "A4"));
    List<Map<String, Object>> elements = new ArrayList<>();
    elements.add(
        styled(
            element("box", "", 28, 28, 0, 738, 1067),
            "borderWidth",
            1.2,
            "borderColor",
            "#1F2937",
            "fillColor",
            "#FFFFFF"));
    DocumentChromeTokens.appendHeaderBand(elements);
    int y = DocumentChromeTokens.CONTENT_START_Y;
    elements.add(
        styled(
            element("heading", title, DocumentChromeTokens.MARGIN_X, y, 18, 600, 28),
            "bold",
            true));
    y += 44;
    elements.add(element("text", body, DocumentChromeTokens.MARGIN_X, y, 12, 700, 72));
    y += 88;
    elements.add(
        element(
            "text",
            "This certificate is issued on request. Reference: {{document.referenceNo}}",
            DocumentChromeTokens.MARGIN_X,
            y,
            11,
            700,
            36));
    y += 48;
    elements.add(
        element(
            "text",
            "Session: {{context.sessionLabel}} · {{context.academicSessionId}} · Branch: {{context.branchId}}",
            DocumentChromeTokens.MARGIN_X,
            y,
            10,
            700,
            36));
    y += 56;
    DocumentChromeTokens.appendVerifyQr(elements, DocumentChromeTokens.MARGIN_X, y);
    y += DocumentChromeTokens.QR_SIZE + 36;
    // Signature + seal placeholders
    elements.add(styled(element("line", "", DocumentChromeTokens.MARGIN_X, y, 11, 220, 2), "color", "#334155"));
    elements.add(
        styled(
            element("box", "", 560, y - 40, 0, 72, 72),
            "borderWidth",
            1,
            "borderColor",
            "#94A3B8",
            "borderRadius",
            36));
    elements.add(element("text", "Seal", 560, y - 12, 9, 72, 18));
    y += 12;
    elements.add(element("text", "Authorized signatory", DocumentChromeTokens.MARGIN_X, y, 10, 240, 20));
    y += 28;
    elements.add(
        element("text", "Issued at {{context.issuedAt}}", DocumentChromeTokens.MARGIN_X, y, 10, 400, 24));
    t.put("elements", elements);
    t.put("charts", List.of());
    t.put("filters", List.of());
    t.put("calculatedFields", List.of());
    t.put("schedule", Map.of("enabled", false, "channels", List.of("EMAIL")));
    return normalizeTemplate(t);
  }

  /** DOC-3 Formal certificate variant — double frame, centered title, seal block. */
  private Map<String, Object> certificateFormalTemplate(String key, String title, String body) {
    Map<String, Object> t = new LinkedHashMap<>();
    t.put("templateKey", key);
    t.put("name", key.replace('_', ' '));
    t.put("layoutVersion", CertificateThemeCatalog.FORMAL_LAYOUT);
    t.put("chromeLayout", DocumentChromeTokens.LAYOUT_VERSION);
    t.put("theme", CertificateThemeCatalog.FORMAL);
    t.put("layout", Map.of("width", 794, "height", 1123, "units", "px", "paper", "A4"));
    List<Map<String, Object>> elements = new ArrayList<>();
    elements.add(
        styled(
            element("box", "", 24, 24, 0, 746, 1075),
            "borderWidth",
            2.2,
            "borderColor",
            "#0F3D2E",
            "fillColor",
            "#FFFFFF"));
    elements.add(
        styled(
            element("box", "", 36, 36, 0, 722, 1051),
            "borderWidth",
            0.8,
            "borderColor",
            "#94A3B8"));
    DocumentChromeTokens.appendHeaderBand(elements);
    int y = DocumentChromeTokens.CONTENT_START_Y + 8;
    elements.add(
        styled(
            element("heading", title, 80, y, 22, 634, 32),
            "bold",
            true,
            "align",
            "center"));
    y += 48;
    elements.add(
        styled(
            element("line", "", 220, y, 11, 354, 2),
            "color",
            "#0F3D2E",
            "borderWidth",
            1.2));
    y += 28;
    elements.add(
        styled(
            element("text", body, 80, y, 13, 634, 90),
            "align",
            "center"));
    y += 110;
    elements.add(
        styled(
            element(
                "text",
                "Reference: {{document.referenceNo}}",
                80,
                y,
                11,
                634,
                28),
            "align",
            "center"));
    y += 40;
    elements.add(
        styled(
            element(
                "text",
                "Session {{context.sessionLabel}} · {{context.academicSessionId}}",
                80,
                y,
                10,
                634,
                24),
            "align",
            "center"));
    y += 56;
    DocumentChromeTokens.appendVerifyQr(elements, 365, y);
    y += DocumentChromeTokens.QR_SIZE + 48;
    elements.add(styled(element("line", "", 80, y, 11, 220, 2), "color", "#0F3D2E"));
    elements.add(
        styled(
            element("box", "", 580, y - 48, 0, 88, 88),
            "borderWidth",
            1.4,
            "borderColor",
            "#0F3D2E",
            "borderRadius",
            44));
    elements.add(styled(element("text", "School Seal", 580, y - 14, 9, 88, 18), "align", "center"));
    y += 14;
    elements.add(element("text", "Principal / Head of Institution", 80, y, 10, 280, 20));
    y += 28;
    elements.add(
        styled(
            element("text", "Issued at {{context.issuedAt}}", 80, y, 10, 634, 24),
            "align",
            "center"));
    t.put("elements", elements);
    t.put("charts", List.of());
    t.put("filters", List.of());
    t.put("calculatedFields", List.of());
    t.put("schedule", Map.of("enabled", false, "channels", List.of("EMAIL")));
    return normalizeTemplate(t);
  }

  /**
   * DOC-1 premium A4 admit card. Uses shared DOC-2 chrome tokens so {@code drawPrintingChrome}
   * does not restamp address/affiliation over the title. Package-visible for seed tests.
   */
  Map<String, Object> admitCardTemplate() {
    Map<String, Object> t = new LinkedHashMap<>();
    t.put("templateKey", "admit_card");
    t.put("name", "Admit Card");
    t.put("layoutVersion", "admit-premium-v1");
    t.put("chromeLayout", DocumentChromeTokens.LAYOUT_VERSION);
    t.put("layout", Map.of("width", 794, "height", 1123, "units", "px", "paper", "A4"));
    List<Map<String, Object>> elements = new ArrayList<>();
    // Outer frame
    elements.add(
        styled(
            element("box", "", 28, 28, 0, 738, 1067),
            "borderWidth",
            1.2,
            "borderColor",
            "#1F2937",
            "fillColor",
            "#FFFFFF"));
    DocumentChromeTokens.appendHeaderBand(elements);
    elements.add(
        styled(
            element("heading", "ADMIT CARD", DocumentChromeTokens.MARGIN_X, DocumentChromeTokens.CONTENT_START_Y, 20, 520, 30),
            "bold",
            true));
    elements.add(
        element(
            "text",
            "Session: {{context.sessionLabel}} · {{context.academicSessionId}}",
            DocumentChromeTokens.MARGIN_X,
            172,
            10,
            500,
            20));
    // Photo (right) — empty bind draws placeholder box
    elements.add(
        styled(
            element("image", "{{student.photoDirectUrl}}", 640, DocumentChromeTokens.CONTENT_START_Y, 10, 100, 124),
            "bind",
            "student.photoDirectUrl",
            "objectFit",
            "cover",
            "borderWidth",
            1,
            "borderColor",
            "#9CA3AF"));
    elements.add(element("text", "Photo", 640, 264, 8, 100, 16));
    // Student meta (left)
    elements.add(
        styled(
            element("text", "Name: {{student.name}}", DocumentChromeTokens.MARGIN_X, 210, 12, 560, 22),
            "bold",
            true));
    elements.add(
        element("text", "Admission No: {{student.admissionNo}}", DocumentChromeTokens.MARGIN_X, 238, 11, 560, 20));
    elements.add(
        element("text", "Class: {{student.classSection}}", DocumentChromeTokens.MARGIN_X, 264, 11, 560, 20));
    elements.add(
        element("text", "Roll No: {{student.rollNo}}", DocumentChromeTokens.MARGIN_X, 290, 11, 280, 20));
    elements.add(
        element("text", "Exam: {{exam.name}}", DocumentChromeTokens.MARGIN_X, 316, 11, 560, 20));
    elements.add(
        styled(
            element("line", "", DocumentChromeTokens.MARGIN_X, 348, 11, DocumentChromeTokens.BAND_WIDTH, 1),
            "color",
            "#D1D5DB"));
    elements.add(
        styled(
            element("text", "Examination schedule", DocumentChromeTokens.MARGIN_X, 362, 11, 400, 20),
            "bold",
            true));
    elements.add(
        styled(
            element("table", "", DocumentChromeTokens.MARGIN_X, 390, 9, DocumentChromeTokens.BAND_WIDTH, 200),
            "rowsBind",
            "exam.papers",
            "header",
            true,
            "borderWidth",
            0.7,
            "borderColor",
            "#9CA3AF",
            "columns",
            List.of(
                Map.of("key", "name", "label", "Exam", "width", 220),
                Map.of("key", "subject", "label", "Subject", "width", 280),
                Map.of("key", "examDate", "label", "Date", "width", 160))));
    elements.add(
        element(
            "text",
            "Bring this card to the examination hall. Seating is as announced by the school.",
            DocumentChromeTokens.MARGIN_X,
            610,
            10,
            520,
            36));
    DocumentChromeTokens.appendVerifyQr(elements, DocumentChromeTokens.MARGIN_X, 668);
    elements.add(
        element("text", "Issued at {{context.issuedAt}}", DocumentChromeTokens.MARGIN_X, 752, 9, 400, 18));
    t.put("elements", elements);
    t.put("charts", List.of());
    t.put("filters", List.of());
    t.put("calculatedFields", List.of());
    t.put("schedule", Map.of("enabled", false, "channels", List.of("EMAIL")));
    return normalizeTemplate(t);
  }

  private static Map<String, Object> element(
      String type, String text, int x, int y, int fontSize, int width, int height) {
    Map<String, Object> el = new LinkedHashMap<>();
    el.put("type", type);
    el.put("text", text);
    el.put("x", x);
    el.put("y", y);
    el.put("fontSize", fontSize);
    el.put("width", width);
    el.put("height", height);
    return el;
  }

  private static Map<String, Object> styled(Map<String, Object> el, Object... pairs) {
    for (int i = 0; i + 1 < pairs.length; i += 2) {
      el.put(String.valueOf(pairs[i]), pairs[i + 1]);
    }
    return el;
  }
}
