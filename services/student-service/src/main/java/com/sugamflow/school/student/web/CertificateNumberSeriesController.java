package com.sugamflow.school.student.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.student.service.CertificateNumberSeriesService;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/student/certificate-number-series")
public class CertificateNumberSeriesController {

  private final CertificateNumberSeriesService service;

  public CertificateNumberSeriesController(CertificateNumberSeriesService service) {
    this.service = service;
  }

  @GetMapping
  public ApiResponse<List<Map<String, Object>>> list() {
    return ApiResponse.ok(service.list());
  }

  @GetMapping("/{seriesKey}")
  public ApiResponse<Map<String, Object>> get(@PathVariable("seriesKey") String seriesKey) {
    return ApiResponse.ok(service.get(seriesKey));
  }

  @PutMapping("/{seriesKey}")
  public ApiResponse<Map<String, Object>> upsert(
      @PathVariable("seriesKey") String seriesKey, @RequestBody(required = false) Map<String, Object> body) {
    return ApiResponse.ok(service.upsert(seriesKey, body == null ? Map.of() : body));
  }
}
