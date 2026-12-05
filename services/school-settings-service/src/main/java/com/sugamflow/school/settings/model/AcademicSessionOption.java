package com.sugamflow.school.settings.model;

/** Compact academic-year row for the top-bar session switcher. */
public class AcademicSessionOption {

  private String key;
  private String label;
  private boolean current;

  public AcademicSessionOption() {}

  public AcademicSessionOption(String key, String label, boolean current) {
    this.key = key;
    this.label = label;
    this.current = current;
  }

  public String getKey() {
    return key;
  }

  public void setKey(String key) {
    this.key = key;
  }

  public String getLabel() {
    return label;
  }

  public void setLabel(String label) {
    this.label = label;
  }

  public boolean isCurrent() {
    return current;
  }

  public void setCurrent(boolean current) {
    this.current = current;
  }
}
