package com.sugamflow.school.fee.web;

import com.sugamflow.school.common.api.ApiResponse;
import com.sugamflow.school.fee.finance.ReceiptPresetRules;
import com.sugamflow.school.fee.service.DemandBillService;
import com.sugamflow.school.fee.service.FeeFollowUpService;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/fee/finance")
public class DemandBillController {

  private final DemandBillService demandBills;
  private final FeeFollowUpService followUps;

  public DemandBillController(DemandBillService demandBills, FeeFollowUpService followUps) {
    this.demandBills = demandBills;
    this.followUps = followUps;
  }

  @GetMapping("/demand-bills/batches")
  public ApiResponse<List<Map<String, Object>>> listBatches() {
    return ApiResponse.ok(wrap(demandBills::listBatches));
  }

  @GetMapping("/demand-bills/batches/{id}")
  public ApiResponse<Map<String, Object>> getBatch(@PathVariable("id") UUID id) {
    return ApiResponse.ok(wrap(() -> demandBills.getBatch(id)));
  }

  @PostMapping("/demand-bills/batches")
  public ApiResponse<Map<String, Object>> createBatch(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(wrap(() -> demandBills.createBatch(body == null ? Map.of() : body)));
  }

  @PostMapping("/demand-bills/batches/{id}/dispatch")
  public ApiResponse<Map<String, Object>> dispatchBatch(
      @PathVariable("id") UUID id, @RequestBody(required = false) Map<String, Object> body) {
    return ApiResponse.ok(
        wrap(() -> demandBills.dispatchBatch(id, body == null ? Map.of() : body)));
  }

  @GetMapping("/follow-ups")
  public ApiResponse<List<Map<String, Object>>> followUps(
      @RequestParam(name = "status", required = false) String status) {
    return ApiResponse.ok(wrap(() -> followUps.list(status)));
  }

  @PostMapping("/follow-ups")
  public ApiResponse<Map<String, Object>> createFollowUp(@RequestBody Map<String, Object> body) {
    return ApiResponse.ok(wrap(() -> followUps.create(body == null ? Map.of() : body)));
  }

  @PostMapping("/follow-ups/{id}/actions")
  public ApiResponse<Map<String, Object>> followUpAction(
      @PathVariable("id") UUID id, @RequestBody Map<String, Object> body) {
    return ApiResponse.ok(wrap(() -> followUps.act(id, body == null ? Map.of() : body)));
  }

  @GetMapping("/receipt-presets")
  public ApiResponse<List<Map<String, Object>>> receiptPresets() {
    return ApiResponse.ok(ReceiptPresetRules.catalog());
  }

  private <T> T wrap(java.util.concurrent.Callable<T> call) {
    try {
      return call.call();
    } catch (FeeException ex) {
      HttpStatus status =
          "NOT_FOUND".equals(ex.getCode())
              ? HttpStatus.NOT_FOUND
              : "FEATURE_OFF".equals(ex.getCode()) || "FORBIDDEN".equals(ex.getCode())
                  ? HttpStatus.FORBIDDEN
                  : HttpStatus.BAD_REQUEST;
      throw new ResponseStatusException(status, ex.getMessage());
    } catch (ResponseStatusException ex) {
      throw ex;
    } catch (Exception ex) {
      throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, ex.getMessage());
    }
  }
}
