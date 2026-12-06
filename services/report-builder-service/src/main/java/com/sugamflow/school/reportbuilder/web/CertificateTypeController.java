package com.sugamflow.school.reportbuilder.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.reportbuilder.service.CertificateTypeService;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/reports/certificate-types")
public class CertificateTypeController {

  private final CertificateTypeService service;

  public CertificateTypeController(CertificateTypeService service) {
    this.service = service;
  }

  @GetMapping
  public ApiResponse<Map<String, Object>> list(
      @RequestParam(value = "q", required = false) String q,
      @RequestParam(value = "status", required = false) String status,
      @RequestParam(value = "category", required = false) String category,
      @RequestParam(value = "page", defaultValue = "0") int page,
      @RequestParam(value = "size", defaultValue = "10") int size) {
    try {
      return ApiResponse.ok(service.list(q, status, category, page, size));
    } catch (IllegalArgumentException ex) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
    } catch (IllegalStateException ex) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage());
    }
  }

  @GetMapping("/issueable")
  public ApiResponse<List<Map<String, Object>>> issueable() {
    try {
      return ApiResponse.ok(service.listIssueable());
    } catch (IllegalStateException ex) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage());
    }
  }

  /** DOC-3 — Classic / Formal theme catalog for Certificate Types. */
  @GetMapping("/themes")
  public ApiResponse<List<Map<String, Object>>> themes() {
    try {
      return ApiResponse.ok(service.listThemes());
    } catch (IllegalStateException ex) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage());
    }
  }

  @GetMapping("/{typeKey}")
  public ApiResponse<Map<String, Object>> get(@PathVariable("typeKey") String typeKey) {
    try {
      return ApiResponse.ok(service.get(typeKey));
    } catch (IllegalArgumentException ex) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, ex.getMessage());
    } catch (IllegalStateException ex) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage());
    }
  }

  @PostMapping
  public ApiResponse<Map<String, Object>> create(@RequestBody Map<String, Object> body) {
    try {
      return ApiResponse.ok(service.create(body));
    } catch (IllegalArgumentException ex) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
    } catch (IllegalStateException ex) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage());
    }
  }

  @PutMapping("/{typeKey}")
  public ApiResponse<Map<String, Object>> update(
      @PathVariable("typeKey") String typeKey, @RequestBody Map<String, Object> body) {
    try {
      return ApiResponse.ok(service.update(typeKey, body));
    } catch (IllegalArgumentException ex) {
      String msg = ex.getMessage() == null ? "" : ex.getMessage();
      HttpStatus status = msg.contains("not found") ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;
      throw new ResponseStatusException(status, ex.getMessage());
    } catch (IllegalStateException ex) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage());
    }
  }

  @PostMapping("/{typeKey}/archive")
  public ApiResponse<Map<String, Object>> archive(@PathVariable("typeKey") String typeKey) {
    try {
      return ApiResponse.ok(service.archive(typeKey));
    } catch (IllegalArgumentException ex) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, ex.getMessage());
    } catch (IllegalStateException ex) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage());
    }
  }
}
