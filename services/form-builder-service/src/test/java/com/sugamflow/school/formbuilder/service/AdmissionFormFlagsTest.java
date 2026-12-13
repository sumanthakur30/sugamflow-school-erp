package com.sugamflow.school.formbuilder.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.sugamflow.school.formbuilder.persistence.entity.FormDefinitionEntity;
import com.sugamflow.school.formbuilder.persistence.repo.FormDefinitionRepository;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/** AM-2 — additive enabled / showInListing / showOnPrint on admission_form seed. */
class AdmissionFormFlagsTest {

  @Test
  void admissionSeedCarriesDisplayFlagsAndListColumns() {
    List<FormDefinitionEntity> saved = new ArrayList<>();
    FormDefinitionRepository repo = mock(FormDefinitionRepository.class);
    when(repo.findByOrganizationIdIsNullAndFormKey(anyString())).thenReturn(Optional.empty());
    when(repo.save(any(FormDefinitionEntity.class)))
        .thenAnswer(
            inv -> {
              FormDefinitionEntity row = inv.getArgument(0);
              saved.add(row);
              return row;
            });

    new FormDefinitionService(repo).ensureDefaults();

    FormDefinitionEntity admission =
        saved.stream().filter(e -> "admission_form".equals(e.getFormKey())).findFirst().orElseThrow();
    Map<String, Object> payload = admission.getPayload();
    assertTrue(payload.containsKey("listColumns"));

    Map<String, Object> fullName = fieldByKey(payload, "fullName");
    assertEquals(true, fullName.get("enabled"));
    assertEquals(true, fullName.get("showInListing"));
    assertEquals(true, fullName.get("showOnPrint"));

    Map<String, Object> email = fieldByKey(payload, "email");
    assertEquals(true, email.get("enabled"));
    assertEquals(false, email.get("showInListing"));

    Map<String, Object> father = fieldByKey(payload, "fatherName");
    assertEquals(true, father.get("enabled"));
    assertEquals(true, father.get("showInListing"));

    Map<String, Object> blood = fieldByKey(payload, "bloodGroup");
    assertEquals("DROPDOWN", blood.get("type"));
    assertEquals(true, blood.get("enabled"));
    assertEquals(false, blood.get("showInListing"));
    assertEquals(
        List.of("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"), blood.get("options"));

    // AM-7 document checklist seed
    Map<String, Object> birth = fieldByKey(payload, "birthCertificate");
    assertEquals("ATTACHMENT", birth.get("type"));
    assertEquals(true, birth.get("mandatory"));
    Map<String, Object> photo = fieldByKey(payload, "studentPhoto");
    assertEquals("IMAGE", photo.get("type"));
  }

  @Test
  void enricherBackfillsMissingFlagsOnExistingAdmissionForm() {
    Map<String, Object> legacyField = new LinkedHashMap<>();
    legacyField.put("key", "fullName");
    legacyField.put("label", "Full Name");
    legacyField.put("type", "TEXTBOX");
    legacyField.put("mandatory", true);

    Map<String, Object> section = new LinkedHashMap<>();
    section.put("id", "applicant");
    section.put("title", "Applicant");
    section.put("repeatable", false);
    section.put("fields", new ArrayList<>(List.of(legacyField)));

    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("formKey", "admission_form");
    payload.put("title", "Admission Application");
    payload.put("sections", new ArrayList<>(List.of(section)));
    payload.put("validationRules", List.of());
    payload.put("conditionalVisibility", List.of());
    // Mark as already enriched enough to skip full rebuild, but missing age etc triggers rebuild —
    // include keys the enricher checks so it takes the additive path.
    Map<String, Object> age = new LinkedHashMap<>();
    age.put("key", "age");
    age.put("label", "Age");
    age.put("type", "NUMBER");
    age.put("mandatory", true);
    Map<String, Object> docs = new LinkedHashMap<>();
    docs.put("key", "documentsComplete");
    docs.put("label", "Documents Complete");
    docs.put("type", "CHECKBOX");
    docs.put("mandatory", true);
    Map<String, Object> guardian = new LinkedHashMap<>();
    guardian.put("key", "guardianFullName");
    guardian.put("label", "Guardian");
    guardian.put("type", "TEXTBOX");
    guardian.put("mandatory", false);
    @SuppressWarnings("unchecked")
    List<Object> fields = (List<Object>) section.get("fields");
    fields.add(age);
    fields.add(docs);

    Map<String, Object> guardianSection = new LinkedHashMap<>();
    guardianSection.put("id", "guardian");
    guardianSection.put("title", "Parent / Guardian");
    guardianSection.put("repeatable", false);
    guardianSection.put("fields", new ArrayList<>(List.of(guardian)));
    @SuppressWarnings("unchecked")
    List<Object> sections = (List<Object>) payload.get("sections");
    sections.add(guardianSection);

    FormDefinitionEntity existing = new FormDefinitionEntity();
    existing.setOrganizationId(null);
    existing.setFormKey("admission_form");
    existing.setPayload(payload);

    FormDefinitionRepository repo = mock(FormDefinitionRepository.class);
    when(repo.findByOrganizationIdIsNullAndFormKey("admission_form")).thenReturn(Optional.of(existing));
    when(repo.findByOrganizationIdIsNullAndFormKey(anyString()))
        .thenAnswer(
            inv -> {
              String key = inv.getArgument(0);
              return "admission_form".equals(key) ? Optional.of(existing) : Optional.empty();
            });
    when(repo.save(any(FormDefinitionEntity.class))).thenAnswer(inv -> inv.getArgument(0));
    when(repo.findAll()).thenReturn(List.of(existing));
    when(repo.findVisible(anyString())).thenReturn(List.of(existing));

    new FormDefinitionService(repo).ensureDefaults();

    Map<String, Object> fullName = fieldByKey(existing.getPayload(), "fullName");
    assertEquals(true, fullName.get("enabled"));
    assertTrue(fullName.containsKey("showInListing"));
    assertEquals(true, fullName.get("showOnPrint"));
    assertTrue(fieldByKey(existing.getPayload(), "fatherName").containsKey("enabled"));
    assertTrue(fieldByKey(existing.getPayload(), "admissionNo").containsKey("enabled"));
    Map<String, Object> blood = fieldByKey(existing.getPayload(), "bloodGroup");
    assertEquals("DROPDOWN", blood.get("type"));
    assertEquals(
        List.of("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"), blood.get("options"));
    // AM-5: missing listColumns derived from showInListing after flag backfill.
    Object listColumns = existing.getPayload().get("listColumns");
    assertTrue(listColumns instanceof List<?> cols && !cols.isEmpty());
    assertTrue(((List<?>) listColumns).contains("fullName"));
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> fieldByKey(Map<String, Object> form, String key) {
    List<Object> sections = (List<Object>) form.get("sections");
    for (Object sectionObj : sections) {
      Map<String, Object> section = (Map<String, Object>) sectionObj;
      List<Object> fields = (List<Object>) section.get("fields");
      for (Object fieldObj : fields) {
        Map<String, Object> field = (Map<String, Object>) fieldObj;
        if (key.equals(String.valueOf(field.get("key")))) {
          return field;
        }
      }
    }
    throw new AssertionError("Missing field " + key);
  }
}
