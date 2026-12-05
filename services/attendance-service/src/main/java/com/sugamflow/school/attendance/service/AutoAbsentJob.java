package com.sugamflow.school.attendance.service;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Marks unmarked students/staff absent after configured clock times (every 5 minutes). */
@Component
public class AutoAbsentJob {

  private static final Logger log = LoggerFactory.getLogger(AutoAbsentJob.class);

  private final AutoAbsentService autoAbsent;

  public AutoAbsentJob(AutoAbsentService autoAbsent) {
    this.autoAbsent = autoAbsent;
  }

  @Scheduled(
      initialDelayString = "${school.attendance.auto-absent-initial-ms:120000}",
      fixedDelayString = "${school.attendance.auto-absent-ms:300000}")
  public void run() {
    try {
      Map<String, Object> result = autoAbsent.runAllTenants();
      int students = ((Number) result.getOrDefault("studentsMarked", 0)).intValue();
      int staff = ((Number) result.getOrDefault("staffMarked", 0)).intValue();
      if (students > 0 || staff > 0) {
        log.info(
            "Auto-absent marked students={} staff={} scopes={}",
            students,
            staff,
            result.get("tenantScopes"));
      }
    } catch (Exception ex) {
      log.warn("Auto-absent job failed: {}", ex.getMessage());
    }
  }
}
