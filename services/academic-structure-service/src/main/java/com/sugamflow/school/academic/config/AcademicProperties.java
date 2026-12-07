package com.sugamflow.school.academic.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "academic")
public class AcademicProperties {

  private final Integrations integrations = new Integrations();

  public Integrations getIntegrations() {
    return integrations;
  }

  public static class Integrations {
    private String subscriptionBaseUrl = "http://localhost:8182";
    private String settingsBaseUrl = "http://localhost:8181";
    private String studentBaseUrl = "http://localhost:8191";
    private String attendanceBaseUrl = "http://localhost:8192";
    private String examBaseUrl = "http://localhost:8193";

    public String getSubscriptionBaseUrl() {
      return subscriptionBaseUrl;
    }

    public void setSubscriptionBaseUrl(String subscriptionBaseUrl) {
      this.subscriptionBaseUrl = subscriptionBaseUrl;
    }

    public String getSettingsBaseUrl() {
      return settingsBaseUrl;
    }

    public void setSettingsBaseUrl(String settingsBaseUrl) {
      this.settingsBaseUrl = settingsBaseUrl;
    }

    public String getStudentBaseUrl() {
      return studentBaseUrl;
    }

    public void setStudentBaseUrl(String studentBaseUrl) {
      this.studentBaseUrl = studentBaseUrl;
    }

    public String getAttendanceBaseUrl() {
      return attendanceBaseUrl;
    }

    public void setAttendanceBaseUrl(String attendanceBaseUrl) {
      this.attendanceBaseUrl = attendanceBaseUrl;
    }

    public String getExamBaseUrl() {
      return examBaseUrl;
    }

    public void setExamBaseUrl(String examBaseUrl) {
      this.examBaseUrl = examBaseUrl;
    }
  }
}
