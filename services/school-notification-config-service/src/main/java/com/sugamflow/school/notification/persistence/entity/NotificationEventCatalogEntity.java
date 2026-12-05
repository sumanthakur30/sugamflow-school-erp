package com.sugamflow.school.notification.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "notification_event_catalog")
public class NotificationEventCatalogEntity {

  @Id
  @Column(name = "event_key", length = 64)
  private String eventKey;

  @Column(nullable = false, length = 128)
  private String label;

  @Column(length = 255)
  private String description;

  @Column(name = "sort_order", nullable = false)
  private int sortOrder = 100;

  @Column(nullable = false)
  private boolean enabled = true;

  @Column(name = "meta_template_hint", length = 128)
  private String metaTemplateHint;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt = Instant.now();

  public String getEventKey() { return eventKey; }
  public void setEventKey(String eventKey) { this.eventKey = eventKey; }
  public String getLabel() { return label; }
  public void setLabel(String label) { this.label = label; }
  public String getDescription() { return description; }
  public void setDescription(String description) { this.description = description; }
  public int getSortOrder() { return sortOrder; }
  public void setSortOrder(int sortOrder) { this.sortOrder = sortOrder; }
  public boolean isEnabled() { return enabled; }
  public void setEnabled(boolean enabled) { this.enabled = enabled; }
  public String getMetaTemplateHint() { return metaTemplateHint; }
  public void setMetaTemplateHint(String metaTemplateHint) { this.metaTemplateHint = metaTemplateHint; }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
