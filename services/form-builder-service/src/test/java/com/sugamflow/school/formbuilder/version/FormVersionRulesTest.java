package com.sugamflow.school.formbuilder.version;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class FormVersionRulesTest {

  private static Map<String, Object> form(Map<String, Object>... sections) {
    return Map.of("sections", List.of(sections));
  }

  private static Map<String, Object> section(String title, Map<String, Object>... fields) {
    return title == null
        ? Map.of("fields", List.of(fields))
        : Map.of("title", title, "fields", List.of(fields));
  }

  private static Map<String, Object> field(String key, boolean mandatory) {
    return Map.of("key", key, "label", key.toUpperCase(), "type", "TEXTBOX", "mandatory", mandatory);
  }

  @Test
  void layoutDefaultsToSingleAndRejectsUnknown() {
    assertEquals("SINGLE", FormVersionRules.normalizeLayout(null));
    assertEquals("WIZARD_STEPS", FormVersionRules.normalizeLayout("wizard_steps"));
    assertThrows(FormVersionException.class, () -> FormVersionRules.normalizeLayout("CAROUSEL"));
  }

  @Test
  void scopeBlankBecomesNull() {
    assertNull(FormVersionRules.scope("  "));
    assertEquals("b1", FormVersionRules.scope(" b1 "));
  }

  @Test
  void onlyDraftsAreEditableAndPublishableFromDraftOrArchived() {
    FormVersionRules.requireEditable("DRAFT");
    assertThrows(FormVersionException.class, () -> FormVersionRules.requireEditable("PUBLISHED"));
    FormVersionRules.requirePublishable("DRAFT");
    FormVersionRules.requirePublishable("ARCHIVED");
    assertThrows(FormVersionException.class, () -> FormVersionRules.requirePublishable("PUBLISHED"));
  }

  @Test
  void nextVersionIsMaxPlusOne() {
    assertEquals(1, FormVersionRules.nextVersion(List.of()));
    assertEquals(5, FormVersionRules.nextVersion(List.of(1, 4, 2)));
  }

  @Test
  @SuppressWarnings("unchecked")
  void validatePayloadAcceptsWellFormedForm() {
    FormVersionRules.validatePayload(form(section("Main", field("name", true), field("age", false))), "SINGLE");
  }

  @Test
  @SuppressWarnings("unchecked")
  void validatePayloadRejectsDuplicateKeysAndEmptyForms() {
    FormVersionException dup =
        assertThrows(
            FormVersionException.class,
            () ->
                FormVersionRules.validatePayload(
                    form(section("A", field("name", true)), section("B", field("name", false))), "SINGLE"));
    assertTrue(dup.details().containsKey("field:name"));
    assertThrows(FormVersionException.class, () -> FormVersionRules.validatePayload(Map.of(), "SINGLE"));
    assertThrows(FormVersionException.class, () -> FormVersionRules.validatePayload(null, "SINGLE"));
  }

  @Test
  @SuppressWarnings("unchecked")
  void tabbedAndWizardLayoutsNeedSectionTitles() {
    Map<String, Object> untitled = form(section(null, field("name", true)));
    FormVersionRules.validatePayload(untitled, "SINGLE");
    assertThrows(FormVersionException.class, () -> FormVersionRules.validatePayload(untitled, "TABS"));
    assertThrows(FormVersionException.class, () -> FormVersionRules.validatePayload(untitled, "WIZARD_STEPS"));
  }

  @Test
  @SuppressWarnings("unchecked")
  void templateColumnsFlattenFieldsAndSkipBinaryTypes() {
    Map<String, Object> photo = Map.of("key", "photo", "type", "IMAGE");
    List<Map<String, String>> columns =
        FormVersionRules.templateColumns(form(section("Main", field("name", true), photo, field("age", false))));
    assertEquals(2, columns.size());
    assertEquals("name", columns.get(0).get("key"));
    assertEquals("true", columns.get(0).get("required"));
    assertFalse(Boolean.parseBoolean(columns.get(1).get("required")));
  }
}
