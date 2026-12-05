package com.sugamflow.school.academic.persistence.entity;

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
@Table(name = "student_course_registration")
public class StudentCourseRegistrationEntity {

  @Id private UUID id;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "branch_id", length = 64)
  private String branchId;

  @Column(name = "academic_session_id", length = 64)
  private String academicSessionId;

  @Column(name = "student_id", nullable = false)
  private UUID studentId;

  @Column(name = "course_id", nullable = false)
  private UUID courseId;

  @Column(name = "term_id")
  private UUID termId;

  @Column(name = "cohort_id")
  private UUID cohortId;

  @Column(name = "registration_status", nullable = false, length = 32)
  private String registrationStatus = "REGISTERED";

  @Column(name = "registered_at", nullable = false)
  private Instant registeredAt = Instant.now();

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(nullable = false, columnDefinition = "jsonb")
  private Map<String, Object> attributes = new LinkedHashMap<>();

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
  public UUID getStudentId() { return studentId; }
  public void setStudentId(UUID studentId) { this.studentId = studentId; }
  public UUID getCourseId() { return courseId; }
  public void setCourseId(UUID courseId) { this.courseId = courseId; }
  public UUID getTermId() { return termId; }
  public void setTermId(UUID termId) { this.termId = termId; }
  public UUID getCohortId() { return cohortId; }
  public void setCohortId(UUID cohortId) { this.cohortId = cohortId; }
  public String getRegistrationStatus() { return registrationStatus; }
  public void setRegistrationStatus(String registrationStatus) { this.registrationStatus = registrationStatus; }
  public Instant getRegisteredAt() { return registeredAt; }
  public void setRegisteredAt(Instant registeredAt) { this.registeredAt = registeredAt; }
  public Map<String, Object> getAttributes() { return attributes; }
  public void setAttributes(Map<String, Object> attributes) { this.attributes = attributes; }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
  public Instant getUpdatedAt() { return updatedAt; }
  public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
