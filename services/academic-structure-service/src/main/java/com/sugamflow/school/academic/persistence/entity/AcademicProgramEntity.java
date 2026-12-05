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
@Table(name = "academic_program")
public class AcademicProgramEntity {

  @Id private UUID id;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "branch_id", length = 64)
  private String branchId;

  @Column(name = "department_id", nullable = false)
  private UUID departmentId;

  @Column(nullable = false, length = 64)
  private String code;

  @Column(nullable = false, length = 191)
  private String name;

  @Column(name = "degree_level", nullable = false, length = 32)
  private String degreeLevel = "UG";

  @Column(name = "duration_terms", nullable = false)
  private int durationTerms = 8;

  @Column(name = "total_credits", precision = 8, scale = 2)
  private BigDecimal totalCredits;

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
  public String getCode() { return code; }
  public void setCode(String code) { this.code = code; }
  public String getName() { return name; }
  public void setName(String name) { this.name = name; }
  public String getDegreeLevel() { return degreeLevel; }
  public void setDegreeLevel(String degreeLevel) { this.degreeLevel = degreeLevel; }
  public int getDurationTerms() { return durationTerms; }
  public void setDurationTerms(int durationTerms) { this.durationTerms = durationTerms; }
  public BigDecimal getTotalCredits() { return totalCredits; }
  public void setTotalCredits(BigDecimal totalCredits) { this.totalCredits = totalCredits; }
  public String getStatus() { return status; }
  public void setStatus(String status) { this.status = status; }
  public Map<String, Object> getAttributes() { return attributes; }
  public void setAttributes(Map<String, Object> attributes) { this.attributes = attributes; }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
  public Instant getUpdatedAt() { return updatedAt; }
  public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
