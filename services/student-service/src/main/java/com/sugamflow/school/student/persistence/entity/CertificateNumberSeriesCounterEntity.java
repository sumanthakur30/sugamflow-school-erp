package com.sugamflow.school.student.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "certificate_number_series_counter")
public class CertificateNumberSeriesCounterEntity {

  @Id private UUID id;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "series_key", nullable = false, length = 64)
  private String seriesKey;

  @Column(name = "academic_session_id", nullable = false, length = 64)
  private String academicSessionId;

  @Column(name = "next_seq", nullable = false)
  private long nextSeq = 1L;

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

  public String getAcademicSessionId() {
    return academicSessionId;
  }

  public void setAcademicSessionId(String academicSessionId) {
    this.academicSessionId = academicSessionId;
  }

  public long getNextSeq() {
    return nextSeq;
  }

  public void setNextSeq(long nextSeq) {
    this.nextSeq = nextSeq;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  public void setUpdatedAt(Instant updatedAt) {
    this.updatedAt = updatedAt;
  }
}
