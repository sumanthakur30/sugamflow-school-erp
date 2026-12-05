package com.sugamflow.school.notification.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "notification_channel_catalog")
public class NotificationChannelCatalogEntity {

  @Id
  @Column(name = "channel_key", length = 32)
  private String channelKey;

  @Column(nullable = false, length = 128)
  private String label;

  @Column(name = "sort_order", nullable = false)
  private int sortOrder = 100;

  @Column(nullable = false)
  private boolean enabled = true;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt = Instant.now();

  public String getChannelKey() { return channelKey; }
  public void setChannelKey(String channelKey) { this.channelKey = channelKey; }
  public String getLabel() { return label; }
  public void setLabel(String label) { this.label = label; }
  public int getSortOrder() { return sortOrder; }
  public void setSortOrder(int sortOrder) { this.sortOrder = sortOrder; }
  public boolean isEnabled() { return enabled; }
  public void setEnabled(boolean enabled) { this.enabled = enabled; }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
