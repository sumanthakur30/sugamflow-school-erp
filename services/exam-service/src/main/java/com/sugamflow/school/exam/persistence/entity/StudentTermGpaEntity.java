package com.sugamflow.school.exam.persistence.entity;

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
@Table(name = "student_term_gpa")
public class StudentTermGpaEntity {

  @Id private UUID id;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "branch_id", length = 64)
  private String branchId;

  @Column(name = "academic_session_id", length = 64)
  private String academicSessionId;

  @Column(name = "student_id", nullable = false)
  private UUID studentId;

  @Column(name = "term_id")
  private UUID termId;

  @Column(name = "term_key", length = 64)
  private String termKey;

  @Column(name = "earned_credits", nullable = false, precision = 8, scale = 2)
  private BigDecimal earnedCredits = BigDecimal.ZERO;

  @Column(name = "grade_points", nullable = false, precision = 10, scale = 4)
  private BigDecimal gradePoints = BigDecimal.ZERO;

  @Column(precision = 6, scale = 3)
  private BigDecimal sgpa;

  @Column(precision = 6, scale = 3)
  private BigDecimal cgpa;

  @Column(name = "cumulative_credits", nullable = false, precision = 8, scale = 2)
  private BigDecimal cumulativeCredits = BigDecimal.ZERO;

  @Column(name = "scale_type", nullable = false, length = 32)
  private String scaleType = "TEN_POINT";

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
  public UUID getTermId() { return termId; }
  public void setTermId(UUID termId) { this.termId = termId; }
  public String getTermKey() { return termKey; }
  public void setTermKey(String termKey) { this.termKey = termKey; }
  public BigDecimal getEarnedCredits() { return earnedCredits; }
  public void setEarnedCredits(BigDecimal earnedCredits) { this.earnedCredits = earnedCredits; }
  public BigDecimal getGradePoints() { return gradePoints; }
  public void setGradePoints(BigDecimal gradePoints) { this.gradePoints = gradePoints; }
  public BigDecimal getSgpa() { return sgpa; }
  public void setSgpa(BigDecimal sgpa) { this.sgpa = sgpa; }
  public BigDecimal getCgpa() { return cgpa; }
  public void setCgpa(BigDecimal cgpa) { this.cgpa = cgpa; }
  public BigDecimal getCumulativeCredits() { return cumulativeCredits; }
  public void setCumulativeCredits(BigDecimal cumulativeCredits) { this.cumulativeCredits = cumulativeCredits; }
  public String getScaleType() { return scaleType; }
  public void setScaleType(String scaleType) { this.scaleType = scaleType; }
  public Map<String, Object> getAttributes() { return attributes; }
  public void setAttributes(Map<String, Object> attributes) { this.attributes = attributes; }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
  public Instant getUpdatedAt() { return updatedAt; }
  public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
