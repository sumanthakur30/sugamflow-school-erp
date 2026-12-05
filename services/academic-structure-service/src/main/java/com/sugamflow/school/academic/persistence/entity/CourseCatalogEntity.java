package com.sugamflow.school.academic.persistence.entity;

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
@Table(name = "course_catalog")
public class CourseCatalogEntity {

  @Id private UUID id;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "branch_id", length = 64)
  private String branchId;

  @Column(name = "department_id")
  private UUID departmentId;

  @Column(name = "program_id")
  private UUID programId;

  @Column(nullable = false, length = 64)
  private String code;

  @Column(nullable = false, length = 191)
  private String name;

  @Column(name = "course_type", nullable = false, length = 32)
  private String courseType = "CORE";

  @Column(name = "lecture_hours", nullable = false)
  private int lectureHours = 0;

  @Column(name = "tutorial_hours", nullable = false)
  private int tutorialHours = 0;

  @Column(name = "practical_hours", nullable = false)
  private int practicalHours = 0;

  @Column(nullable = false, precision = 6, scale = 2)
  private BigDecimal credits = BigDecimal.ZERO;

  @Column(name = "subject_id")
  private UUID subjectId;

  @Column(nullable = false, length = 32)
  private String status = "ACTIVE";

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
  public UUID getDepartmentId() { return departmentId; }
  public void setDepartmentId(UUID departmentId) { this.departmentId = departmentId; }
  public UUID getProgramId() { return programId; }
  public void setProgramId(UUID programId) { this.programId = programId; }
  public String getCode() { return code; }
  public void setCode(String code) { this.code = code; }
  public String getName() { return name; }
  public void setName(String name) { this.name = name; }
  public String getCourseType() { return courseType; }
  public void setCourseType(String courseType) { this.courseType = courseType; }
  public int getLectureHours() { return lectureHours; }
  public void setLectureHours(int lectureHours) { this.lectureHours = lectureHours; }
  public int getTutorialHours() { return tutorialHours; }
  public void setTutorialHours(int tutorialHours) { this.tutorialHours = tutorialHours; }
  public int getPracticalHours() { return practicalHours; }
  public void setPracticalHours(int practicalHours) { this.practicalHours = practicalHours; }
  public BigDecimal getCredits() { return credits; }
  public void setCredits(BigDecimal credits) { this.credits = credits; }
  public UUID getSubjectId() { return subjectId; }
  public void setSubjectId(UUID subjectId) { this.subjectId = subjectId; }
  public String getStatus() { return status; }
  public void setStatus(String status) { this.status = status; }
  public Map<String, Object> getAttributes() { return attributes; }
  public void setAttributes(Map<String, Object> attributes) { this.attributes = attributes; }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
  public Instant getUpdatedAt() { return updatedAt; }
  public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
