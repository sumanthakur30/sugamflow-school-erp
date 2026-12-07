package com.sugamflow.school.admission.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class AdmissionListingColumnsTest {

  @Test
  void prefersListColumnsAndCollapsesClassGrade() {
    Map<String, Object> form = admissionFormWithListColumns();
    List<String> keys = AdmissionListingColumns.resolveMetaKeys(form);
    assertEquals(
        List.of(
            "admissionNo",
            "rollNo",
            "fullName",
            "fatherName",
            "classApplied",
            "sectionLetter",
            "mobile",
            "email"),
        keys);
    assertFalse(keys.contains("classGrade"));
    assertTrue(keys.contains("email")); // listed + enabled stays even when showInListing=false
  }

  @Test
  void dropsDisabledListedFields() {
    Map<String, Object> form = new LinkedHashMap<>();
    form.put("listColumns", List.of("fullName", "email", "mobile"));
    form.put(
        "sections",
        List.of(
            Map.of(
                "fields",
                List.of(
                    Map.of(
                        "key",
                        "fullName",
                        "label",
                        "Full Name",
                        "enabled",
                        true,
                        "showInListing",
                        true),
                    Map.of(
                        "key", "email", "label", "Email", "enabled", false, "showInListing", true),
                    Map.of(
                        "key",
                        "mobile",
                        "label",
                        "Mobile",
                        "enabled",
                        true,
                        "showInListing",
                        true)))));
    assertEquals(List.of("fullName", "mobile"), AdmissionListingColumns.resolveMetaKeys(form));
  }

  @Test
  void registerColumnsAppendStatusAndCreatedAt() {
    List<Map<String, Object>> cols =
        AdmissionListingColumns.resolveRegisterColumns(admissionFormWithListColumns());
    assertEquals("admissionNo", cols.get(0).get("key"));
    assertEquals("Admission No.", cols.get(0).get("label"));
    assertEquals("status", cols.get(cols.size() - 2).get("key"));
    assertEquals("createdAt", cols.get(cols.size() - 1).get("key"));
  }

  @Test
  void registerColumnsOmitSensitiveWhenNotAllowed() {
    List<Map<String, Object>> cols =
        AdmissionListingColumns.resolveRegisterColumns(admissionFormWithListColumns(), false);
    assertTrue(cols.stream().anyMatch(c -> "fullName".equals(c.get("key"))));
    assertFalse(cols.stream().anyMatch(c -> "mobile".equals(c.get("key"))));
    assertFalse(cols.stream().anyMatch(c -> "email".equals(c.get("key"))));
    assertEquals("status", cols.get(cols.size() - 2).get("key"));
  }

  @Test
  void registerExportAllowListIgnoresUiHideState() {
    // D7 export ≠ hide — register columns come from form listColumns, not UI visibility.
    Map<String, Object> form = admissionFormWithListColumns();
    List<Map<String, Object>> cols = AdmissionListingColumns.resolveRegisterColumns(form, true);
    assertTrue(cols.stream().anyMatch(c -> "fatherName".equals(c.get("key"))));
    assertTrue(cols.stream().anyMatch(c -> "mobile".equals(c.get("key"))));
    assertEquals(
        AdmissionListingColumns.resolveMetaKeys(form).size() + 2,
        cols.size(),
        "status + createdAt appended; no columns dropped for UI hide");
  }

  @Test
  void cellValueReadsEnrollmentAdmissionNoAndFather() {
    Map<String, Object> app = new LinkedHashMap<>();
    app.put("enrolledAdmissionNo", "ADM-100");
    app.put(
        "answers",
        Map.of(
            "fullName",
            "Asha Verma",
            "fatherName",
            "Ravi Verma",
            "classGrade",
            "5",
            "sectionLetter",
            "B",
            "rollNo",
            "12"));
    assertEquals("ADM-100", AdmissionListingColumns.cellValue(app, "admissionNo"));
    assertEquals("Asha Verma", AdmissionListingColumns.cellValue(app, "fullName"));
    assertEquals("Ravi Verma", AdmissionListingColumns.cellValue(app, "fatherName"));
    assertEquals("Grade 5-B", AdmissionListingColumns.cellValue(app, "classApplied"));
    assertEquals("B", AdmissionListingColumns.cellValue(app, "sectionLetter"));
    assertEquals("12", AdmissionListingColumns.cellValue(app, "rollNo"));
  }

  @Test
  void defaultsWhenFormEmpty() {
    List<String> keys = AdmissionListingColumns.resolveMetaKeys(Map.of());
    assertTrue(keys.contains("fullName"));
    assertTrue(keys.contains("admissionNo"));
    assertTrue(keys.contains("fatherName"));
  }

  private static Map<String, Object> admissionFormWithListColumns() {
    Map<String, Object> form = new LinkedHashMap<>();
    form.put(
        "listColumns",
        List.of(
            "admissionNo",
            "rollNo",
            "fullName",
            "fatherName",
            "classApplied",
            "classGrade",
            "sectionLetter",
            "mobile",
            "email"));
    form.put(
        "sections",
        List.of(
            Map.of(
                "fields",
                List.of(
                    field("fullName", "Full Name", true, true),
                    field("mobile", "Mobile", true, true),
                    field("email", "Email", true, false),
                    field("classApplied", "Class Applied", true, true),
                    field("classGrade", "Grade", true, true),
                    field("sectionLetter", "Section", true, true),
                    field("rollNo", "Roll Number", true, true),
                    field("admissionNo", "Admission No", true, true),
                    field("fatherName", "Father Name", true, true)))));
    return form;
  }

  private static Map<String, Object> field(
      String key, String label, boolean enabled, boolean showInListing) {
    Map<String, Object> f = new LinkedHashMap<>();
    f.put("key", key);
    f.put("label", label);
    f.put("enabled", enabled);
    f.put("showInListing", showInListing);
    return f;
  }
}
