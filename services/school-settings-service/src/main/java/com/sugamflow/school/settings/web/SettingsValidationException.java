package com.sugamflow.school.settings.web;

import java.util.List;

public class SettingsValidationException extends RuntimeException {

  private final List<String> problems;

  public SettingsValidationException(List<String> problems) {
    super(String.join("; ", problems));
    this.problems = List.copyOf(problems);
  }

  public List<String> problems() {
    return problems;
  }
}
