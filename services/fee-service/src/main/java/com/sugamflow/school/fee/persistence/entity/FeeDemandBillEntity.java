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
@Table(name = "fee_demand_bill")
public class FeeDemandBillEntity {

  @Id private UUID id;

  @Column(name = "batch_id", nullable = false)
  private UUID batchId;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "branch_id", length = 64)
  private String branchId;

  @Column(name = "academic_session_id", length = 64)
  private String academicSessionId;

  @Column(name = "student_ref", nullable = false, length = 128)
  private String studentRef;

  @Column(name = "admission_no", length = 64)
  private String admissionNo;

  @Column(name = "student_name", length = 191)
  private String studentName;

  @Column(name = "class_section", length = 128)
  private String classSection;

  @Column(name = "period_key", nullable = false, length = 128)
  private String periodKey;

  @Column(name = "structure_key", length = 128)
  private String structureKey;

  @Column(name = "finance_txn_id")
  private UUID financeTxnId;

  @Column(name = "collection_id")
  private UUID collectionId;

  @Column(nullable = false, precision = 12, scale = 2)
  private BigDecimal amount = BigDecimal.ZERO;

  @Column(nullable = false, length = 8)
  private String currency = "INR";

  @Column(nullable = false, length = 32)
  private String status = "CREATED";

  @Column(name = "pdf_status", nullable = false, length = 32)
  private String pdfStatus = "NONE";

  @Column(name = "whatsapp_status", nullable = false, length = 32)
  private String whatsappStatus = "NONE";

  @Column(name = "guardian_mobile", length = 32)
  private String guardianMobile;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "pdf_document", columnDefinition = "jsonb")
  private Map<String, Object> pdfDocument;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(nullable = false, columnDefinition = "jsonb")
  private Map<String, Object> payload = new LinkedHashMap<>();

  @Column(name = "created_at", nullable = false)
  private Instant createdAt = Instant.now();

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt = Instant.now();

  public UUID getId() { return id; }
  public void setId(UUID id) { this.id = id; }
  public UUID getBatchId() { return batchId; }
  public void setBatchId(UUID batchId) { this.batchId = batchId; }
  public String getOrganizationId() { return organizationId; }
  public void setOrganizationId(String organizationId) { this.organizationId = organizationId; }
  public String getBranchId() { return branchId; }
  public void setBranchId(String branchId) { this.branchId = branchId; }
  public String getAcademicSessionId() { return academicSessionId; }
  public void setAcademicSessionId(String academicSessionId) { this.academicSessionId = academicSessionId; }
  public String getStudentRef() { return studentRef; }
  public void setStudentRef(String studentRef) { this.studentRef = studentRef; }
  public String getAdmissionNo() { return admissionNo; }
  public void setAdmissionNo(String admissionNo) { this.admissionNo = admissionNo; }
  public String getStudentName() { return studentName; }
  public void setStudentName(String studentName) { this.studentName = studentName; }
  public String getClassSection() { return classSection; }
  public void setClassSection(String classSection) { this.classSection = classSection; }
  public String getPeriodKey() { return periodKey; }
  public void setPeriodKey(String periodKey) { this.periodKey = periodKey; }
  public String getStructureKey() { return structureKey; }
  public void setStructureKey(String structureKey) { this.structureKey = structureKey; }
  public UUID getFinanceTxnId() { return financeTxnId; }
  public void setFinanceTxnId(UUID financeTxnId) { this.financeTxnId = financeTxnId; }
  public UUID getCollectionId() { return collectionId; }
  public void setCollectionId(UUID collectionId) { this.collectionId = collectionId; }
  public BigDecimal getAmount() { return amount; }
  public void setAmount(BigDecimal amount) { this.amount = amount; }
  public String getCurrency() { return currency; }
  public void setCurrency(String currency) { this.currency = currency; }
  public String getStatus() { return status; }
  public void setStatus(String status) { this.status = status; }
  public String getPdfStatus() { return pdfStatus; }
  public void setPdfStatus(String pdfStatus) { this.pdfStatus = pdfStatus; }
  public String getWhatsappStatus() { return whatsappStatus; }
  public void setWhatsappStatus(String whatsappStatus) { this.whatsappStatus = whatsappStatus; }
  public String getGuardianMobile() { return guardianMobile; }
  public void setGuardianMobile(String guardianMobile) { this.guardianMobile = guardianMobile; }
  public Map<String, Object> getPdfDocument() { return pdfDocument; }
  public void setPdfDocument(Map<String, Object> pdfDocument) { this.pdfDocument = pdfDocument; }
  public Map<String, Object> getPayload() { return payload; }
  public void setPayload(Map<String, Object> payload) {
    this.payload = payload == null ? new LinkedHashMap<>() : payload;
  }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
  public Instant getUpdatedAt() { return updatedAt; }
  public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
