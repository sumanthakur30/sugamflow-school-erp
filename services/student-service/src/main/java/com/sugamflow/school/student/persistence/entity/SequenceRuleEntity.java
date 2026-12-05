package com.sugamflow.school.student.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "sequence_rule")
public class SequenceRuleEntity {

  @Id private UUID id;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "branch_id", length = 64)
  private String branchId;

  @Column(name = "academic_session_id", length = 64)
  private String academicSessionId;

  @Column(name = "sequence_key", nullable = false, length = 64)
  private String sequenceKey;

  @Column(nullable = false, length = 32)
  private String prefix = "";

  @Column(nullable = false, length = 8)
  private String separator = "-";

  @Column(name = "year_digits", nullable = false)
  private int yearDigits = 4;

  @Column(name = "include_branch", nullable = false)
  private boolean includeBranch = true;

  @Column(name = "zero_pad_width", nullable = false)
  private int zeroPadWidth = 4;

  @Column(name = "reset_each_session", nullable = false)
  private boolean resetEachSession = true;

  @Column(nullable = false)
  private boolean enabled = true;

  @Column(name = "sample_preview", length = 128)
  private String samplePreview;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt = Instant.now();

  public UUID getId() {
    return id;
  }

  public void setId(UUID id) {
    this.id = id;
  }

  public String getOrganizationId() {
    return organizationId;
  }

  public void setOrganizationId(String organizationId) {
    this.organizationId = organizationId;
  }

  public String getBranchId() {
    return branchId;
  }

  public void setBranchId(String branchId) {
    this.branchId = branchId;
  }

  public String getAcademicSessionId() {
    return academicSessionId;
  }

  public void setAcademicSessionId(String academicSessionId) {
    this.academicSessionId = academicSessionId;
  }

  public String getSequenceKey() {
    return sequenceKey;
  }

  public void setSequenceKey(String sequenceKey) {
    this.sequenceKey = sequenceKey;
  }

  public String getPrefix() {
    return prefix;
  }

  public void setPrefix(String prefix) {
    this.prefix = prefix != null ? prefix : "";
  }

  public String getSeparator() {
    return separator;
  }

  public void setSeparator(String separator) {
    this.separator = separator != null ? separator : "-";
  }

  public int getYearDigits() {
    return yearDigits;
  }

  public void setYearDigits(int yearDigits) {
    this.yearDigits = yearDigits;
  }

  public boolean isIncludeBranch() {
    return includeBranch;
  }

  public void setIncludeBranch(boolean includeBranch) {
    this.includeBranch = includeBranch;
  }

  public int getZeroPadWidth() {
    return zeroPadWidth;
  }

  public void setZeroPadWidth(int zeroPadWidth) {
    this.zeroPadWidth = zeroPadWidth;
  }

  public boolean isResetEachSession() {
    return resetEachSession;
  }

  public void setResetEachSession(boolean resetEachSession) {
    this.resetEachSession = resetEachSession;
  }

  public boolean isEnabled() {
    return enabled;
  }

  public void setEnabled(boolean enabled) {
    this.enabled = enabled;
  }

  public String getSamplePreview() {
    return samplePreview;
  }

  public void setSamplePreview(String samplePreview) {
    this.samplePreview = samplePreview;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  public void setUpdatedAt(Instant updatedAt) {
    this.updatedAt = updatedAt;
  }
}