package com.sugamflow.school.workflow.persistence.entity;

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
@Table(name = "workflow_instance")
public class WorkflowInstanceEntity {

  @Id private UUID id;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "branch_id", length = 64)
  private String branchId;

  @Column(name = "academic_session_id", length = 64)
  private String academicSessionId;

  @Column(name = "workflow_key", nullable = false, length = 128)
  private String workflowKey;

  @Column(name = "entity_type", nullable = false, length = 64)
  private String entityType;

  @Column(name = "entity_id", nullable = false, length = 128)
  private String entityId;

  @Column(length = 512)
  private String title;

  @Column(nullable = false, length = 32)
  private String status;

  @Column(name = "current_step_sequence")
  private Integer currentStepSequence;

  @Column(name = "current_step_name", length = 128)
  private String currentStepName;

  @Column(name = "assignee_role", length = 64)
  private String assigneeRole;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "context_json", nullable = false, columnDefinition = "jsonb")
  private Map<String, Object> contextJson = new LinkedHashMap<>();

  @Column(name = "callback_url", length = 512)
  private String callbackUrl;

  @Column(name = "started_by", length = 128)
  private String startedBy;

  @Column(name = "started_at", nullable = false)
  private Instant startedAt = Instant.now();

  @Column(name = "completed_at")
  private Instant completedAt;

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

  public String getWorkflowKey() {
    return workflowKey;
  }

  public void setWorkflowKey(String workflowKey) {
    this.workflowKey = workflowKey;
  }

  public String getEntityType() {
    return entityType;
  }

  public void setEntityType(String entityType) {
    this.entityType = entityType;
  }

  public String getEntityId() {
    return entityId;
  }

  public void setEntityId(String entityId) {
    this.entityId = entityId;
  }

  public String getTitle() {
    return title;
  }

  public void setTitle(String title) {
    this.title = title;
  }

  public String getStatus() {
    return status;
  }

  public void setStatus(String status) {
    this.status = status;
  }

  public Integer getCurrentStepSequence() {
    return currentStepSequence;
  }

  public void setCurrentStepSequence(Integer currentStepSequence) {
    this.currentStepSequence = currentStepSequence;
  }

  public String getCurrentStepName() {
    return currentStepName;
  }

  public void setCurrentStepName(String currentStepName) {
    this.currentStepName = currentStepName;
  }

  public String getAssigneeRole() {
    return assigneeRole;
  }

  public void setAssigneeRole(String assigneeRole) {
    this.assigneeRole = assigneeRole;
  }

  public Map<String, Object> getContextJson() {
    return contextJson;
  }

  public void setContextJson(Map<String, Object> contextJson) {
    this.contextJson = contextJson == null ? new LinkedHashMap<>() : contextJson;
  }

  public String getCallbackUrl() {
    return callbackUrl;
  }

  public void setCallbackUrl(String callbackUrl) {
    this.callbackUrl = callbackUrl;
  }

  public String getStartedBy() {
    return startedBy;
  }

  public void setStartedBy(String startedBy) {
    this.startedBy = startedBy;
  }

  public Instant getStartedAt() {
    return startedAt;
  }

  public void setStartedAt(Instant startedAt) {
    this.startedAt = startedAt;
  }

  public Instant getCompletedAt() {
    return completedAt;
  }

  public void setCompletedAt(Instant completedAt) {
    this.completedAt = completedAt;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  public void setUpdatedAt(Instant updatedAt) {
    this.updatedAt = updatedAt;
  }
}
