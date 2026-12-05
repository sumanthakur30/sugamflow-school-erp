package com.sugamflow.school.attendance.service;

import com.sugamflow.school.attendance.integration.NotificationDeliveryClient;
import com.sugamflow.school.attendance.persistence.entity.AttendancePendingEscalationEntity;
import com.sugamflow.school.attendance.persistence.repo.AttendancePendingEscalationRepository;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PendingAttendanceEscalationService {

  private static final Logger log = LoggerFactory.getLogger(PendingAttendanceEscalationService.class);
  private static final int MAX_ATTEMPTS = 5;
  private static final int BATCH = 100;

  private final AttendanceRosterService roster;
  private final AttendancePendingEscalationRepository repository;
  private final NotificationDeliveryClient delivery;

  public PendingAttendanceEscalationService(
      AttendanceRosterService roster,
      AttendancePendingEscalationRepository repository,
      NotificationDeliveryClient delivery) {
    this.roster = roster;
    this.repository = repository;
    this.delivery = delivery;
  }

  /**
   * Enqueue unmarked sections for today when past the configured cutoff, then attempt dispatch.
   * Idempotent per (org, section, date).
   */
  @Transactional
  public Map<String, Object> runForCurrentTenant() {
    TenantScope scope = TenantContext.require();
    LocalDate today = LocalDate.now(PendingAttendanceEscalationRules.ZONE);
    Map<String, Object> grid = roster.pendingGrid(today, today);
    boolean pastCutoff = Boolean.TRUE.equals(grid.get("pastCutoff"));
    String cutoff = String.valueOf(grid.getOrDefault("lateCutoffTime", "09:15"));
    int escalationMinutes =
        grid.get("escalationMinutes") instanceof Number n ? n.intValue() : 30;

    List<Map<String, Object>> pending =
        grid.get("pending") instanceof List<?> list
            ? list.stream()
                .filter(Map.class::isInstance)
                .map(row -> (Map<String, Object>) row)
                .toList()
            : List.of();

    int enqueued = 0;
    int skipped = 0;
    List<Map<String, Object>> rows = new ArrayList<>();
    if (!pastCutoff) {
      Map<String, Object> out = new LinkedHashMap<>();
      out.put("pastCutoff", false);
      out.put("enqueued", 0);
      out.put("dispatched", 0);
      out.put("message", "Still before cutoff; no escalation");
      return out;
    }

    for (Map<String, Object> jump : pending) {
      if (!today.toString().equals(String.valueOf(jump.get("date")))) {
        skipped++;
        continue;
      }
      UUID sectionId = parseUuid(jump.get("sectionId"));
      if (sectionId == null) {
        skipped++;
        continue;
      }
      String label = String.valueOf(jump.getOrDefault("sectionLabel", sectionId.toString()));
      AttendancePendingEscalationEntity entity =
          repository
              .findByOrganizationIdAndSectionIdAndAttendanceDate(
                  scope.organizationId(), sectionId, today)
              .orElseGet(
                  () -> {
                    AttendancePendingEscalationEntity created =
                        new AttendancePendingEscalationEntity();
                    created.setId(UUID.randomUUID());
                    created.setOrganizationId(scope.organizationId());
                    created.setBranchId(scope.branchId());
                    created.setAcademicSessionId(scope.academicSessionId());
                    created.setSectionId(sectionId);
                    created.setAttendanceDate(today);
                    created.setCreatedAt(Instant.now());
                    created.setStatus(AttendancePendingEscalationEntity.STATUS_PENDING);
                    created.setChannel("IN_APP");
                    created.setAttempts(0);
                    return created;
                  });
      if (AttendancePendingEscalationEntity.STATUS_SENT.equals(entity.getStatus())) {
        skipped++;
        continue;
      }
      entity.setSectionLabel(label);
      entity.setSubject(PendingAttendanceEscalationRules.subject(label, today.toString()));
      entity.setBody(
          PendingAttendanceEscalationRules.body(label, today.toString(), cutoff, escalationMinutes));
      entity.setRecipient(blankTo(scope.userId(), "principal"));
      entity.setUpdatedAt(Instant.now());
      if (entity.getStatus() == null
          || AttendancePendingEscalationEntity.STATUS_SKIPPED.equals(entity.getStatus())) {
        entity.setStatus(AttendancePendingEscalationEntity.STATUS_PENDING);
      }
      repository.save(entity);
      enqueued++;
      rows.add(toDto(entity));
    }

    int dispatched = dispatchPending();
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("pastCutoff", true);
    out.put("lateCutoffTime", cutoff);
    out.put("escalationMinutes", escalationMinutes);
    out.put("enqueued", enqueued);
    out.put("skipped", skipped);
    out.put("dispatched", dispatched);
    out.put("rows", rows);
    return out;
  }

  /** Retry PENDING/FAILED escalation outbox rows. */
  @Transactional
  public int dispatchPending() {
    List<AttendancePendingEscalationEntity> retryable =
        repository.findRetryable(MAX_ATTEMPTS, PageRequest.of(0, BATCH));
    int sent = 0;
    for (AttendancePendingEscalationEntity entry : retryable) {
      try {
        if (AttendancePendingEscalationEntity.STATUS_SENT.equals(dispatch(entry).getStatus())) {
          sent++;
        }
      } catch (Exception ex) {
        log.warn("Pending attendance escalation failed for {}: {}", entry.getId(), ex.getMessage());
      }
    }
    return sent;
  }

  private AttendancePendingEscalationEntity dispatch(AttendancePendingEscalationEntity entry) {
    entry.setAttempts(entry.getAttempts() + 1);
    entry.setUpdatedAt(Instant.now());
    Map<String, Object> response =
        delivery.queue(
            entry.getOrganizationId(),
            entry.getChannel() == null ? "IN_APP" : entry.getChannel(),
            blankTo(entry.getRecipient(), "principal"),
            entry.getSubject(),
            entry.getBody(),
            "att-escalation-" + entry.getId());
    String deliveryStatus = String.valueOf(response.getOrDefault("status", "UNKNOWN"));
    if ("FAILED".equalsIgnoreCase(deliveryStatus) || "UNKNOWN".equalsIgnoreCase(deliveryStatus)) {
      entry.setStatus(AttendancePendingEscalationEntity.STATUS_FAILED);
      entry.setLastError(truncate(String.valueOf(response.get("error")), 512));
    } else {
      entry.setStatus(AttendancePendingEscalationEntity.STATUS_SENT);
      entry.setEscalatedAt(Instant.now());
      entry.setLastError(null);
    }
    return repository.save(entry);
  }

  private static Map<String, Object> toDto(AttendancePendingEscalationEntity row) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", row.getId().toString());
    dto.put("sectionId", row.getSectionId().toString());
    dto.put("sectionLabel", row.getSectionLabel());
    dto.put("attendanceDate", row.getAttendanceDate().toString());
    dto.put("status", row.getStatus());
    dto.put("attempts", row.getAttempts());
    return dto;
  }

  private static UUID parseUuid(Object raw) {
    if (raw == null) {
      return null;
    }
    try {
      return UUID.fromString(String.valueOf(raw).trim());
    } catch (Exception ex) {
      return null;
    }
  }

  private static String blankTo(String raw, String fallback) {
    return raw == null || raw.isBlank() ? fallback : raw.trim();
  }

  private static String truncate(String raw, int max) {
    if (raw == null) {
      return null;
    }
    return raw.length() <= max ? raw : raw.substring(0, max);
  }
}
