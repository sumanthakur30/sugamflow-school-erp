package com.sugamflow.school.reportbuilder.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "certificate_type")
public class CertificateTypeEntity {

  @Id private UUID id;

  @Column(name = "organization_id", nullable = false, length = 64)
  private String organizationId;

  @Column(name = "type_key", nullable = false, length = 128)
  private String typeKey;

  @Column(nullable = false, length = 255)
  private String title;

  @Column(nullable = false, length = 64)
  private String category;

  @Column(nullable = false, length = 32)
  private String status;

  @Column(name = "template_key", nullable = false, length = 128)
  private String templateKey;

  @Column(name = "thumbnail_base64", columnDefinition = "TEXT")
  private String thumbnailBase64;

  @Column(name = "numbering_series_id", length = 64)
  private String numberingSeriesId;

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

  public String getTypeKey() {
    return typeKey;
  }

  public void setTypeKey(String typeKey) {
    this.typeKey = typeKey;
  }

  public String getTitle() {
    return title;
  }

  public void setTitle(String title) {
    this.title = title;
  }

  public String getCategory() {
    return category;
  }

  public void setCategory(String category) {
    this.category = category;
  }

  public String getStatus() {
    return status;
  }

  public void setStatus(String status) {
    this.status = status;
  }

  public String getTemplateKey() {
    return templateKey;
  }

  public void setTemplateKey(String templateKey) {
    this.templateKey = templateKey;
  }

  public String getThumbnailBase64() {
    return thumbnailBase64;
  }

  public void setThumbnailBase64(String thumbnailBase64) {
    this.thumbnailBase64 = thumbnailBase64;
  }

  public String getNumberingSeriesId() {
    return numberingSeriesId;
  }

  public void setNumberingSeriesId(String numberingSeriesId) {
    this.numberingSeriesId = numberingSeriesId;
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
