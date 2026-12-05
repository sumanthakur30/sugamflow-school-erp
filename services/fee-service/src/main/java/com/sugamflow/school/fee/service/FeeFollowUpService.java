package com.sugamflow.school.fee.service;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.fee.integration.NotificationDeliveryClient;
import com.sugamflow.school.fee.persistence.entity.FeeFollowUpTaskEntity;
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
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Fee follow-up queue with snooze, contact, and close actions. */
@Service
public class FeeFollowUpService {

  private static final Set<String> OPEN_STATUSES = Set.of("OPEN", "SNOOZED", "IN_PROGRESS");

  private final FeeFollowUpTaskRepository repository;
  private final NotificationDeliveryClient delivery;

  public FeeFollowUpService(
      FeeFollowUpTaskRepository repository, NotificationDeliveryClient delivery) {
    this.repository = repository;
    this.delivery = delivery;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> list(String status) {
    TenantScope scope = TenantContext.require();
    List<FeeFollowUpTaskEntity> rows;
    if (status == null || status.isBlank() || "ALL".equalsIgnoreCase(status)) {
      rows = repository.findTop200ByOrganizationIdOrderByUpdatedAtDesc(scope.organizationId());
    } else {
      rows =
          repository.findTop200ByOrganizationIdAndStatusOrderByDueAtAscCreatedAtAsc(
              scope.organizationId(), status.trim().toUpperCase(Locale.ROOT));
    }
    List<Map<String, Object>> out = new ArrayList<>();
    for (FeeFollowUpTaskEntity row : rows) {
      out.add(toDto(row));
    }
    return out;
  }

  @Transactional
  public Map<String, Object> create(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    String studentRef = str(body.get("studentRef"));
    if (studentRef == null) {
      studentRef = str(body.get("admissionNo"));
    }
    if (studentRef == null) {
      throw new FeeException("VALIDATION", "studentRef or admissionNo is required");
    }
    FeeFollowUpTaskEntity task = new FeeFollowUpTaskEntity();
    task.setId(UUID.randomUUID());
    task.setOrganizationId(scope.organizationId());
    task.setBranchId(scope.branchId());
    task.setAcademicSessionId(scope.academicSessionId());
    task.setStudentRef(studentRef);
    task.setAdmissionNo(strOr(body.get("admissionNo"), studentRef));
    task.setStudentName(str(body.get("studentName")));
    task.setClassSection(str(body.get("classSection")));
    task.setPeriodKey(str(body.get("periodKey")));
    task.setAmount(decimal(body.get("amount")));
    task.setChannel(strOr(body.get("channel"), "WHATSAPP").toUpperCase(Locale.ROOT));
    task.setStatus("OPEN");
    task.setDueAt(parseInstant(body.get("dueAt"), Instant.now().plus(1, ChronoUnit.DAYS)));
    task.setAssignedTo(strOr(body.get("assignedTo"), scope.userId()));
    task.setNotes(str(body.get("notes")));
    if (body.get("sourceCollectionId") != null) {
      try {
        task.setSourceCollectionId(UUID.fromString(String.valueOf(body.get("sourceCollectionId"))));
      } catch (Exception ignored) {
        // keep null
      }
    }
    task.setCreatedAt(Instant.now());
    task.setUpdatedAt(Instant.now());
    return toDto(repository.save(task));
  }

  @Transactional
  public Map<String, Object> act(UUID id, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    FeeFollowUpTaskEntity task =
        repository
            .findByIdAndOrganizationId(id, scope.organizationId())
            .orElseThrow(() -> new FeeException("NOT_FOUND", "Follow-up task not found"));
    String action = strOr(body.get("action"), "").toUpperCase(Locale.ROOT);
    switch (action) {
      case "SNOOZE" -> {
        int days = intOr(body.get("days"), 2);
        task.setSnoozeUntil(Instant.now().plus(Math.max(1, days), ChronoUnit.DAYS));
        task.setDueAt(task.getSnoozeUntil());
        task.setStatus("SNOOZED");
      }
      case "CONTACT", "REMIND" -> {
        String recipient = str(body.get("recipient"));
        String message =
            strOr(
                body.get("message"),
                "Fee follow-up for admission "
                    + task.getAdmissionNo()
                    + ". Pending amount ₹"
                    + (task.getAmount() == null ? "0" : task.getAmount())
                    + ".");
        if (recipient != null && !Boolean.TRUE.equals(body.get("dryRun"))) {
          delivery.queue(
              scope.organizationId(),
              task.getChannel(),
              recipient,
              "Fee follow-up — " + task.getAdmissionNo(),
              message,
              "fee-followup-" + task.getId() + "-" + Instant.now().getEpochSecond());
        }
        task.setLastContactedAt(Instant.now());
        task.setStatus("IN_PROGRESS");
        if (body.get("notes") != null) {
          task.setNotes(str(body.get("notes")));
        }
      }
      case "CLOSE", "DONE" -> {
        task.setStatus("CLOSED");
        if (body.get("notes") != null) {
          task.setNotes(str(body.get("notes")));
        }
      }
      case "REOPEN" -> {
        task.setStatus("OPEN");
        task.setSnoozeUntil(null);
        task.setDueAt(Instant.now().plus(1, ChronoUnit.DAYS));
      }
      case "ASSIGN" -> {
        task.setAssignedTo(strOr(body.get("assignedTo"), scope.userId()));
        if (OPEN_STATUSES.contains(task.getStatus())) {
          task.setStatus("IN_PROGRESS");
        }
      }
      default -> throw new FeeException("VALIDATION", "Unsupported follow-up action: " + action);
    }
    task.setUpdatedAt(Instant.now());
    return toDto(repository.save(task));
  }

  private Map<String, Object> toDto(FeeFollowUpTaskEntity task) {
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("id", task.getId().toString());
    out.put("studentRef", task.getStudentRef());
    out.put("admissionNo", task.getAdmissionNo());
    out.put("studentName", task.getStudentName());
    out.put("classSection", task.getClassSection());
    out.put("periodKey", task.getPeriodKey());
    out.put("amount", task.getAmount());
    out.put("channel", task.getChannel());
    out.put("status", task.getStatus());
    out.put("dueAt", task.getDueAt());
    out.put("snoozeUntil", task.getSnoozeUntil());
    out.put("assignedTo", task.getAssignedTo());
    out.put("lastContactedAt", task.getLastContactedAt());
    out.put("notes", task.getNotes());
    out.put("sourceCollectionId", task.getSourceCollectionId());
    out.put("sourceDemandBillId", task.getSourceDemandBillId());
    out.put("createdAt", task.getCreatedAt());
    out.put("updatedAt", task.getUpdatedAt());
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

  private static BigDecimal decimal(Object raw) {
    if (raw == null) {
      return null;
    }
    try {
      return new BigDecimal(String.valueOf(raw).trim());
    } catch (Exception ex) {
      return null;
    }
  }

  private static int intOr(Object raw, int fallback) {
    if (raw == null) {
      return fallback;
    }
    try {
      return Integer.parseInt(String.valueOf(raw).trim());
    } catch (Exception ex) {
      return fallback;
    }
  }

  private static Instant parseInstant(Object raw, Instant fallback) {
    if (raw == null) {
      return fallback;
    }
    try {
      return Instant.parse(String.valueOf(raw).trim());
    } catch (Exception ex) {
      return fallback;
    }
  }
}
