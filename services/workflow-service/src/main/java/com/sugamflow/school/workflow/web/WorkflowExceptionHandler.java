package com.sugamflow.school.workflow.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.workflow.service.WorkflowException;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class WorkflowExceptionHandler {

  @ExceptionHandler(WorkflowException.class)
  public ResponseEntity<ApiResponse<Map<String, String>>> handle(WorkflowException ex) {
    HttpStatus status =
        switch (ex.getCode()) {
          case "FORBIDDEN" -> HttpStatus.FORBIDDEN;
          case "NOT_FOUND" -> HttpStatus.NOT_FOUND;
          case "CONFLICT", "TERMINAL", "INVALID_STATE" -> HttpStatus.CONFLICT;
          default -> HttpStatus.BAD_REQUEST;
        };
    return ResponseEntity.status(status)
        .body(new ApiResponse<>(false, Map.of("code", ex.getCode()), ex.getMessage()));
  }
}
