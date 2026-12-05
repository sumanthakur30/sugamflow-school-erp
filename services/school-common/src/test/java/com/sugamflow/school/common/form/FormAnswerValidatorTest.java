package com.sugamflow.school.common.form;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sugamflow.school.common.customfield.CustomFieldSpec;
import com.sugamflow.school.common.customfield.CustomFieldType;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class FormAnswerValidatorTest {

  @Test
  void rejectsInvalidEmailPhoneNumberDate() {
    Map<String, Object> form =
        Map.of(
            "sections",
            List.of(
                Map.of(
                    "fields",
                    List.of(
                        Map.of("key", "email", "label", "Email", "type", "EMAIL", "mandatory", false),
                        Map.of("key", "mobile", "label", "Mobile", "type", "PHONE", "mandatory", false),
                        Map.of("key", "age", "label", "Age", "type", "NUMBER", "mandatory", false),
                        Map.of(
                            "key", "dateOfBirth", "label", "DOB", "type", "DATE", "mandatory", false)))));

    FormAnswerValidator.Result bad =
        FormAnswerValidator.validate(
            form,
            Map.of(
                "email", "not-an-email",
                "mobile", "12",
                "age", "x",
                "dateOfBirth", "31-12-2020"));
    assertFalse(bad.ok());
    assertTrue(bad.errors().containsKey("email"));
    assertTrue(bad.errors().containsKey("mobile"));
    assertTrue(bad.errors().containsKey("age"));
    assertTrue(bad.errors().containsKey("dateOfBirth"));

    FormAnswerValidator.Result good =
        FormAnswerValidator.validate(
            form,
            Map.of(
                "email", "a@b.in",
                "mobile", "9876543210",
                "age", 8,
                "dateOfBirth", "2018-05-01"));
    assertTrue(good.ok());
  }

  @Test
  void skipsDisabledAndHiddenFields() {
    Map<String, Object> form =
        Map.of(
            "sections",
            List.of(
                Map.of(
                    "fields",
                    List.of(
                        Map.of(
                            "key",
                            "email",
                            "label",
                            "Email",
                            "type",
                            "EMAIL",
                            "mandatory",
                            true,
                            "enabled",
                            false),
                        Map.of(
                            "key",
                            "guardianEmail",
                            "label",
                            "Guardian Email",
                            "type",
                            "EMAIL",
                            "mandatory",
                            true,
                            "visibleWhenKey",
                            "hasGuardian",
                            "visibleWhenValues",
                            List.of("yes")),
                        Map.of(
                            "key",
                            "fullName",
                            "label",
                            "Full Name",
                            "type",
                            "TEXTBOX",
                            "mandatory",
                            true)))));

    FormAnswerValidator.Result result =
        FormAnswerValidator.validate(form, Map.of("fullName", "Asha", "hasGuardian", "no"));
    assertTrue(result.ok(), result.errors()::toString);
  }

  @Test
  void validatesCustomFieldsWhenSpecsPresent() {
    Map<String, Object> form =
        Map.of(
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
                            "type",
                            "TEXTBOX",
                            "mandatory",
                            true)))));
    CustomFieldSpec phone =
        new CustomFieldSpec(
            "alt_phone",
            "Alt phone",
            CustomFieldType.PHONE,
            false,
            List.of(),
            false,
            false,
            false,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            0);

    FormAnswerValidator.Result bad =
        FormAnswerValidator.validate(
            form,
            Map.of("fullName", "Asha", "cf_alt_phone", "12"),
            List.of(phone),
            null);
    assertFalse(bad.ok());
    assertTrue(bad.errors().containsKey("cf_alt_phone"));

    FormAnswerValidator.Result good =
        FormAnswerValidator.validate(
            form,
            Map.of("fullName", "Asha", "cf_alt_phone", "9876543210"),
            List.of(phone),
            null);
    assertTrue(good.ok());
  }

  @Test
  void resolveFormVersionPrefersBodyThenForm() {
    assertEquals(3, FormAnswerValidator.resolveFormVersion(Map.of("formVersion", 3), Map.of("version", 1)));
    assertEquals(2, FormAnswerValidator.resolveFormVersion(Map.of(), Map.of("version", 2)));
    assertNull(FormAnswerValidator.resolveFormVersion(Map.of(), Map.of()));
  }
}
