package com.sugamflow.school.admission.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class AdmissionPrintFieldsTest {

  @Test
  void includesEnabledShowOnPrintFieldsAndSkipsHidden() {
    Map<String, Object> form =
        Map.of(
            "sections",
            List.of(
                Map.of(
                    "id",
                    "applicant",
                    "fields",
                    List.of(
                        Map.of(
                            "key",
                            "fullName",
                            "label",
                            "Full Name",
                            "enabled",
                            true,
                            "showOnPrint",
                            true),
                        Map.of(
                            "key",
                            "email",
                            "label",
                            "Email",
                            "enabled",
                            true,
                            "showOnPrint",
                            false),
                        Map.of("key", "mobile", "label", "Mobile", "enabled", false),
                        Map.of("key", "fatherName", "label", "Father Name")))));
    Map<String, Object> answers =
        Map.of("fullName", "Priya Nair", "email", "p@example.com", "fatherName", "Ravi");

    List<Map<String, Object>> rows = AdmissionPrintFields.rows(form, answers);
    assertEquals(2, rows.size());
    assertEquals("Full Name", rows.get(0).get("label"));
    assertEquals("Priya Nair", rows.get(0).get("value"));
    assertEquals("Father Name", rows.get(1).get("label"));
    assertEquals("Ravi", rows.get(1).get("value"));
  }

  @Test
  void emptyWhenFormMissing() {
    assertTrue(AdmissionPrintFields.rows(null, Map.of()).isEmpty());
  }
}
