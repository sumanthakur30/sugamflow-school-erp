package com.sugamflow.school.admission.service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * AM-7 — configurable document checklist on {@code admission_form}.
 *
 * <p>Stores clerk uploads as JSONB metadata (+ optional {@code contentBase64}) on {@code
 * application.documents}, reusing the offer-letter pattern. Does not introduce a second file store.
 */
public final class AdmissionDocuments {

  public static final String TYPE_CHECKLIST = "CHECKLIST_DOC";
  public static final String TYPE_PAPER = AdmissionPaper.TYPE;

  private AdmissionDocuments() {}

  /**
   * Merge incoming clerk uploads with existing system docs (offer letter / enrollment). Checklist
   * entries keyed by {@code fieldKey} replace prior uploads for that key. Admission papers replace
   * prior papers. Payload without {@code fieldKey} is treated as an admission paper when it has a
   * fileName (backward compatible with AM paper attach).
   */
  @SuppressWarnings("unchecked")
  public static List<Map<String, Object>> merge(
      List<Map<String, Object>> existing, List<Map<String, Object>> incoming) {
    List<Map<String, Object>> kept = new ArrayList<>();
    if (existing != null) {
      for (Map<String, Object> doc : existing) {
        if (doc == null) {
          continue;
        }
        String type = text(doc.get("type"));
        if (TYPE_CHECKLIST.equals(type) || TYPE_PAPER.equals(type)) {
          continue;
        }
        kept.add(doc);
      }
    }

    Map<String, Map<String, Object>> checklistByKey = new LinkedHashMap<>();
    List<Map<String, Object>> papers = new ArrayList<>();

    // Preserve prior checklist/paper when incoming omits them (partial update).
    if (existing != null) {
      for (Map<String, Object> doc : existing) {
        if (doc == null) {
          continue;
        }
        String type = text(doc.get("type"));
        if (TYPE_CHECKLIST.equals(type)) {
          String key = text(doc.get("fieldKey"));
          if (key != null) {
            checklistByKey.put(key, new LinkedHashMap<>(doc));
          }
        } else if (TYPE_PAPER.equals(type)) {
          papers.add(new LinkedHashMap<>(doc));
        }
      }
    }

    boolean replacePapers = false;
    if (incoming != null) {
      for (Map<String, Object> raw : incoming) {
        if (raw == null) {
          continue;
        }
        String fieldKey = text(raw.get("fieldKey"));
        String type = text(raw.get("type"));
        if (fieldKey != null || TYPE_CHECKLIST.equals(type)) {
          Map<String, Object> item = toChecklistDoc(raw, fieldKey);
          if (item != null) {
            checklistByKey.put(String.valueOf(item.get("fieldKey")), item);
          }
          continue;
        }
        if (TYPE_PAPER.equals(type) || text(raw.get("fileName")) != null) {
          if (!replacePapers) {
            papers.clear();
            replacePapers = true;
          }
          Map<String, Object> paper = toPaperDoc(raw);
          if (paper != null) {
            papers.add(paper);
          }
        }
      }
    }

    kept.addAll(checklistByKey.values());
    kept.addAll(papers);
    return kept;
  }

  /**
   * Pull IMAGE / ATTACHMENT / SIGNATURE answers into checklist documents and rewrite answers to a
   * compact fileName (or "uploaded") marker so JSONB answers stay small.
   *
   * <p>Plain fileName markers (from a prior harvest) do not wipe an existing checklist entry that
   * already has {@code contentBase64}.
   */
  @SuppressWarnings("unchecked")
  public static void harvestFromAnswers(
      Map<String, Object> form,
      Map<String, Object> answers,
      List<Map<String, Object>> documents) {
    if (answers == null || documents == null) {
      return;
    }
    for (Map<String, Object> field : attachmentFields(form)) {
      String key = String.valueOf(field.get("key"));
      Object value = answers.get(key);
      if (value == null) {
        continue;
      }
      boolean hasNewContent = answerCarriesContent(value);
      Map<String, Object> existing = findChecklist(documents, key);
      if (!hasNewContent && existing != null) {
        // Keep stored bytes; refresh answer marker from existing metadata.
        answers.put(key, String.valueOf(existing.getOrDefault("fileName", "uploaded")));
        continue;
      }
      Map<String, Object> harvested = fromAnswerValue(key, field, value);
      if (harvested == null) {
        continue;
      }
      if (!hasNewContent
          && harvested.get("contentBase64") == null
          && existing != null
          && existing.get("contentBase64") != null) {
        answers.put(key, String.valueOf(existing.getOrDefault("fileName", "uploaded")));
        continue;
      }
      documents.removeIf(
          d ->
              d != null
                  && TYPE_CHECKLIST.equals(text(d.get("type")))
                  && key.equals(text(d.get("fieldKey"))));
      documents.add(harvested);
      answers.put(key, String.valueOf(harvested.getOrDefault("fileName", "uploaded")));
    }
  }

  private static boolean answerCarriesContent(Object value) {
    if (value instanceof Map<?, ?> map) {
      Object b64 = map.get("contentBase64");
      if (b64 != null && !String.valueOf(b64).isBlank()) {
        return true;
      }
      Object dataUrl = map.get("dataUrl");
      if (dataUrl != null && String.valueOf(dataUrl).startsWith("data:")) {
        return true;
      }
      Object nested = map.get("value");
      return nested != null && String.valueOf(nested).startsWith("data:");
    }
    String text = String.valueOf(value).trim();
    return text.startsWith("data:") && text.contains(";base64,");
  }

  /** Labels of enabled+mandatory attachment fields that lack a stored checklist document. */
  public static List<String> missingRequired(
      Map<String, Object> form, List<Map<String, Object>> documents) {
    List<String> missing = new ArrayList<>();
    Set<String> present = presentFieldKeys(documents);
    for (Map<String, Object> field : attachmentFields(form)) {
      if (Boolean.FALSE.equals(field.get("enabled"))) {
        continue;
      }
      boolean mandatory =
          Boolean.TRUE.equals(field.get("mandatory")) || Boolean.TRUE.equals(field.get("required"));
      if (!mandatory) {
        continue;
      }
      String key = String.valueOf(field.get("key"));
      if (!present.contains(key)) {
        String label = text(field.get("label"));
        missing.add(label != null ? label : key);
      }
    }
    return missing;
  }

  public static boolean isComplete(Map<String, Object> form, List<Map<String, Object>> documents) {
    return missingRequired(form, documents).isEmpty();
  }

  /**
   * When the form exposes attachment checklist fields, derive {@code documentsComplete} from stored
   * uploads so clerks do not need a separate checkbox tick after uploading required docs.
   */
  public static void syncDocumentsComplete(
      Map<String, Object> form,
      Map<String, Object> answers,
      List<Map<String, Object>> documents) {
    if (answers == null) {
      return;
    }
    List<Map<String, Object>> attachments = attachmentFields(form);
    if (attachments.isEmpty()) {
      return;
    }
    answers.put("documentsComplete", isComplete(form, documents));
  }

  public static Map<String, Object> findChecklist(
      List<Map<String, Object>> documents, String fieldKey) {
    if (documents == null || fieldKey == null || fieldKey.isBlank()) {
      return null;
    }
    for (Map<String, Object> doc : documents) {
      if (doc == null) {
        continue;
      }
      if (TYPE_CHECKLIST.equals(text(doc.get("type")))
          && fieldKey.equals(text(doc.get("fieldKey")))) {
        return doc;
      }
    }
    return null;
  }

  public static List<Map<String, Object>> checklistSummary(List<Map<String, Object>> documents) {
    List<Map<String, Object>> out = new ArrayList<>();
    if (documents == null) {
      return out;
    }
    for (Map<String, Object> doc : documents) {
      if (doc == null || !TYPE_CHECKLIST.equals(text(doc.get("type")))) {
        continue;
      }
      Map<String, Object> slim = new LinkedHashMap<>();
      slim.put("type", TYPE_CHECKLIST);
      slim.put("fieldKey", doc.get("fieldKey"));
      slim.put("fileName", doc.get("fileName"));
      slim.put("mediaType", doc.get("mediaType"));
      slim.put("byteLength", doc.get("byteLength"));
      slim.put("uploadedAt", doc.get("uploadedAt"));
      slim.put("hasContent", doc.get("contentBase64") != null && !String.valueOf(doc.get("contentBase64")).isBlank());
      out.add(slim);
    }
    return out;
  }

  @SuppressWarnings("unchecked")
  static List<Map<String, Object>> attachmentFields(Map<String, Object> form) {
    List<Map<String, Object>> out = new ArrayList<>();
    if (form == null) {
      return out;
    }
    Object sectionsObj = form.get("sections");
    if (!(sectionsObj instanceof List<?> sections)) {
      return out;
    }
    for (Object sectionObj : sections) {
      if (!(sectionObj instanceof Map<?, ?>)) {
        continue;
      }
      Map<String, Object> section = (Map<String, Object>) sectionObj;
      Object fieldsObj = section.get("fields");
      if (!(fieldsObj instanceof List<?> fields)) {
        continue;
      }
      for (Object fieldObj : fields) {
        if (!(fieldObj instanceof Map<?, ?>)) {
          continue;
        }
        Map<String, Object> field = (Map<String, Object>) fieldObj;
        String key = text(field.get("key"));
        if (key == null) {
          continue;
        }
        String type =
            String.valueOf(field.getOrDefault("type", "TEXTBOX"))
                .trim()
                .toUpperCase(Locale.ROOT)
                .replace('-', '_');
        if ("ATTACHMENT".equals(type) || "IMAGE".equals(type) || "SIGNATURE".equals(type)) {
          out.add(field);
        }
      }
    }
    return out;
  }

  private static Set<String> presentFieldKeys(List<Map<String, Object>> documents) {
    Set<String> keys = new LinkedHashSet<>();
    if (documents == null) {
      return keys;
    }
    for (Map<String, Object> doc : documents) {
      if (doc == null || !TYPE_CHECKLIST.equals(text(doc.get("type")))) {
        continue;
      }
      String key = text(doc.get("fieldKey"));
      if (key == null) {
        continue;
      }
      // Require stored bytes — fileName-only markers (e.g. public "PENDING") do not satisfy approve.
      boolean hasContent =
          doc.get("contentBase64") != null && !String.valueOf(doc.get("contentBase64")).isBlank();
      if (hasContent) {
        keys.add(key);
      }
    }
    return keys;
  }

  private static Map<String, Object> toChecklistDoc(Map<String, Object> raw, String fieldKeyHint) {
    String fieldKey = fieldKeyHint != null ? fieldKeyHint : text(raw.get("fieldKey"));
    if (fieldKey == null) {
      return null;
    }
    String fileName = text(raw.get("fileName"));
    String contentBase64 = extractBase64(raw.get("contentBase64"), raw.get("dataUrl"), raw.get("value"));
    if (fileName == null && contentBase64 == null) {
      return null;
    }
    if (fileName == null) {
      fileName = guessFileName(fieldKey, text(raw.get("mediaType")));
    }
    Map<String, Object> item = new LinkedHashMap<>();
    item.put("type", TYPE_CHECKLIST);
    item.put("fieldKey", fieldKey);
    item.put("fileName", fileName);
    String mediaType = text(raw.get("mediaType"));
    if (mediaType == null && contentBase64 != null) {
      mediaType = mediaTypeFromDataUrl(String.valueOf(raw.getOrDefault("dataUrl", raw.get("value"))));
    }
    if (mediaType != null) {
      item.put("mediaType", mediaType);
    }
    if (contentBase64 != null) {
      item.put("contentBase64", contentBase64);
      item.put("byteLength", approxDecodedLength(contentBase64));
    } else if (raw.get("byteLength") != null) {
      item.put("byteLength", raw.get("byteLength"));
    }
    Object uploadedAt = raw.get("uploadedAt");
    item.put("uploadedAt", uploadedAt != null ? String.valueOf(uploadedAt) : Instant.now().toString());
    item.put("downloadPath", null); // filled by service when application id known
    return item;
  }

  private static Map<String, Object> toPaperDoc(Map<String, Object> raw) {
    String fileName = text(raw.get("fileName"));
    if (fileName == null) {
      return null;
    }
    Map<String, Object> paper = new LinkedHashMap<>();
    paper.put("type", TYPE_PAPER);
    paper.put("fileName", fileName);
    String mediaType = text(raw.get("mediaType"));
    if (mediaType != null) {
      paper.put("mediaType", mediaType);
    }
    String contentBase64 = extractBase64(raw.get("contentBase64"), raw.get("dataUrl"), null);
    if (contentBase64 != null) {
      paper.put("contentBase64", contentBase64);
      paper.put("byteLength", approxDecodedLength(contentBase64));
    }
    paper.put("uploadedAt", Instant.now().toString());
    return paper;
  }

  private static Map<String, Object> fromAnswerValue(
      String fieldKey, Map<String, Object> field, Object value) {
    if (value instanceof Map<?, ?> map) {
      @SuppressWarnings("unchecked")
      Map<String, Object> asMap = (Map<String, Object>) map;
      Map<String, Object> withKey = new LinkedHashMap<>(asMap);
      withKey.putIfAbsent("fieldKey", fieldKey);
      return toChecklistDoc(withKey, fieldKey);
    }
    String text = String.valueOf(value).trim();
    if (text.isEmpty() || "null".equalsIgnoreCase(text)) {
      return null;
    }
    if (text.startsWith("data:") && text.contains(";base64,")) {
      Map<String, Object> raw = new LinkedHashMap<>();
      raw.put("fieldKey", fieldKey);
      raw.put("dataUrl", text);
      raw.put("mediaType", mediaTypeFromDataUrl(text));
      raw.put("fileName", guessFileName(fieldKey, mediaTypeFromDataUrl(text)));
      raw.put("contentBase64", text.substring(text.indexOf(";base64,") + 8));
      return toChecklistDoc(raw, fieldKey);
    }
    // Plain fileName marker from a prior harvest — keep metadata if already in documents; else record name-only.
    Map<String, Object> raw = new LinkedHashMap<>();
    raw.put("fieldKey", fieldKey);
    raw.put("fileName", text);
    String type =
        String.valueOf(field.getOrDefault("type", "ATTACHMENT"))
            .trim()
            .toUpperCase(Locale.ROOT);
    if ("IMAGE".equals(type) || "SIGNATURE".equals(type)) {
      raw.put("mediaType", "image/*");
    }
    return toChecklistDoc(raw, fieldKey);
  }

  private static String extractBase64(Object contentBase64, Object dataUrl, Object value) {
    if (contentBase64 != null) {
      String s = String.valueOf(contentBase64).trim();
      if (!s.isEmpty() && !s.startsWith("data:")) {
        return s;
      }
      if (s.startsWith("data:") && s.contains(";base64,")) {
        return s.substring(s.indexOf(";base64,") + 8);
      }
    }
    for (Object candidate : new Object[] {dataUrl, value}) {
      if (candidate == null) {
        continue;
      }
      String s = String.valueOf(candidate).trim();
      if (s.startsWith("data:") && s.contains(";base64,")) {
        return s.substring(s.indexOf(";base64,") + 8);
      }
    }
    return null;
  }

  private static String mediaTypeFromDataUrl(String dataUrl) {
    if (dataUrl == null || !dataUrl.startsWith("data:")) {
      return null;
    }
    int semi = dataUrl.indexOf(';');
    if (semi <= 5) {
      return null;
    }
    return dataUrl.substring(5, semi);
  }

  private static String guessFileName(String fieldKey, String mediaType) {
    String ext = ".bin";
    if (mediaType != null) {
      String mt = mediaType.toLowerCase(Locale.ROOT);
      if (mt.contains("pdf")) {
        ext = ".pdf";
      } else if (mt.contains("png")) {
        ext = ".png";
      } else if (mt.contains("jpeg") || mt.contains("jpg")) {
        ext = ".jpg";
      } else if (mt.contains("webp")) {
        ext = ".webp";
      } else if (mt.startsWith("image/")) {
        ext = ".img";
      }
    }
    return fieldKey + ext;
  }

  private static int approxDecodedLength(String base64) {
    if (base64 == null || base64.isEmpty()) {
      return 0;
    }
    int padding = 0;
    if (base64.endsWith("==")) {
      padding = 2;
    } else if (base64.endsWith("=")) {
      padding = 1;
    }
    return Math.max(0, (base64.length() * 3) / 4 - padding);
  }

  private static String text(Object value) {
    if (value == null) {
      return null;
    }
    String text = String.valueOf(value).trim();
    return text.isEmpty() || "null".equalsIgnoreCase(text) ? null : text;
  }
}
