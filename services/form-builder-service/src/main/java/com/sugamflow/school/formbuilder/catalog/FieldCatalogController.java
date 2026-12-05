package com.sugamflow.school.formbuilder.catalog;

import com.sugamflow.school.common.api.ApiResponse;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * Thin read API for the platform core field catalog (AM-1 / D10). Lives under {@code
 * /api/forms/field-catalog} so it never shadows {@code GET /api/forms/{formKey}}.
 */
@RestController
@RequestMapping("/api/forms/field-catalog")
public class FieldCatalogController {

  @GetMapping
  public ApiResponse<List<Map<String, Object>>> list(
      @RequestParam(value = "group", required = false) String group) {
    return ApiResponse.ok(CoreFieldCatalog.byGroup(group));
  }

  @GetMapping("/{key}")
  public ApiResponse<Map<String, Object>> get(@PathVariable("key") String key) {
    return ApiResponse.ok(
        CoreFieldCatalog.find(key)
            .orElseThrow(
                () ->
                    new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Unknown core field key: " + key)));
  }
}
