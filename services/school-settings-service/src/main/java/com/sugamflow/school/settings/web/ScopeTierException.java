package com.sugamflow.school.settings.web;

/** A bad or unusable {@code tier} on the S7 tier-aware endpoints. */
public class ScopeTierException extends RuntimeException {
  public ScopeTierException(String message) {
    super(message);
  }
}
