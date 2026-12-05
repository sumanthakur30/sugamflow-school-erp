package com.sugamflow.school.student.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "certificate_number_series")
public class CertificateNumberSeriesEntity {

  @Id private UUID id;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "series_key", nullable = false, length = 64)
  private String seriesKey;

  @Column(nullable = false, length = 32)
  private String prefix;

  @Column(name = "include_session", nullable = false)
  private boolean includeSession = true;

  @Column(name = "pad_width", nullable = false)
  private int padWidth = 4;

  @Column(name = "next_seq", nullable = false)
  private long nextSeq = 1L;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt = Instant.now();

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

  public String getSeriesKey() {
    return seriesKey;
  }

  public void setSeriesKey(String seriesKey) {
    this.seriesKey = seriesKey;
  }

  public String getPrefix() {
    return prefix;
  }

  public void setPrefix(String prefix) {
    this.prefix = prefix;
  }

  public boolean isIncludeSession() {
    return includeSession;
  }

  public void setIncludeSession(boolean includeSession) {
    this.includeSession = includeSession;
  }

  public int getPadWidth() {
    return padWidth;
  }

  public void setPadWidth(int padWidth) {
    this.padWidth = padWidth;
  }

  public long getNextSeq() {
    return nextSeq;
  }

  public void setNextSeq(long nextSeq) {
    this.nextSeq = nextSeq;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public void setCreatedAt(Instant createdAt) {
    this.createdAt = createdAt;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  public void setUpdatedAt(Instant updatedAt) {
    this.updatedAt = updatedAt;
  }
}
