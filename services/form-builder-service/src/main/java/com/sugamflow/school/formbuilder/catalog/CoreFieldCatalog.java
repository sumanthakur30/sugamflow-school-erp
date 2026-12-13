package com.sugamflow.school.formbuilder.catalog;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Platform core field catalog (D10). Forms may reference these stable keys and override
 * label / mandatory / enabled flags. Additive read model — does not change live form payloads.
 */
public final class CoreFieldCatalog {

  private CoreFieldCatalog() {}

  public static List<Map<String, Object>> all() {
    List<Map<String, Object>> out = new ArrayList<>();
    // Applicant
    out.add(def("fullName", "Full Name", "TEXTBOX", "Applicant", "textbox", true, true, true));
    out.add(def("age", "Age (years)", "NUMBER", "Applicant", "number", true, false, false));
    out.add(def("dateOfBirth", "Date of Birth", "DATE", "Applicant", "date", true, false, false));
    out.add(
        def("bloodGroup", "Blood Group", "DROPDOWN", "Applicant", "dropdown", true, false, false));
    out.add(def("mobile", "Mobile", "PHONE", "Applicant", "phone", true, true, true));
    out.add(def("email", "Email", "EMAIL", "Applicant", "email", true, false, false));
    // Academic
    out.add(
        def("classApplied", "Class Applied", "DROPDOWN", "Academic", "dropdown", true, true, true));
    out.add(def("classGrade", "Grade", "TEXTBOX", "Academic", "textbox", true, false, true));
    out.add(def("sectionLetter", "Section", "TEXTBOX", "Academic", "textbox", true, false, true));
    out.add(def("rollNo", "Roll Number", "TEXTBOX", "Academic", "textbox", true, false, true));
    out.add(
        def("admissionNo", "Admission No", "TEXTBOX", "Academic", "textbox", true, false, true));
    // Guardian
    out.add(def("fatherName", "Father Name", "TEXTBOX", "Guardian", "textbox", true, false, true));
    out.add(
        def(
            "guardianFullName",
            "Guardian Name",
            "TEXTBOX",
            "Guardian",
            "textbox",
            true,
            false,
            false));
    out.add(
        def("guardianRelation", "Relation", "TEXTBOX", "Guardian", "textbox", true, false, false));
    out.add(
        def("guardianMobile", "Guardian Mobile", "PHONE", "Guardian", "phone", true, false, false));
    out.add(
        def("guardianEmail", "Guardian Email", "EMAIL", "Guardian", "email", true, false, false));
    // Government IDs (optional by default)
    out.add(
        def(
            "aadhaar",
            "Aadhaar Number",
            "TEXTBOX",
            "Government IDs",
            "textbox",
            false,
            false,
            false));
    out.add(
        def("penNumber", "PEN Number", "TEXTBOX", "Government IDs", "textbox", false, false, false));
    out.add(
        def("apaarId", "APAAR ID", "TEXTBOX", "Government IDs", "textbox", false, false, false));
    out.add(
        def(
            "samagraId",
            "Samagra ID",
            "TEXTBOX",
            "Government IDs",
            "textbox",
            false,
            false,
            false));
    out.add(
        def(
            "schoolStudentId",
            "School Student ID",
            "TEXTBOX",
            "Government IDs",
            "textbox",
            false,
            false,
            false));
    // Documents checklist (AM-7) — attachment fields; documentsComplete is derived at approve/submit
    out.add(
        def(
            "studentPhoto",
            "Student Photograph",
            "IMAGE",
            "Documents",
            "image",
            true,
            true,
            false));
    out.add(
        def(
            "birthCertificate",
            "Birth Certificate",
            "ATTACHMENT",
            "Documents",
            "attachment",
            true,
            true,
            false));
    out.add(
        def(
            "aadhaarCard",
            "Aadhaar Card",
            "ATTACHMENT",
            "Documents",
            "attachment",
            true,
            false,
            false));
    out.add(
        def(
            "transferCertificate",
            "Transfer Certificate",
            "ATTACHMENT",
            "Documents",
            "attachment",
            true,
            false,
            false));
    out.add(
        def(
            "addressProof",
            "Address Proof",
            "ATTACHMENT",
            "Documents",
            "attachment",
            true,
            false,
            false));
    out.add(
        def(
            "documentsComplete",
            "Documents Complete",
            "CHECKBOX",
            "Documents",
            "checkbox",
            true,
            false,
            false));
    return out;
  }

  public static Optional<Map<String, Object>> find(String key) {
    if (key == null || key.isBlank()) {
      return Optional.empty();
    }
    String wanted = key.trim();
    return all().stream().filter(d -> wanted.equals(String.valueOf(d.get("key")))).findFirst();
  }

  public static List<Map<String, Object>> byGroup(String group) {
    if (group == null || group.isBlank()) {
      return all();
    }
    String wanted = group.trim().toLowerCase(Locale.ROOT);
    List<Map<String, Object>> out = new ArrayList<>();
    for (Map<String, Object> def : all()) {
      if (wanted.equals(String.valueOf(def.get("group")).toLowerCase(Locale.ROOT))) {
        out.add(def);
      }
    }
    return out;
  }

  private static Map<String, Object> def(
      String key,
      String label,
      String type,
      String group,
      String rendererId,
      boolean defaultEnabled,
      boolean defaultMandatory,
      boolean showInListing) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("key", key);
    m.put("label", label);
    m.put("type", type);
    m.put("group", group);
    m.put("rendererId", rendererId);
    m.put("defaultEnabled", defaultEnabled);
    m.put("defaultMandatory", defaultMandatory);
    m.put("showInListing", showInListing);
    m.put("showOnPrint", true);
    return m;
  }
}
