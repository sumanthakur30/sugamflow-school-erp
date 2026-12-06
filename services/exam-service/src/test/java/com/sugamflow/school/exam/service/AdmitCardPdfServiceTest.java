package com.sugamflow.school.exam.service;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.exam.integration.ConfigEngineClient;
import com.sugamflow.school.exam.web.ExamException;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/** DOC-1b — pack → admit_card records + report-builder render. */
class AdmitCardPdfServiceTest {

  private ConfigEngineClient engines;
  private AdmitCardPdfService pdf;

  @BeforeEach
  void setUp() {
    engines = mock(ConfigEngineClient.class);
    pdf = new AdmitCardPdfService(engines);
    TenantContext.set(new TenantScope("demo-school", "main", "2025-26", "u1", "STAFF"));
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void buildRecordsMapsStudentExamAndPhoto() {
    Map<String, Object> pack =
        Map.of(
            "sectionLabel",
            "11 - A",
            "termKey",
            "TERM1",
            "papers",
            List.of(
                Map.of("name", "Mid-Term", "subject", "English", "examDate", "2026-03-10")),
            "students",
            List.of(
                Map.of(
                    "studentName",
                    "Ayush Thakur",
                    "admissionNo",
                    "ADM-1",
                    "classSection",
                    "11 - A",
                    "rollNo",
                    "Grade9A03",
                    "photoBytes",
                    new byte[] {1, 2, 3})));

    List<Map<String, Object>> records =
        pdf.buildRecords(pack, "Demo School", TenantContext.require());
    assertEquals(1, records.size());
    @SuppressWarnings("unchecked")
    Map<String, Object> student = (Map<String, Object>) records.get(0).get("student");
    assertEquals("Ayush Thakur", student.get("name"));
    assertEquals("ADM-1", student.get("admissionNo"));
    assertEquals("Grade9A03", student.get("rollNo"));
    assertTrue(String.valueOf(student.get("photoDirectUrl")).startsWith("data:image/jpeg;base64,"));

    @SuppressWarnings("unchecked")
    Map<String, Object> exam = (Map<String, Object>) records.get(0).get("exam");
    assertEquals("TERM1", exam.get("name"));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> papers = (List<Map<String, Object>>) exam.get("papers");
    assertEquals(1, papers.size());
    assertEquals("English", papers.get(0).get("subject"));
  }

  @Test
  void renderDecodesReportBuilderPdf() {
    byte[] expected = new byte[] {37, 80, 68, 70}; // %PDF
    when(engines.renderReportPages(any(), eq(AdmitCardPdfService.TEMPLATE_KEY), any()))
        .thenReturn(Map.of("contentBase64", Base64.getEncoder().encodeToString(expected)));

    Map<String, Object> pack =
        Map.of(
            "papers",
            List.of(Map.of("name", "Unit 1", "subject", "Math", "examDate", "2026-02-02")),
            "students",
            List.of(Map.of("studentName", "A", "admissionNo", "ADM-1", "classSection", "5-A")));

    byte[] out = pdf.render(pack, "Demo School");
    assertArrayEquals(expected, out);

    @SuppressWarnings("unchecked")
    ArgumentCaptor<List<Map<String, Object>>> records = ArgumentCaptor.forClass(List.class);
    verify(engines)
        .renderReportPages(any(), eq(AdmitCardPdfService.TEMPLATE_KEY), records.capture());
    assertEquals(1, records.getValue().size());
  }

  @Test
  void renderFailsWhenReportBuilderReturnsEmpty() {
    when(engines.renderReportPages(any(), any(), any())).thenReturn(Map.of());
    Map<String, Object> pack =
        Map.of("students", List.of(Map.of("studentName", "A", "admissionNo", "ADM-1")));
    ExamException ex = assertThrows(ExamException.class, () -> pdf.render(pack, "Demo"));
    assertEquals("PDF_ERROR", ex.getCode());
  }
}
