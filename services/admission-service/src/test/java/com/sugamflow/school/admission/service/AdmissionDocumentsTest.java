package com.sugamflow.school.admission.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class AdmissionDocumentsTest {

  @Test
  void mergeKeepsOfferLetterAndReplacesChecklistByFieldKey() {
    List<Map<String, Object>> existing =
        List.of(
            Map.of("type", "OFFER_LETTER", "status", "READY", "fileName", "offer.pdf"),
            checklist("birthCertificate", "old.pdf", "YmFzZQ=="));

    List<Map<String, Object>> incoming =
        List.of(checklist("birthCertificate", "new.pdf", "bmV3"));

    List<Map<String, Object>> merged = AdmissionDocuments.merge(existing, incoming);
    assertEquals(2, merged.size());
    assertEquals("OFFER_LETTER", merged.get(0).get("type"));
    Map<String, Object> birth = AdmissionDocuments.findChecklist(merged, "birthCertificate");
    assertNotNull(birth);
    assertEquals("new.pdf", birth.get("fileName"));
    assertEquals("bmV3", birth.get("contentBase64"));
  }

  @Test
  void harvestFromAnswersStoresBase64AndCompactsAnswer() {
    Map<String, Object> form = formWithAttachments();
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put(
        "studentPhoto", "data:image/png;base64,aW1n");
    answers.put("birthCertificate", "data:application/pdf;base64,cGRm");

    List<Map<String, Object>> docs = new ArrayList<>();
    AdmissionDocuments.harvestFromAnswers(form, answers, docs);

    assertEquals(2, docs.size());
    assertEquals("studentPhoto.png", answers.get("studentPhoto"));
    assertEquals("birthCertificate.pdf", answers.get("birthCertificate"));
    assertEquals("aW1n", AdmissionDocuments.findChecklist(docs, "studentPhoto").get("contentBase64"));
    assertEquals("cGRm", AdmissionDocuments.findChecklist(docs, "birthCertificate").get("contentBase64"));
  }

  @Test
  void harvestDoesNotWipeExistingContentOnFileNameMarker() {
    Map<String, Object> form = formWithAttachments();
    List<Map<String, Object>> docs =
        new ArrayList<>(List.of(checklist("birthCertificate", "kept.pdf", "c3RheQ==")));
    Map<String, Object> answers = new LinkedHashMap<>();
    answers.put("birthCertificate", "kept.pdf");

    AdmissionDocuments.harvestFromAnswers(form, answers, docs);

    assertEquals(1, docs.size());
    assertEquals("c3RheQ==", docs.get(0).get("contentBase64"));
    assertEquals("kept.pdf", answers.get("birthCertificate"));
  }

  @Test
  void missingRequiredAndSyncDocumentsComplete() {
    Map<String, Object> form = formWithAttachments();
    List<Map<String, Object>> docs = new ArrayList<>();
    List<String> missing = AdmissionDocuments.missingRequired(form, docs);
    assertTrue(missing.contains("Birth Certificate"));
    assertTrue(missing.contains("Student Photograph"));

    docs.add(checklist("studentPhoto", "p.png", "aQ=="));
    docs.add(checklist("birthCertificate", "b.pdf", "Yg=="));
    assertTrue(AdmissionDocuments.missingRequired(form, docs).isEmpty());

    Map<String, Object> answers = new LinkedHashMap<>();
    AdmissionDocuments.syncDocumentsComplete(form, answers, docs);
    assertEquals(true, answers.get("documentsComplete"));
  }

  @Test
  void paperAttachStillWorksViaMerge() {
    List<Map<String, Object>> merged =
        AdmissionDocuments.merge(
            List.of(Map.of("type", "OFFER_LETTER", "fileName", "offer.pdf")),
            List.of(Map.of("fileName", "scan.txt", "mediaType", "text/plain")));
    assertEquals(2, merged.size());
    assertEquals(AdmissionDocuments.TYPE_PAPER, merged.get(1).get("type"));
    assertEquals("scan.txt", merged.get(1).get("fileName"));
  }

  @Test
  void checklistSummaryOmitsBase64() {
    List<Map<String, Object>> summary =
        AdmissionDocuments.checklistSummary(
            List.of(checklist("aadhaarCard", "a.pdf", "YWFh")));
    assertEquals(1, summary.size());
    assertFalse(summary.get(0).containsKey("contentBase64"));
    assertEquals(true, summary.get(0).get("hasContent"));
  }

  private static Map<String, Object> checklist(String fieldKey, String fileName, String b64) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("type", AdmissionDocuments.TYPE_CHECKLIST);
    m.put("fieldKey", fieldKey);
    m.put("fileName", fileName);
    m.put("contentBase64", b64);
    return m;
  }

  private static Map<String, Object> formWithAttachments() {
    return Map.of(
        "sections",
        List.of(
            Map.of(
                "id",
                "documents",
                "fields",
                List.of(
                    Map.of(
                        "key",
                        "studentPhoto",
                        "label",
                        "Student Photograph",
                        "type",
                        "IMAGE",
                        "mandatory",
                        true,
                        "enabled",
                        true),
                    Map.of(
                        "key",
                        "birthCertificate",
                        "label",
                        "Birth Certificate",
                        "type",
                        "ATTACHMENT",
                        "mandatory",
                        true,
                        "enabled",
                        true),
                    Map.of(
                        "key",
                        "aadhaarCard",
                        "label",
                        "Aadhaar Card",
                        "type",
                        "ATTACHMENT",
                        "mandatory",
                        false,
                        "enabled",
                        true)))));
  }
}
