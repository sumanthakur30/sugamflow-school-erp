package com.sugamflow.school.notification.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.notification.service.WhatsAppConsoleService;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/school/notification-config/whatsapp")
public class WhatsAppConsoleController {

  private final WhatsAppConsoleService service;

  public WhatsAppConsoleController(WhatsAppConsoleService service) {
    this.service = service;
  }

  @GetMapping("/bootstrap")
  public ApiResponse<Map<String, Object>> bootstrap() {
    return ApiResponse.ok(service.bootstrap());
  }

  /** Dry-run template render only — never queues or sends WhatsApp. */
  @PostMapping("/preview")
  public ApiResponse<Map<String, Object>> preview(
      @RequestBody(required = false) Map<String, Object> body) {
    return ApiResponse.ok(service.preview(body == null ? Map.of() : body));
  }

  @GetMapping("/logs")
  public ApiResponse<List<Map<String, Object>>> logs(
      @RequestParam(name = "limit", defaultValue = "75") int limit) {
    return ApiResponse.ok(service.logs(limit));
  }
}
