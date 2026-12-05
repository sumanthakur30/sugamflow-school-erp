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
@Table(name = "fee_followup_task")
public class FeeFollowUpTaskEntity {

  @Id private UUID id;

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

  @Column(name = "period_key", length = 128)
  private String periodKey;

  @Column(precision = 12, scale = 2)
  private BigDecimal amount;

  @Column(nullable = false, length = 20)
  private String channel = "WHATSAPP";

  @Column(nullable = false, length = 32)
  private String status = "OPEN";

  @Column(name = "due_at")
  private Instant dueAt;

  @Column(name = "snooze_until")
  private Instant snoozeUntil;

  @Column(name = "assigned_to", length = 128)
  private String assignedTo;

  @Column(name = "last_contacted_at")
  private Instant lastContactedAt;

  @Column(columnDefinition = "text")
  private String notes;

  @Column(name = "source_collection_id")
  private UUID sourceCollectionId;

  @Column(name = "source_demand_bill_id")
  private UUID sourceDemandBillId;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(nullable = false, columnDefinition = "jsonb")
  private Map<String, Object> payload = new LinkedHashMap<>();

  @Column(name = "created_at", nullable = false)
  private Instant createdAt = Instant.now();

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt = Instant.now();

  public UUID getId() { return id; }
  public void setId(UUID id) { this.id = id; }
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
  public BigDecimal getAmount() { return amount; }
  public void setAmount(BigDecimal amount) { this.amount = amount; }
  public String getChannel() { return channel; }
  public void setChannel(String channel) { this.channel = channel; }
  public String getStatus() { return status; }
  public void setStatus(String status) { this.status = status; }
  public Instant getDueAt() { return dueAt; }
  public void setDueAt(Instant dueAt) { this.dueAt = dueAt; }
  public Instant getSnoozeUntil() { return snoozeUntil; }
  public void setSnoozeUntil(Instant snoozeUntil) { this.snoozeUntil = snoozeUntil; }
  public String getAssignedTo() { return assignedTo; }
  public void setAssignedTo(String assignedTo) { this.assignedTo = assignedTo; }
  public Instant getLastContactedAt() { return lastContactedAt; }
  public void setLastContactedAt(Instant lastContactedAt) { this.lastContactedAt = lastContactedAt; }
  public String getNotes() { return notes; }
  public void setNotes(String notes) { this.notes = notes; }
  public UUID getSourceCollectionId() { return sourceCollectionId; }
  public void setSourceCollectionId(UUID sourceCollectionId) { this.sourceCollectionId = sourceCollectionId; }
  public UUID getSourceDemandBillId() { return sourceDemandBillId; }
  public void setSourceDemandBillId(UUID sourceDemandBillId) { this.sourceDemandBillId = sourceDemandBillId; }
  public Map<String, Object> getPayload() { return payload; }
  public void setPayload(Map<String, Object> payload) {
    this.payload = payload == null ? new LinkedHashMap<>() : payload;
  }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
  public Instant getUpdatedAt() { return updatedAt; }
  public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
