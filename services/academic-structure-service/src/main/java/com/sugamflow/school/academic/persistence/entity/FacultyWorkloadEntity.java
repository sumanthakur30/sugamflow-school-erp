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
@Table(name = "faculty_workload")
public class FacultyWorkloadEntity {

  @Id private UUID id;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "branch_id", length = 64)
  private String branchId;

  @Column(name = "academic_session_id", length = 64)
  private String academicSessionId;

  @Column(name = "term_id")
  private UUID termId;

  @Column(name = "faculty_username", nullable = false, length = 128)
  private String facultyUsername;

  @Column(name = "course_id")
  private UUID courseId;

  @Column(name = "lecture_hours", nullable = false)
  private int lectureHours = 0;

  @Column(name = "tutorial_hours", nullable = false)
  private int tutorialHours = 0;

  @Column(name = "practical_hours", nullable = false)
  private int practicalHours = 0;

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
  public UUID getTermId() { return termId; }
  public void setTermId(UUID termId) { this.termId = termId; }
  public String getFacultyUsername() { return facultyUsername; }
  public void setFacultyUsername(String facultyUsername) { this.facultyUsername = facultyUsername; }
  public UUID getCourseId() { return courseId; }
  public void setCourseId(UUID courseId) { this.courseId = courseId; }
  public int getLectureHours() { return lectureHours; }
  public void setLectureHours(int lectureHours) { this.lectureHours = lectureHours; }
  public int getTutorialHours() { return tutorialHours; }
  public void setTutorialHours(int tutorialHours) { this.tutorialHours = tutorialHours; }
  public int getPracticalHours() { return practicalHours; }
  public void setPracticalHours(int practicalHours) { this.practicalHours = practicalHours; }
  public Map<String, Object> getAttributes() { return attributes; }
  public void setAttributes(Map<String, Object> attributes) { this.attributes = attributes; }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
  public Instant getUpdatedAt() { return updatedAt; }
  public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
