package com.sugamflow.school.fee.service;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.fee.integration.ConfigEngineClient;
import com.sugamflow.school.fee.integration.NotificationDeliveryClient;
import com.sugamflow.school.fee.integration.StudentProfileClient;
import com.sugamflow.school.fee.persistence.entity.FeeDemandBillBatchEntity;
import com.sugamflow.school.fee.persistence.entity.FeeDemandBillEntity;
import com.sugamflow.school.fee.persistence.entity.FeeFollowUpTaskEntity;
import com.sugamflow.school.fee.persistence.repo.FeeDemandBillBatchRepository;
import com.sugamflow.school.fee.persistence.repo.FeeDemandBillRepository;
import com.sugamflow.school.fee.persistence.repo.FeeFollowUpTaskRepository;
import com.sugamflow.school.fee.web.FeeException;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Batch demand bill generation with optional PDF render and WhatsApp dispatch. */
@Service
public class DemandBillService {

  private static final Logger log = LoggerFactory.getLogger(DemandBillService.class);

  private final FinanceService finance;
  private final FeeDemandBillBatchRepository batches;
  private final FeeDemandBillRepository bills;
  private final FeeFollowUpTaskRepository followUps;
  private final StudentProfileClient students;
  private final NotificationDeliveryClient delivery;
  private final ConfigEngineClient engines;

  public DemandBillService(
      FinanceService finance,
      FeeDemandBillBatchRepository batches,
      FeeDemandBillRepository bills,
      FeeFollowUpTaskRepository followUps,
      StudentProfileClient students,
      NotificationDeliveryClient delivery,
      ConfigEngineClient engines) {
    this.finance = finance;
    this.batches = batches;
    this.bills = bills;
    this.followUps = followUps;
    this.students = students;
    this.delivery = delivery;
    this.engines = engines;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listBatches() {
    TenantScope scope = TenantContext.require();
    List<Map<String, Object>> out = new ArrayList<>();
    for (FeeDemandBillBatchEntity batch :
        batches.findTop50ByOrganizationIdOrderByCreatedAtDesc(scope.organizationId())) {
      out.add(toBatchDto(batch, false));
    }
    return out;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> getBatch(UUID id) {
    TenantScope scope = TenantContext.require();
    FeeDemandBillBatchEntity batch =
        batches
            .findByIdAndOrganizationId(id, scope.organizationId())
            .orElseThrow(() -> new FeeException("NOT_FOUND", "Demand bill batch not found"));
    Map<String, Object> out = toBatchDto(batch, true);
    List<Map<String, Object>> items = new ArrayList<>();
    for (FeeDemandBillEntity bill : bills.findByBatchIdOrderByStudentNameAsc(batch.getId())) {
      items.add(toBillDto(bill));
    }
    out.put("bills", items);
    return out;
  }

  @Transactional
  public Map<String, Object> createBatch(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    String idempotencyKey = str(body.get("idempotencyKey"));
    if (idempotencyKey != null) {
      var existing =
          batches.findByOrganizationIdAndIdempotencyKey(scope.organizationId(), idempotencyKey);
      if (existing.isPresent()) {
        Map<String, Object> replay = getBatch(existing.get().getId());
        replay.put("idempotentReplay", true);
        return replay;
      }
    }

    Map<String, Object> bulk = finance.generateBulkDemands(body);
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> created =
        bulk.get("items") instanceof List<?> list
            ? (List<Map<String, Object>>) list
            : List.of();

    FeeDemandBillBatchEntity batch = new FeeDemandBillBatchEntity();
    batch.setId(UUID.randomUUID());
    batch.setOrganizationId(scope.organizationId());
    batch.setBranchId(scope.branchId());
    batch.setAcademicSessionId(scope.academicSessionId());
    batch.setPeriodKey(strOr(body.get("periodKey"), "CURRENT"));
    batch.setStructureKey(str(body.get("structureKey")));
    batch.setClassSection(str(body.get("classSection")));
    batch.setStatus("CREATED");
    batch.setIdempotencyKey(idempotencyKey);
    batch.setCreatedBy(scope.userId());
    batch.setCreatedAt(Instant.now());
    batch.setUpdatedAt(Instant.now());
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("requested", bulk.get("requested"));
    payload.put("failed", bulk.get("failed"));
    payload.put("errors", bulk.get("errors"));
    batch.setPayload(payload);

    BigDecimal total = BigDecimal.ZERO;
    List<FeeDemandBillEntity> billRows = new ArrayList<>();
    for (Map<String, Object> item : created) {
      FeeDemandBillEntity bill = fromDemandItem(scope, batch, item);
      billRows.add(bill);
      if (bill.getAmount() != null) {
        total = total.add(bill.getAmount());
      }
    }
    batch.setTotalBills(billRows.size());
    batch.setTotalAmount(total);
    batches.save(batch);
    bills.saveAll(billRows);

    boolean generatePdf = !Boolean.FALSE.equals(body.get("generatePdf"));
    boolean dispatch = Boolean.TRUE.equals(body.get("dispatch"));
    boolean enqueueFollowUps = !Boolean.FALSE.equals(body.get("enqueueFollowUps"));

    if (generatePdf) {
      renderPdfs(scope, batch, billRows);
    }
    if (dispatch) {
      dispatchWhatsApp(scope, batch, billRows, body);
    }
    if (enqueueFollowUps) {
      enqueueFollowUps(scope, billRows);
    }

    batch.setUpdatedAt(Instant.now());
    batches.save(batch);
    bills.saveAll(billRows);

    Map<String, Object> out = getBatch(batch.getId());
    out.put("bulk", Map.of(
        "requested", bulk.get("requested"),
        "created", bulk.get("created"),
        "failed", bulk.get("failed")));
    return out;
  }

  @Transactional
  public Map<String, Object> dispatchBatch(UUID id, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    FeeDemandBillBatchEntity batch =
        batches
            .findByIdAndOrganizationId(id, scope.organizationId())
            .orElseThrow(() -> new FeeException("NOT_FOUND", "Demand bill batch not found"));
    List<FeeDemandBillEntity> billRows = bills.findByBatchIdOrderByStudentNameAsc(batch.getId());
    if (!Boolean.FALSE.equals(body.get("generatePdf"))) {
      renderPdfs(scope, batch, billRows);
    }
    dispatchWhatsApp(scope, batch, billRows, body);
    batch.setUpdatedAt(Instant.now());
    batches.save(batch);
    bills.saveAll(billRows);
    return getBatch(batch.getId());
  }

  private FeeDemandBillEntity fromDemandItem(
      TenantScope scope, FeeDemandBillBatchEntity batch, Map<String, Object> item) {
    Map<String, Object> demand =
        item.get("demand") instanceof Map<?, ?> m
            ? castMap(m)
            : item;
    FeeDemandBillEntity bill = new FeeDemandBillEntity();
    bill.setId(UUID.randomUUID());
    bill.setBatchId(batch.getId());
    bill.setOrganizationId(scope.organizationId());
    bill.setBranchId(scope.branchId());
    bill.setAcademicSessionId(scope.academicSessionId());
    String studentRef = strOr(demand.get("studentRef"), strOr(item.get("studentRef"), ""));
    bill.setStudentRef(studentRef);
    bill.setAdmissionNo(studentRef);
    bill.setStudentName(str(demand.get("studentName")));
    bill.setClassSection(strOr(demand.get("classSection"), batch.getClassSection()));
    bill.setPeriodKey(strOr(demand.get("periodKey"), batch.getPeriodKey()));
    bill.setStructureKey(strOr(demand.get("structureKey"), batch.getStructureKey()));
    bill.setAmount(decimal(demand.get("netAmount"), decimal(item.get("netAmount"), BigDecimal.ZERO)));
    bill.setCurrency(strOr(demand.get("currency"), "INR"));
    bill.setStatus("CREATED");
    if (item.get("id") != null) {
      try {
        bill.setFinanceTxnId(UUID.fromString(String.valueOf(item.get("id"))));
      } catch (Exception ignored) {
        // keep null
      }
    }
    Object collection = item.get("collection");
    if (collection instanceof Map<?, ?> c && c.get("id") != null) {
      try {
        bill.setCollectionId(UUID.fromString(String.valueOf(c.get("id"))));
      } catch (Exception ignored) {
        // keep null
      }
    }
    Map<String, Object> student = students.byAdmissionNo(scope, studentRef);
    bill.setGuardianMobile(firstMobile(student));
    if (bill.getStudentName() == null || bill.getStudentName().isBlank()) {
      bill.setStudentName(str(student.get("fullName")));
    }
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("demand", demand);
    payload.put("idempotentReplay", item.get("idempotentReplay"));
    bill.setPayload(payload);
    bill.setCreatedAt(Instant.now());
    bill.setUpdatedAt(Instant.now());
    return bill;
  }

  private void renderPdfs(
      TenantScope scope, FeeDemandBillBatchEntity batch, List<FeeDemandBillEntity> billRows) {
    int ready = 0;
    for (FeeDemandBillEntity bill : billRows) {
      Map<String, Object> data = new LinkedHashMap<>();
      data.put("studentRef", bill.getStudentRef());
      data.put("admissionNo", bill.getAdmissionNo());
      data.put("studentName", bill.getStudentName());
      data.put("classSection", bill.getClassSection());
      data.put("periodKey", bill.getPeriodKey());
      data.put("amount", bill.getAmount());
      data.put("currency", bill.getCurrency());
      data.put("batchId", batch.getId().toString());
      data.put("billId", bill.getId().toString());
      if (bill.getPayload() != null && bill.getPayload().get("demand") instanceof Map<?, ?> demand) {
        data.put("demand", demand);
      }
      try {
        Map<String, Object> doc = engines.renderReport(scope, "fee_demand_bill", data);
        if (doc == null || doc.isEmpty()) {
          bill.setPdfStatus("FAILED");
        } else {
          bill.setPdfDocument(doc);
          bill.setPdfStatus("READY".equalsIgnoreCase(strOr(doc.get("status"), "")) ? "READY" : "RENDERED");
          ready++;
        }
      } catch (Exception ex) {
        log.warn("Demand bill PDF failed for {}: {}", bill.getAdmissionNo(), ex.getMessage());
        bill.setPdfStatus("FAILED");
        Map<String, Object> payload = new LinkedHashMap<>(bill.getPayload());
        payload.put("pdfError", ex.getMessage());
        bill.setPayload(payload);
      }
      bill.setUpdatedAt(Instant.now());
    }
    batch.setGeneratedPdf(ready > 0);
    if (ready > 0) {
      batch.setStatus("PDF_READY");
    }
  }

  private void dispatchWhatsApp(
      TenantScope scope,
      FeeDemandBillBatchEntity batch,
      List<FeeDemandBillEntity> billRows,
      Map<String, Object> body) {
    boolean dryRun = Boolean.TRUE.equals(body.get("dryRun"));
    int sent = 0;
    for (FeeDemandBillEntity bill : billRows) {
      String mobile = bill.getGuardianMobile();
      if (mobile == null || mobile.isBlank()) {
        bill.setWhatsappStatus("NO_MOBILE");
        continue;
      }
      String subject = "Fee demand bill — " + bill.getAdmissionNo();
      String message =
          "Dear Parent, fee demand for "
              + strOr(bill.getStudentName(), bill.getAdmissionNo())
              + " ("
              + bill.getPeriodKey()
              + ") is ₹"
              + bill.getAmount()
              + ". Please pay at the earliest.";
      if (dryRun) {
        bill.setWhatsappStatus("DRY_RUN");
        sent++;
        continue;
      }
      Map<String, Object> result =
          delivery.queue(
              scope.organizationId(),
              "WHATSAPP",
              mobile,
              subject,
              message,
              "demand-bill-" + bill.getId());
      String status = strOr(result.get("status"), "UNKNOWN").toUpperCase(Locale.ROOT);
      if ("FAILED".equals(status)) {
        bill.setWhatsappStatus("FAILED");
        Map<String, Object> payload = new LinkedHashMap<>(bill.getPayload());
        payload.put("whatsappError", result.get("error"));
        bill.setPayload(payload);
      } else {
        bill.setWhatsappStatus("QUEUED");
        sent++;
      }
      bill.setUpdatedAt(Instant.now());
    }
    batch.setDispatchedWhatsapp(sent > 0);
    if (sent > 0) {
      batch.setStatus("DISPATCHED");
    }
  }

  private void enqueueFollowUps(TenantScope scope, List<FeeDemandBillEntity> billRows) {
    Instant due = Instant.now().plus(3, ChronoUnit.DAYS);
    for (FeeDemandBillEntity bill : billRows) {
      if (bill.getAmount() == null || bill.getAmount().compareTo(BigDecimal.ZERO) <= 0) {
        continue;
      }
      FeeFollowUpTaskEntity task = new FeeFollowUpTaskEntity();
      task.setId(UUID.randomUUID());
      task.setOrganizationId(scope.organizationId());
      task.setBranchId(scope.branchId());
      task.setAcademicSessionId(scope.academicSessionId());
      task.setStudentRef(bill.getStudentRef());
      task.setAdmissionNo(bill.getAdmissionNo());
      task.setStudentName(bill.getStudentName());
      task.setClassSection(bill.getClassSection());
      task.setPeriodKey(bill.getPeriodKey());
      task.setAmount(bill.getAmount());
      task.setChannel("WHATSAPP");
      task.setStatus("OPEN");
      task.setDueAt(due);
      task.setSourceDemandBillId(bill.getId());
      task.setSourceCollectionId(bill.getCollectionId());
      task.setNotes("Auto-queued from demand bill batch");
      task.setCreatedAt(Instant.now());
      task.setUpdatedAt(Instant.now());
      followUps.save(task);
    }
  }

  private Map<String, Object> toBatchDto(FeeDemandBillBatchEntity batch, boolean detailed) {
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("id", batch.getId().toString());
    out.put("periodKey", batch.getPeriodKey());
    out.put("structureKey", batch.getStructureKey());
    out.put("classSection", batch.getClassSection());
    out.put("status", batch.getStatus());
    out.put("totalBills", batch.getTotalBills());
    out.put("totalAmount", batch.getTotalAmount());
    out.put("generatedPdf", batch.isGeneratedPdf());
    out.put("dispatchedWhatsapp", batch.isDispatchedWhatsapp());
    out.put("createdAt", batch.getCreatedAt());
    out.put("updatedAt", batch.getUpdatedAt());
    if (detailed) {
      out.put("payload", batch.getPayload());
    }
    return out;
  }

  private Map<String, Object> toBillDto(FeeDemandBillEntity bill) {
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("id", bill.getId().toString());
    out.put("batchId", bill.getBatchId().toString());
    out.put("studentRef", bill.getStudentRef());
    out.put("admissionNo", bill.getAdmissionNo());
    out.put("studentName", bill.getStudentName());
    out.put("classSection", bill.getClassSection());
    out.put("periodKey", bill.getPeriodKey());
    out.put("amount", bill.getAmount());
    out.put("currency", bill.getCurrency());
    out.put("status", bill.getStatus());
    out.put("pdfStatus", bill.getPdfStatus());
    out.put("whatsappStatus", bill.getWhatsappStatus());
    out.put("guardianMobile", bill.getGuardianMobile());
    out.put("collectionId", bill.getCollectionId());
    out.put("financeTxnId", bill.getFinanceTxnId());
    return out;
  }

  @SuppressWarnings("unchecked")
  private static String firstMobile(Map<String, Object> student) {
    if (student == null || student.isEmpty()) {
      return null;
    }
    Object guardians = student.get("guardians");
    if (guardians instanceof List<?> list) {
      for (Object item : list) {
        if (!(item instanceof Map<?, ?> g)) {
          continue;
        }
        String mobile = str(g.get("mobile"));
        if (mobile == null) {
          mobile = str(g.get("phone"));
        }
        if (mobile == null) {
          mobile = str(g.get("whatsapp"));
        }
        if (mobile != null) {
          return mobile;
        }
      }
    }
    String direct = str(student.get("guardianMobile"));
    if (direct != null) {
      return direct;
    }
    if (student.get("answers") instanceof Map<?, ?> answers) {
      return str(answers.get("fatherMobile"));
    }
    return null;
  }

  private static Map<String, Object> castMap(Map<?, ?> raw) {
    Map<String, Object> out = new LinkedHashMap<>();
    for (Map.Entry<?, ?> e : raw.entrySet()) {
      out.put(String.valueOf(e.getKey()), e.getValue());
    }
    return out;
  }

  private static String str(Object raw) {
    if (raw == null) {
      return null;
    }
    String value = String.valueOf(raw).trim();
    return value.isEmpty() || "null".equalsIgnoreCase(value) ? null : value;
  }

  private static String strOr(Object raw, String fallback) {
    String value = str(raw);
    return value == null ? fallback : value;
  }

  private static BigDecimal decimal(Object raw, BigDecimal fallback) {
    if (raw == null) {
      return fallback;
    }
    try {
      return new BigDecimal(String.valueOf(raw).trim());
    } catch (Exception ex) {
      return fallback;
    }
  }
}
