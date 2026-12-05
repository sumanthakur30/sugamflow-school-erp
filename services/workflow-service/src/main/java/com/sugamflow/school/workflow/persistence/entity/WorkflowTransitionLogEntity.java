package com.sugamflow.school.workflow.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "workflow_transition_log")
public class WorkflowTransitionLogEntity {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "instance_id", nullable = false)
  private UUID instanceId;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "task_id")
  private UUID taskId;

  @Column(name = "from_step_sequence")
  private Integer fromStepSequence;

  @Column(name = "to_step_sequence")
  private Integer toStepSequence;

  @Column(nullable = false, length = 64)
  private String action;

  @Column(name = "actor_user_id", length = 128)
  private String actorUserId;

  @Column(name = "actor_role", length = 64)
  private String actorRole;

  @Column(columnDefinition = "text")
  private String remarks;

  @Column(name = "rule_matched", length = 256)
  private String ruleMatched;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(nullable = false, columnDefinition = "jsonb")
  private Map<String, Object> payload = new LinkedHashMap<>();

  @Column(name = "created_at", nullable = false)
  private Instant createdAt = Instant.now();

  public Long getId() {
    return id;
  }

  public void setId(Long id) {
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

  public UUID getTaskId() {
    return taskId;
  }

  public void setTaskId(UUID taskId) {
    this.taskId = taskId;
  }

  public Integer getFromStepSequence() {
    return fromStepSequence;
  }

  public void setFromStepSequence(Integer fromStepSequence) {
    this.fromStepSequence = fromStepSequence;
  }

  public Integer getToStepSequence() {
    return toStepSequence;
  }

  public void setToStepSequence(Integer toStepSequence) {
    this.toStepSequence = toStepSequence;
  }

  public String getAction() {
    return action;
  }

  public void setAction(String action) {
    this.action = action;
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

  public String getRemarks() {
    return remarks;
  }

  public void setRemarks(String remarks) {
    this.remarks = remarks;
  }

  public String getRuleMatched() {
    return ruleMatched;
  }

  public void setRuleMatched(String ruleMatched) {
    this.ruleMatched = ruleMatched;
  }

  public Map<String, Object> getPayload() {
    return payload;
  }

  public void setPayload(Map<String, Object> payload) {
    this.payload = payload == null ? new LinkedHashMap<>() : payload;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public void setCreatedAt(Instant createdAt) {
    this.createdAt = createdAt;
  }
}
