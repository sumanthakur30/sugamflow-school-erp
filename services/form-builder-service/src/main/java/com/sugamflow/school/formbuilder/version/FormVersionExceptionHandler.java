package com.sugamflow.school.formbuilder.version;

import com.sugamflow.school.common.api.ApiResponse;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Scoped to the version controller so existing form endpoints keep their behaviour. */
@RestControllerAdvice(assignableTypes = FormVersionController.class)
public class FormVersionExceptionHandler {

  @ExceptionHandler(FormVersionException.class)
  ResponseEntity<ApiResponse<Map<String, Object>>> handle(FormVersionException ex) {
    Map<String, Object> data = new LinkedHashMap<>();
    data.put("code", ex.code());
    data.put("details", ex.details());
    return ResponseEntity.status(ex.status()).body(new ApiResponse<>(false, data, ex.getMessage()));
  }
}
