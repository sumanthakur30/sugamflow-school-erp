package com.sugamflow.school.student.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.student.service.InventoryService;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/student/inventory")
public class InventoryController {

  private final InventoryService service;

  public InventoryController(InventoryService service) {
    this.service = service;
  }

  @GetMapping("/summary")
  public ApiResponse<Map<String, Object>> summary() {
    return ApiResponse.ok(service.summary());
  }

  @GetMapping("/items")
  public ApiResponse<List<Map<String, Object>>> items() {
    return ApiResponse.ok(service.listItems());
  }

  @PostMapping("/items")
  public ApiResponse<Map<String, Object>> createItem(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.saveItem(body == null ? Map.of() : body));
  }

  @PutMapping("/items/{id}")
  public ApiResponse<Map<String, Object>> updateItem(
      @PathVariable("id") UUID id, @RequestBody Map<String, Object> body) {
    Map<String, Object> payload = body == null ? new java.util.LinkedHashMap<>() : new java.util.LinkedHashMap<>(body);
    payload.put("id", id.toString());
    return ApiResponse.ok(service.saveItem(payload));
  }

  @PostMapping("/items/{id}/movements")
  public ApiResponse<Map<String, Object>> move(
      @PathVariable("id") UUID id, @RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.moveStock(id, body == null ? Map.of() : body));
  }

  @GetMapping("/items/{id}/movements")
  public ApiResponse<List<Map<String, Object>>> movements(@PathVariable("id") UUID id) {
    return ApiResponse.ok(service.listMovements(id));
  }

  @GetMapping("/assets")
  public ApiResponse<List<Map<String, Object>>> assets() {
    return ApiResponse.ok(service.listAssets());
  }

  @PostMapping("/assets")
  public ApiResponse<Map<String, Object>> createAsset(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(service.saveAsset(body == null ? Map.of() : body));
  }

  @PutMapping("/assets/{id}")
  public ApiResponse<Map<String, Object>> updateAsset(
      @PathVariable("id") UUID id, @RequestBody Map<String, Object> body) {
    Map<String, Object> payload = body == null ? new java.util.LinkedHashMap<>() : new java.util.LinkedHashMap<>(body);
    payload.put("id", id.toString());
    return ApiResponse.ok(service.saveAsset(payload));
  }
}
