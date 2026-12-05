package com.sugamflow.school.workflow.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "workflow_task")
public class WorkflowTaskEntity {

  @Id private UUID id;

  @Column(name = "instance_id", nullable = false)
  private UUID instanceId;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "step_sequence", nullable = false)
  private int stepSequence;

  @Column(name = "step_name", length = 128)
  private String stepName;

  @Column(name = "assignee_role", nullable = false, length = 64)
  private String assigneeRole;

  @Column(name = "assignee_user_id", length = 128)
  private String assigneeUserId;

  @Column(nullable = false, length = 32)
  private String status;

  @Column(length = 32)
  private String decision;

  @Column(columnDefinition = "text")
  private String remarks;

  @Column(name = "sla_due_at")
  private Instant slaDueAt;

  @Column(name = "escalated_at")
  private Instant escalatedAt;

  @Column(name = "escalated_to_role", length = 64)
  private String escalatedToRole;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt = Instant.now();

  @Column(name = "decided_at")
  private Instant decidedAt;

  @Column(name = "decided_by", length = 128)
  private String decidedBy;

  public UUID getId() {
    return id;
  }

  public void setId(UUID id) {
    this.id = id;
  }

  public UUID getInstanceId() {
    return instanceId;
  }

  public void setInstanceId(UUID instanceId) {
    this.instanceId = instanceId;
  }

  public String getOrganizationId() {
    return organizationId;
  }

  public void setOrganizationId(String organizationId) {
    this.organizationId = organizationId;
  }

  public int getStepSequence() {
    return stepSequence;
  }

  public void setStepSequence(int stepSequence) {
    this.stepSequence = stepSequence;
  }

  public String getStepName() {
    return stepName;
  }

  public void setStepName(String stepName) {
    this.stepName = stepName;
  }

  public String getAssigneeRole() {
    return assigneeRole;
  }

  public void setAssigneeRole(String assigneeRole) {
    this.assigneeRole = assigneeRole;
  }

  public String getAssigneeUserId() {
    return assigneeUserId;
  }

  public void setAssigneeUserId(String assigneeUserId) {
    this.assigneeUserId = assigneeUserId;
  }

  public String getStatus() {
    return status;
  }

  public void setStatus(String status) {
    this.status = status;
  }

  public String getDecision() {
    return decision;
  }

  public void setDecision(String decision) {
    this.decision = decision;
  }

  public String getRemarks() {
    return remarks;
  }

  public void setRemarks(String remarks) {
    this.remarks = remarks;
  }

  public Instant getSlaDueAt() {
    return slaDueAt;
  }

  public void setSlaDueAt(Instant slaDueAt) {
    this.slaDueAt = slaDueAt;
  }

  public Instant getEscalatedAt() {
    return escalatedAt;
  }

  public void setEscalatedAt(Instant escalatedAt) {
    this.escalatedAt = escalatedAt;
  }

  public String getEscalatedToRole() {
    return escalatedToRole;
  }

  public void setEscalatedToRole(String escalatedToRole) {
    this.escalatedToRole = escalatedToRole;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public void setCreatedAt(Instant createdAt) {
    this.createdAt = createdAt;
  }

  public Instant getDecidedAt() {
    return decidedAt;
  }

  public void setDecidedAt(Instant decidedAt) {
    this.decidedAt = decidedAt;
  }

  public String getDecidedBy() {
    return decidedBy;
  }

  public void setDecidedBy(String decidedBy) {
    this.decidedBy = decidedBy;
  }
}
