package com.sugamflow.school.attendance.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Dispatches queued pending-attendance escalations after cutoff. */
@Component
public class PendingAttendanceEscalationJob {

  private static final Logger log = LoggerFactory.getLogger(PendingAttendanceEscalationJob.class);

  private final PendingAttendanceEscalationService escalations;

  public PendingAttendanceEscalationJob(PendingAttendanceEscalationService escalations) {
    this.escalations = escalations;
  }

  @Scheduled(
      initialDelayString = "${school.attendance.escalation-initial-ms:90000}",
      fixedDelayString = "${school.attendance.escalation-ms:180000}")
  public void run() {
    try {
      int sent = escalations.dispatchPending();
      if (sent > 0) {
        log.info("Dispatched {} pending-attendance escalations", sent);
      }
    } catch (Exception ex) {
      log.warn("Pending attendance escalation job failed: {}", ex.getMessage());
    }
  }
}
