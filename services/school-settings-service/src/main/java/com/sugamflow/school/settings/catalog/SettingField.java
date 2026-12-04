package com.sugamflow.school.settings.catalog;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * One typed, admin-editable key inside a module's settings document. Keys that are not listed here
 * stay in the document untouched and are never rejected, so older rows keep saving.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record SettingField(
    String moduleKey,
    String key,
    String label,
    Type type,
    String description,
    String group,
    Object defaultValue,
    Double min,
    Double max,
    Integer maxLength,
    String pattern,
    List<String> options) {

  public enum Type {
    BOOLEAN,
    NUMBER,
    TEXT,
    CHOICE,
    LIST
  }

  public static SettingField bool(
      String module, String key, String label, String group, boolean defaultValue, String description) {
    return new SettingField(
        module, key, label, Type.BOOLEAN, description, group, defaultValue, null, null, null, null, null);
  }

  public static SettingField number(
      String module,
      String key,
      String label,
      String group,
      Number defaultValue,
      double min,
      double max,
      String description) {
    return new SettingField(
        module, key, label, Type.NUMBER, description, group, defaultValue, min, max, null, null, null);
  }

  /** A number that must be one of {@code allowed}; shown as a select. */
  public static SettingField numberChoice(
      String module,
      String key,
      String label,
      String group,
      int defaultValue,
      List<Integer> allowed,
      String description) {
    return new SettingField(
        module,
        key,
        label,
        Type.NUMBER,
        description,
        group,
        defaultValue,
        null,
        null,
        null,
        null,
        allowed.stream().map(String::valueOf).toList());
  }

  public static SettingField text(
      String module,
      String key,
      String label,
      String group,
      String defaultValue,
      int maxLength,
      String pattern,
      String description) {
    return new SettingField(
        module, key, label, Type.TEXT, description, group, defaultValue, null, null, maxLength, pattern, null);
  }

  public static SettingField choice(
      String module,
      String key,
      String label,
      String group,
      String defaultValue,
      List<String> options,
      String description) {
    return new SettingField(
        module, key, label, Type.CHOICE, description, group, defaultValue, null, null, null, null, options);
  }

  /** {@code options} are suggestions only; any list of strings is accepted. */
  public static SettingField list(
      String module,
      String key,
      String label,
      String group,
      List<String> defaultValue,
      List<String> options,
      String description) {
    return new SettingField(
        module, key, label, Type.LIST, description, group, defaultValue, null, null, null, null, options);
  }
}
