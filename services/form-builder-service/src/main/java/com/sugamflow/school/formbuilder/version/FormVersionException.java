package com.sugamflow.school.formbuilder.version;

import java.util.Map;
import org.springframework.http.HttpStatus;

public class FormVersionException extends RuntimeException {

  private final HttpStatus status;
  private final String code;
  private final Map<String, String> details;

  public FormVersionException(HttpStatus status, String code, String message) {
    this(status, code, message, Map.of());
  }

  public FormVersionException(
      HttpStatus status, String code, String message, Map<String, String> details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }

  public HttpStatus status() { return status; }
  public String code() { return code; }
  public Map<String, String> details() { return details; }
}
