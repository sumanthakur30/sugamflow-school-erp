package com.sugamflow.school.subscription.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "subscription.cache")
public class SubscriptionCacheProperties {

  /** Master switch. Default false — no Redis required for School local runs. */
  private boolean enabled = false;

  private String host = "localhost";

  private int port = 6379;

  private String password = "";

  /** TTL for plan + entitlement snapshots. */
  private long ttlSeconds = 60;

  /** Bounded in-process Caffeine fallback when Redis cache is disabled. */
  private boolean localEnabled = true;

  private long localMaxSize = 2000;

  private int database = 0;

  public boolean isEnabled() {
    return enabled;
  }

  public void setEnabled(boolean enabled) {
    this.enabled = enabled;
  }

  public String getHost() {
    return host;
  }

  public void setHost(String host) {
    this.host = host;
  }

  public int getPort() {
    return port;
  }

  public void setPort(int port) {
    this.port = port;
  }

  public String getPassword() {
    return password;
  }

  public void setPassword(String password) {
    this.password = password;
  }

  public long getTtlSeconds() {
    return ttlSeconds;
  }

  public void setTtlSeconds(long ttlSeconds) {
    this.ttlSeconds = ttlSeconds;
  }

  public int getDatabase() {
    return database;
  }

  public void setDatabase(int database) {
    this.database = database;
  }

  public boolean isLocalEnabled() {
    return localEnabled;
  }

  public void setLocalEnabled(boolean localEnabled) {
    this.localEnabled = localEnabled;
  }

  public long getLocalMaxSize() {
    return localMaxSize;
  }

  public void setLocalMaxSize(long localMaxSize) {
    this.localMaxSize = localMaxSize;
  }
}
