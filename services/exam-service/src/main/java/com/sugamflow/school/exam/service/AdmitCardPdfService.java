package com.sugamflow.school.exam.service;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.exam.integration.ConfigEngineClient;
import com.sugamflow.school.exam.web.ExamException;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * DOC-1b — class admit-card PDF via report-builder {@code admit_card} template (premium seed).
 * Preserves {@code GET /api/exam/admit-cards/pdf} bytes contract.
 */
@Service
public class AdmitCardPdfService {

  private static final Logger log = LoggerFactory.getLogger(AdmitCardPdfService.class);
  static final String TEMPLATE_KEY = "admit_card";

  private final ConfigEngineClient engines;

  public AdmitCardPdfService(ConfigEngineClient engines) {
    this.engines = engines;
  }

  public byte[] render(Map<String, Object> pack, String schoolName) {
    if (pack == null) {
      throw new ExamException("NOT_FOUND", "No admit card to render");
    }
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> students = (List<Map<String, Object>>) pack.get("students");
    if (students == null || students.isEmpty()) {
      throw new ExamException("NOT_FOUND", "No students on this admit card");
    }

    TenantScope scope = TenantContext.require();
    List<Map<String, Object>> records = buildRecords(pack, schoolName, scope);
    Map<String, Object> rendered = engines.renderReportPages(scope, TEMPLATE_KEY, records);
    Object b64 = rendered == null ? null : rendered.get("contentBase64");
    if (b64 == null || String.valueOf(b64).isBlank()) {
      throw new ExamException(
          "PDF_ERROR",
          "Failed to render admit card PDF via report-builder template " + TEMPLATE_KEY);
    }
    try {
      return Base64.getDecoder().decode(String.valueOf(b64));
    } catch (IllegalArgumentException ex) {
      log.warn("admit_card render returned invalid base64: {}", ex.getMessage());
      throw new ExamException("PDF_ERROR", "Failed to decode admit card PDF");
    }
  }

  /** Package-visible for unit tests — pack → per-student template data pages. */
  List<Map<String, Object>> buildRecords(
      Map<String, Object> pack, String schoolName, TenantScope scope) {
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> students = (List<Map<String, Object>>) pack.get("students");
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> papersRaw =
        pack.get("papers") instanceof List<?> list ? (List<Map<String, Object>>) list : List.of();

    List<Map<String, Object>> papers = new ArrayList<>();
    for (Map<String, Object> paper : papersRaw) {
      if (paper == null) {
        continue;
      }
      Map<String, Object> row = new LinkedHashMap<>();
      row.put("name", nz(str(paper.get("name")), "Exam"));
      row.put("subject", nz(str(paper.get("subject")), "Subject"));
      row.put("examDate", nz(str(paper.get("examDate")), "To be announced"));
      papers.add(row);
    }

    String examName = examDisplayName(pack, papers);
    String sessionId = scope != null ? nz(scope.academicSessionId(), "") : "";
    String orgId = scope != null ? nz(scope.organizationId(), schoolName) : nz(schoolName, "School");
    String branchId = scope != null ? nz(scope.branchId(), "") : "";

    List<Map<String, Object>> records = new ArrayList<>();
    for (Map<String, Object> student : students) {
      if (student == null) {
        continue;
      }
      Map<String, Object> studentMap = new LinkedHashMap<>();
      studentMap.put(
          "name",
          nz(
              first(str(student.get("studentName")), str(student.get("fullName")), str(student.get("name"))),
              "-"));
      studentMap.put("admissionNo", nz(str(student.get("admissionNo")), "-"));
      studentMap.put("classSection", nz(str(student.get("classSection")), nz(str(pack.get("sectionLabel")), "-")));
      studentMap.put("rollNo", nz(str(student.get("rollNo")), ""));
      studentMap.put("photoDirectUrl", photoDataUrl(student));
      studentMap.put("photoBase64", studentMap.get("photoDirectUrl"));

      Map<String, Object> exam = new LinkedHashMap<>();
      exam.put("name", examName);
      exam.put("termKey", nz(str(pack.get("termKey")), ""));
      exam.put("papers", papers);

      Map<String, Object> context = new LinkedHashMap<>();
      context.put("organizationId", orgId);
      context.put("organizationName", nz(schoolName, orgId));
      context.put("schoolName", nz(schoolName, orgId));
      context.put("branchId", branchId);
      context.put("academicSessionId", sessionId);
      context.put("sessionLabel", sessionId);
      context.put("verifyUrl", "");

      Map<String, Object> page = new LinkedHashMap<>();
      page.put("student", studentMap);
      page.put("exam", exam);
      page.put("context", context);
      records.add(page);
      if (records.size() >= 80) {
        break;
      }
    }
    return records;
  }

  private static String examDisplayName(Map<String, Object> pack, List<Map<String, Object>> papers) {
    String term = str(pack.get("termKey"));
    if (term != null && !term.isBlank()) {
      return term;
    }
    if (!papers.isEmpty()) {
      return nz(str(papers.get(0).get("name")), "Examination");
    }
    return "Examination";
  }

  private static String photoDataUrl(Map<String, Object> student) {
    Object raw = student.get("photoBytes");
    if (raw instanceof byte[] bytes && bytes.length > 0) {
      return "data:image/jpeg;base64," + Base64.getEncoder().encodeToString(bytes);
    }
    String url = str(student.get("photoUrl"));
    if (url != null && url.startsWith("data:image/")) {
      return url;
    }
    return "";
  }

  private static String str(Object v) {
    if (v == null) {
      return null;
    }
    String s = String.valueOf(v).trim();
    return s.isEmpty() || "null".equalsIgnoreCase(s) ? null : s;
  }

  private static String nz(String v, String fallback) {
    return v == null || v.isBlank() ? fallback : v;
  }

  private static String first(String... values) {
    for (String v : values) {
      if (v != null && !v.isBlank()) {
        return v;
      }
    }
    return null;
  }
}
