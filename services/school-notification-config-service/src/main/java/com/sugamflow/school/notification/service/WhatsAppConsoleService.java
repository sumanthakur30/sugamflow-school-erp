package com.sugamflow.school.notification.service;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.notification.persistence.entity.CommsAlertOutboxEntity;
import com.sugamflow.school.notification.persistence.entity.CommsAnnouncementEntity;
import com.sugamflow.school.notification.persistence.repo.CommsAlertOutboxRepository;
import com.sugamflow.school.notification.persistence.repo.CommsAnnouncementRepository;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * WhatsApp automation console desk — aggregates existing templates, routing, Comms campaigns, and
 * outbox delivery rows. Preview is dry-run only (never dispatches to notification-service).
 */
@Service
public class WhatsAppConsoleService {

  public static final String CHANNEL = "WHATSAPP";
  private static final int LOG_LIMIT = 75;
  private static final int CAMPAIGN_LIMIT = 50;

  private final NotificationTemplateService templates;
  private final CommsAnnouncementRepository announcements;
  private final CommsAlertOutboxRepository outbox;

  public WhatsAppConsoleService(
      NotificationTemplateService templates,
      CommsAnnouncementRepository announcements,
      CommsAlertOutboxRepository outbox) {
    this.templates = templates;
    this.announcements = announcements;
    this.outbox = outbox;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> bootstrap() {
    TenantScope scope = TenantContext.require();
    String org = scope.organizationId();

    List<Map<String, Object>> waTemplates = filterWhatsAppTemplates(templates.list(org));
    List<Map<String, Object>> automations = filterWhatsAppRouting(templates.listRouting(org));
    List<Map<String, Object>> campaigns = listWhatsAppCampaigns(org);
    List<Map<String, Object>> logs = listWhatsAppLogs(org, LOG_LIMIT);

    Map<String, Object> summary = new LinkedHashMap<>();
    summary.put("templates", waTemplates.size());
    summary.put("automationsOn", automations.stream().filter(r -> Boolean.TRUE.equals(r.get("whatsappEnabled"))).count());
    summary.put("automations", automations.size());
    summary.put("campaigns", campaigns.size());
    summary.put(
        "logsSent",
        logs.stream().filter(r -> "SENT".equalsIgnoreCase(String.valueOf(r.get("status")))).count());
    summary.put(
        "logsFailed",
        logs.stream()
            .filter(r -> "FAILED".equalsIgnoreCase(String.valueOf(r.get("status"))))
            .count());
    summary.put("logs", logs.size());

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("featureEnabled", true);
    out.put("channel", CHANNEL);
    out.put("deliveryNote", "Live WhatsApp goes through platform notification-service (Twilio/stub).");
    out.put("dryRunOnlyPreview", true);
    out.put(
        "emptyHint",
        waTemplates.isEmpty() && campaigns.isEmpty() && logs.isEmpty()
            ? "No WhatsApp templates or campaigns yet. Enable WhatsApp on an event under Automations, or publish a WhatsApp campaign from this desk / Messages."
            : null);
    out.put("summary", summary);
    out.put("templates", waTemplates);
    out.put("automations", automations);
    out.put("campaigns", campaigns);
    out.put("logs", logs);
    out.put("audiences", List.of("PRIMARY_PARENTS", "PARENTS", "ALL_ACTIVE"));
    out.put("events", templates.eventKeys());
    return out;
  }

  /** Resolve + render only — never fans out or calls notification-service. */
  @Transactional(readOnly = true)
  public Map<String, Object> preview(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    Map<String, Object> request = new LinkedHashMap<>();
    if (body != null) {
      request.putAll(body);
    }
    Object channels = request.get("channels");
    if (!(channels instanceof List<?> list) || list.isEmpty()) {
      request.put("channels", List.of(CHANNEL));
    }
    Map<String, Object> preview =
        new LinkedHashMap<>(templates.preview(request, scope.organizationId()));
    preview.put("dryRun", true);
    preview.put("sent", false);
    preview.put("channel", CHANNEL);
    preview.put("note", "Dry-run only. Nothing was queued or sent to WhatsApp.");
    return preview;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> logs(int limit) {
    TenantScope scope = TenantContext.require();
    int capped = Math.max(1, Math.min(limit <= 0 ? LOG_LIMIT : limit, 200));
    return listWhatsAppLogs(scope.organizationId(), capped);
  }

  private List<Map<String, Object>> filterWhatsAppTemplates(List<Map<String, Object>> all) {
    List<Map<String, Object>> out = new ArrayList<>();
    for (Map<String, Object> tpl : all) {
      if (channelsIncludeWhatsApp(tpl.get("channels"))) {
        Map<String, Object> row = new LinkedHashMap<>(tpl);
        row.put("channelFocus", CHANNEL);
        out.add(row);
      }
    }
    return out;
  }

  private List<Map<String, Object>> filterWhatsAppRouting(List<Map<String, Object>> routing) {
    List<Map<String, Object>> out = new ArrayList<>();
    for (Map<String, Object> row : routing) {
      boolean wa = channelsIncludeWhatsApp(row.get("channels"));
      Map<String, Object> copy = new LinkedHashMap<>(row);
      copy.put("whatsappEnabled", wa && !Boolean.FALSE.equals(row.get("enabled")));
      out.add(copy);
    }
    return out;
  }

  private List<Map<String, Object>> listWhatsAppCampaigns(String org) {
    List<Map<String, Object>> out = new ArrayList<>();
    for (CommsAnnouncementEntity e : announcements.findByOrganizationIdOrderByCreatedAtDesc(org)) {
      if (!CHANNEL.equalsIgnoreCase(String.valueOf(e.getChannel()))) {
        continue;
      }
      out.add(announcementDto(e));
      if (out.size() >= CAMPAIGN_LIMIT) {
        break;
      }
    }
    return out;
  }

  private List<Map<String, Object>> listWhatsAppLogs(String org, int limit) {
    List<Map<String, Object>> out = new ArrayList<>();
    for (CommsAlertOutboxEntity row :
        outbox.findByOrganizationIdAndChannelOrderByCreatedAtDesc(
            org, CHANNEL, PageRequest.of(0, limit))) {
      out.add(outboxDto(row));
    }
    return out;
  }

  private static Map<String, Object> announcementDto(CommsAnnouncementEntity e) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", e.getId().toString());
    m.put("title", e.getTitle());
    m.put("body", e.getBody());
    m.put("channel", e.getChannel());
    m.put("audience", e.getAudience());
    m.put("status", e.getStatus());
    m.put("delivery", e.getDeliveryJson());
    m.put("createdBy", e.getCreatedBy());
    m.put("createdAt", e.getCreatedAt() == null ? null : e.getCreatedAt().toString());
    return m;
  }

  private static Map<String, Object> outboxDto(CommsAlertOutboxEntity e) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", e.getId().toString());
    m.put("announcementId", e.getAnnouncementId() == null ? null : e.getAnnouncementId().toString());
    m.put("channel", e.getChannel());
    m.put("recipient", maskRecipient(e.getRecipient()));
    m.put("guardianName", e.getGuardianName());
    m.put("subject", e.getSubject());
    m.put("status", e.getStatus());
    m.put("attempts", e.getAttempts());
    m.put("lastError", e.getLastError());
    m.put("notificationId", e.getNotificationId());
    m.put("sentAt", e.getSentAt() == null ? null : e.getSentAt().toString());
    m.put("createdAt", e.getCreatedAt() == null ? null : e.getCreatedAt().toString());
    return m;
  }

  /** Redact middle digits for desk display — never invent a second messaging stack. */
  static String maskRecipient(String recipient) {
    if (recipient == null || recipient.isBlank()) {
      return "";
    }
    String trimmed = recipient.trim();
    if (trimmed.length() <= 4) {
      return "****";
    }
    if (trimmed.length() <= 8) {
      return trimmed.substring(0, 2) + "****" + trimmed.substring(trimmed.length() - 2);
    }
    return trimmed.substring(0, 3) + "****" + trimmed.substring(trimmed.length() - 3);
  }

  private static boolean channelsIncludeWhatsApp(Object raw) {
    if (!(raw instanceof List<?> list)) {
      return false;
    }
    for (Object item : list) {
      if (item != null && CHANNEL.equals(String.valueOf(item).trim().toUpperCase(Locale.ROOT))) {
        return true;
      }
    }
    return false;
  }
}
