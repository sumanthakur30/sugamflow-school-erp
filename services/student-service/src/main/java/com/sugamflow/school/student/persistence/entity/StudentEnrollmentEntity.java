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

/**
 * Immutable academic placement snapshot written before promote/rollover mutates the student
 * record (SPM-8 / D8). Rows are append-only — never deleted.
 */
@Entity
@Table(name = "student_enrollment")
public class StudentEnrollmentEntity {

  @Id private UUID id;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "branch_id", length = 64)
  private String branchId;

  @Column(name = "student_id", nullable = false)
  private UUID studentId;

  /** Session of the placement being preserved (prior / from placement). */
  @Column(name = "academic_session_id", length = 64)
  private String academicSessionId;

  @Column(name = "class_value", length = 128)
  private String classValue;

  @Column(name = "section_value", length = 64)
  private String sectionValue;

  /** Raw class field as stored on the student at snapshot time (e.g. Grade 8-A). */
  @Column(name = "class_section", length = 192)
  private String classSection;

  @Column(name = "student_status", length = 32)
  private String studentStatus;

  @Column(name = "trigger_event", nullable = false, length = 32)
  private String triggerEvent;

  @Column(name = "from_session", length = 64)
  private String fromSession;

  @Column(name = "to_session", length = 64)
  private String toSession;

  @Column(name = "from_class", length = 128)
  private String fromClass;

  @Column(name = "to_class", length = 128)
  private String toClass;

  @Column(name = "lifecycle_event_id")
  private UUID lifecycleEventId;

  @Column(name = "migration_run_id")
  private UUID migrationRunId;

  @Column(name = "actor_user_id", length = 128)
  private String actorUserId;

  @Column(length = 512)
  private String reason;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(nullable = false, columnDefinition = "jsonb")
  private Map<String, Object> payload = new LinkedHashMap<>();

  @Column(name = "created_at", nullable = false)
  private Instant createdAt = Instant.now();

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

  public UUID getStudentId() {
    return studentId;
  }

  public void setStudentId(UUID studentId) {
    this.studentId = studentId;
  }

  public String getAcademicSessionId() {
    return academicSessionId;
  }

  public void setAcademicSessionId(String academicSessionId) {
    this.academicSessionId = academicSessionId;
  }

  public String getClassValue() {
    return classValue;
  }

  public void setClassValue(String classValue) {
    this.classValue = classValue;
  }

  public String getSectionValue() {
    return sectionValue;
  }

  public void setSectionValue(String sectionValue) {
    this.sectionValue = sectionValue;
  }

  public String getClassSection() {
    return classSection;
  }

  public void setClassSection(String classSection) {
    this.classSection = classSection;
  }

  public String getStudentStatus() {
    return studentStatus;
  }

  public void setStudentStatus(String studentStatus) {
    this.studentStatus = studentStatus;
  }

  public String getTriggerEvent() {
    return triggerEvent;
  }

  public void setTriggerEvent(String triggerEvent) {
    this.triggerEvent = triggerEvent;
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

  public String getFromClass() {
    return fromClass;
  }

  public void setFromClass(String fromClass) {
    this.fromClass = fromClass;
  }

  public String getToClass() {
    return toClass;
  }

  public void setToClass(String toClass) {
    this.toClass = toClass;
  }

  public UUID getLifecycleEventId() {
    return lifecycleEventId;
  }

  public void setLifecycleEventId(UUID lifecycleEventId) {
    this.lifecycleEventId = lifecycleEventId;
  }

  public UUID getMigrationRunId() {
    return migrationRunId;
  }

  public void setMigrationRunId(UUID migrationRunId) {
    this.migrationRunId = migrationRunId;
  }

  public String getActorUserId() {
    return actorUserId;
  }

  public void setActorUserId(String actorUserId) {
    this.actorUserId = actorUserId;
  }

  public String getReason() {
    return reason;
  }

  public void setReason(String reason) {
    this.reason = reason;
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
}
