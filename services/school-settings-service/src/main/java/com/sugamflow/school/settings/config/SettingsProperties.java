package com.sugamflow.school.settings.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "settings")
public class SettingsProperties {

  private final Integrations integrations = new Integrations();
  private final Audit audit = new Audit();
  private final ScopeTiers scopeTiers = new ScopeTiers();

  public Integrations getIntegrations() {
    return integrations;
  }

  public Audit getAudit() {
    return audit;
  }

  public ScopeTiers getScopeTiers() {
    return scopeTiers;
  }

  /**
   * Settings Centre S7 switch. Off by default: module settings keep reading and writing exactly as
   * before. When on, {@code ?peek=true}, {@code ?tier=} writes and {@code DELETE ?tier=} become
   * available on {@code /api/config/modules/{moduleKey}}.
   */
  public static class ScopeTiers {
    private boolean enabled = false;

    public boolean isEnabled() {
      return enabled;
    }

    public void setEnabled(boolean enabled) {
      this.enabled = enabled;
    }
  }

  /** Config-change audit delivery to audit-service (bounded so writes never stall on audit). */
  public static class Audit {
    private int maxAttempts = 3;
    private long retryBackoffMs = 200;

    public int getMaxAttempts() {
      return maxAttempts;
    }

    public void setMaxAttempts(int maxAttempts) {
      this.maxAttempts = maxAttempts;
    }

    public long getRetryBackoffMs() {
      return retryBackoffMs;
    }

    public void setRetryBackoffMs(long retryBackoffMs) {
      this.retryBackoffMs = retryBackoffMs;
    }
  }

  public static class Integrations {
    private String auditBaseUrl = "http://localhost:8188";
    private String subscriptionBaseUrl = "http://localhost:8182";
    private String publicApiBaseUrl = "http://localhost:9090";
    private String studentBaseUrl = "http://localhost:8191";
    private String feeBaseUrl = "http://localhost:8190";
    private String attendanceBaseUrl = "http://localhost:8192";
    private String admissionBaseUrl = "http://localhost:8189";
    private String staffBaseUrl = "http://localhost:8198";
    private String academicBaseUrl = "http://localhost:8199";

    public String getAuditBaseUrl() {
      return auditBaseUrl;
    }

    public void setAuditBaseUrl(String auditBaseUrl) {
      this.auditBaseUrl = auditBaseUrl;
    }

    public String getSubscriptionBaseUrl() {
      return subscriptionBaseUrl;
    }

    public void setSubscriptionBaseUrl(String subscriptionBaseUrl) {
      this.subscriptionBaseUrl = subscriptionBaseUrl;
    }

    public String getPublicApiBaseUrl() {
      return publicApiBaseUrl;
    }

    public void setPublicApiBaseUrl(String publicApiBaseUrl) {
      this.publicApiBaseUrl = publicApiBaseUrl;
    }

    public String getStudentBaseUrl() {
      return studentBaseUrl;
    }

    public void setStudentBaseUrl(String studentBaseUrl) {
      this.studentBaseUrl = studentBaseUrl;
    }

    public String getFeeBaseUrl() {
      return feeBaseUrl;
    }

    public void setFeeBaseUrl(String feeBaseUrl) {
      this.feeBaseUrl = feeBaseUrl;
    }

    public String getAttendanceBaseUrl() {
      return attendanceBaseUrl;
    }

    public void setAttendanceBaseUrl(String attendanceBaseUrl) {
      this.attendanceBaseUrl = attendanceBaseUrl;
    }

    public String getAdmissionBaseUrl() {
      return admissionBaseUrl;
    }

    public void setAdmissionBaseUrl(String admissionBaseUrl) {
      this.admissionBaseUrl = admissionBaseUrl;
    }

    public String getStaffBaseUrl() {
      return staffBaseUrl;
    }

    public void setStaffBaseUrl(String staffBaseUrl) {
      this.staffBaseUrl = staffBaseUrl;
    }

    public String getAcademicBaseUrl() {
      return academicBaseUrl;
    }

    public void setAcademicBaseUrl(String academicBaseUrl) {
      this.academicBaseUrl = academicBaseUrl;
    }
  }
}

