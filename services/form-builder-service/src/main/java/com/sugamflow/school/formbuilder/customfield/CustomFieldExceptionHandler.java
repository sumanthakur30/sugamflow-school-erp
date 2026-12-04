package com.sugamflow.school.formbuilder.customfield;

import com.sugamflow.school.common.api.ApiResponse;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Scoped to the custom field controller so existing form endpoints keep their behaviour. */
@RestControllerAdvice(assignableTypes = CustomFieldController.class)
public class CustomFieldExceptionHandler {

  @ExceptionHandler(CustomFieldException.class)
  ResponseEntity<ApiResponse<Map<String, Object>>> handle(CustomFieldException ex) {
    Map<String, Object> data = new LinkedHashMap<>();
    data.put("code", ex.code());
    data.put("details", ex.details());
    return ResponseEntity.status(ex.status())
        .body(new ApiResponse<>(false, data, ex.getMessage()));
  }
}
