package com.sugamflow.school.fee.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "fee_demand_bill_batch")
public class FeeDemandBillBatchEntity {

  @Id private UUID id;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "branch_id", length = 64)
  private String branchId;

  @Column(name = "academic_session_id", length = 64)
  private String academicSessionId;

  @Column(name = "period_key", nullable = false, length = 128)
  private String periodKey;

  @Column(name = "structure_key", length = 128)
  private String structureKey;

  @Column(name = "class_section", length = 128)
  private String classSection;

  @Column(nullable = false, length = 32)
  private String status = "CREATED";

  @Column(name = "total_bills", nullable = false)
  private int totalBills;

  @Column(name = "total_amount", nullable = false, precision = 14, scale = 2)
  private BigDecimal totalAmount = BigDecimal.ZERO;

  @Column(name = "generated_pdf", nullable = false)
  private boolean generatedPdf;

  @Column(name = "dispatched_whatsapp", nullable = false)
  private boolean dispatchedWhatsapp;

  @Column(name = "idempotency_key", length = 128)
  private String idempotencyKey;

  @Column(name = "created_by", length = 128)
  private String createdBy;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt = Instant.now();

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt = Instant.now();

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(nullable = false, columnDefinition = "jsonb")
  private Map<String, Object> payload = new LinkedHashMap<>();

  public UUID getId() { return id; }
  public void setId(UUID id) { this.id = id; }
  public String getOrganizationId() { return organizationId; }
  public void setOrganizationId(String organizationId) { this.organizationId = organizationId; }
  public String getBranchId() { return branchId; }
  public void setBranchId(String branchId) { this.branchId = branchId; }
  public String getAcademicSessionId() { return academicSessionId; }
  public void setAcademicSessionId(String academicSessionId) { this.academicSessionId = academicSessionId; }
  public String getPeriodKey() { return periodKey; }
  public void setPeriodKey(String periodKey) { this.periodKey = periodKey; }
  public String getStructureKey() { return structureKey; }
  public void setStructureKey(String structureKey) { this.structureKey = structureKey; }
  public String getClassSection() { return classSection; }
  public void setClassSection(String classSection) { this.classSection = classSection; }
  public String getStatus() { return status; }
  public void setStatus(String status) { this.status = status; }
  public int getTotalBills() { return totalBills; }
  public void setTotalBills(int totalBills) { this.totalBills = totalBills; }
  public BigDecimal getTotalAmount() { return totalAmount; }
  public void setTotalAmount(BigDecimal totalAmount) { this.totalAmount = totalAmount; }
  public boolean isGeneratedPdf() { return generatedPdf; }
  public void setGeneratedPdf(boolean generatedPdf) { this.generatedPdf = generatedPdf; }
  public boolean isDispatchedWhatsapp() { return dispatchedWhatsapp; }
  public void setDispatchedWhatsapp(boolean dispatchedWhatsapp) { this.dispatchedWhatsapp = dispatchedWhatsapp; }
  public String getIdempotencyKey() { return idempotencyKey; }
  public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }
  public String getCreatedBy() { return createdBy; }
  public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
  public Instant getUpdatedAt() { return updatedAt; }
  public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
  public Map<String, Object> getPayload() { return payload; }
  public void setPayload(Map<String, Object> payload) {
    this.payload = payload == null ? new LinkedHashMap<>() : payload;
  }
}
