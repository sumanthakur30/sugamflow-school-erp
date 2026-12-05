package com.sugamflow.school.student.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "migration_run")
public class MigrationRunEntity {

  @Id private UUID id;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "branch_id", length = 64)
  private String branchId;

  @Column(name = "run_type", nullable = false, length = 32)
  private String runType;

  @Column(name = "from_session", length = 64)
  private String fromSession;

  @Column(name = "to_session", length = 64)
  private String toSession;

  @Column(name = "from_classes", length = 512)
  private String fromClasses;

  @Column(name = "from_sections", length = 512)
  private String fromSections;

  @Column(name = "to_classes", length = 512)
  private String toClasses;

  @Column(name = "to_sections", length = 512)
  private String toSections;

  @Column(name = "total_students", nullable = false)
  private int totalStudents;

  @Column(name = "actor_user_id", length = 128)
  private String actorUserId;

  @Column(name = "actor_role", length = 64)
  private String actorRole;

  @Column(name = "actor_label", length = 256)
  private String actorLabel;

  @Column(length = 512)
  private String reason;

  @Column(nullable = false, length = 32)
  private String status = "COMPLETED";

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(nullable = false, columnDefinition = "jsonb")
  private Map<String, Object> payload = new LinkedHashMap<>();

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

  public String getBranchId() {
    return branchId;
  }

  public void setBranchId(String branchId) {
    this.branchId = branchId;
  }

  public String getRunType() {
    return runType;
  }

  public void setRunType(String runType) {
    this.runType = runType;
  }

  public String getFromSession() {
    return fromSession;
  }

  public void setFromSession(String fromSession) {
    this.fromSession = fromSession;
  }

  public String getToSession() {
    return toSession;
  }

  public void setToSession(String toSession) {
    this.toSession = toSession;
  }

  public String getFromClasses() {
    return fromClasses;
  }

  public void setFromClasses(String fromClasses) {
    this.fromClasses = fromClasses;
  }

  public String getFromSections() {
    return fromSections;
  }

  public void setFromSections(String fromSections) {
    this.fromSections = fromSections;
  }

  public String getToClasses() {
    return toClasses;
  }

  public void setToClasses(String toClasses) {
    this.toClasses = toClasses;
  }

  public String getToSections() {
    return toSections;
  }

  public void setToSections(String toSections) {
    this.toSections = toSections;
  }

  public int getTotalStudents() {
    return totalStudents;
  }

  public void setTotalStudents(int totalStudents) {
    this.totalStudents = totalStudents;
  }

  public String getActorUserId() {
    return actorUserId;
  }

  public void setActorUserId(String actorUserId) {
    this.actorUserId = actorUserId;
  }

  public String getActorRole() {
    return actorRole;
  }

  public void setActorRole(String actorRole) {
    this.actorRole = actorRole;
  }

  public String getActorLabel() {
    return actorLabel;
  }

  public void setActorLabel(String actorLabel) {
    this.actorLabel = actorLabel;
  }

  public String getReason() {
    return reason;
  }

  public void setReason(String reason) {
    this.reason = reason;
  }

  public String getStatus() {
    return status;
  }

  public void setStatus(String status) {
    this.status = status;
  }

  public Map<String, Object> getPayload() {
    return payload;
  }

  public void setPayload(Map<String, Object> payload) {
    this.payload = payload;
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
