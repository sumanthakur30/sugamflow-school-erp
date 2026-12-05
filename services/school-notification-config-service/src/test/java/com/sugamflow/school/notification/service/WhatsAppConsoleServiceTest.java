package com.sugamflow.school.notification.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.notification.persistence.entity.CommsAlertOutboxEntity;
import com.sugamflow.school.notification.persistence.entity.CommsAnnouncementEntity;
import com.sugamflow.school.notification.persistence.repo.CommsAlertOutboxRepository;
import com.sugamflow.school.notification.persistence.repo.CommsAnnouncementRepository;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Pageable;

@ExtendWith(MockitoExtension.class)
class WhatsAppConsoleServiceTest {

  @Mock private NotificationTemplateService templates;
  @Mock private CommsAnnouncementRepository announcements;
  @Mock private CommsAlertOutboxRepository outbox;

  private WhatsAppConsoleService service;

  @BeforeEach
  void setUp() {
    service = new WhatsAppConsoleService(templates, announcements, outbox);
    TenantContext.set(new TenantScope("demo-school", "main", "2025-26", "admin", "ADMIN"));
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void maskRecipientRedactsMiddleDigits() {
    assertEquals("980****001", WhatsAppConsoleService.maskRecipient("9800000001"));
    assertEquals("****", WhatsAppConsoleService.maskRecipient("12"));
    assertEquals("", WhatsAppConsoleService.maskRecipient(null));
  }

  @Test
  void bootstrapFiltersWhatsAppTemplatesCampaignsAndLogs() {
    when(templates.list("demo-school"))
        .thenReturn(
            List.of(
                Map.of(
                    "id",
                    "fee_wa",
                    "event",
                    "FEES",
                    "channels",
                    List.of("WHATSAPP", "IN_APP"),
                    "enabled",
                    true),
                Map.of(
                    "id",
                    "fee_email",
                    "event",
                    "FEES",
                    "channels",
                    List.of("EMAIL", "IN_APP"),
                    "enabled",
                    true)));
    when(templates.listRouting("demo-school"))
        .thenReturn(
            List.of(
                Map.of(
                    "event",
                    "FEES",
                    "enabled",
                    true,
                    "channels",
                    List.of("WHATSAPP", "IN_APP"),
                    "templateCount",
                    1,
                    "source",
                    "SCHOOL"),
                Map.of(
                    "event",
                    "LIBRARY",
                    "enabled",
                    true,
                    "channels",
                    List.of("EMAIL", "IN_APP"),
                    "templateCount",
                    1,
                    "source",
                    "PLATFORM")));
    when(templates.eventKeys()).thenReturn(List.of("FEES", "LIBRARY"));

    CommsAnnouncementEntity wa = new CommsAnnouncementEntity();
    wa.setId(UUID.randomUUID());
    wa.setOrganizationId("demo-school");
    wa.setTitle("Fee reminder");
    wa.setBody("Pay fees");
    wa.setChannel("WHATSAPP");
    wa.setAudience("PRIMARY_PARENTS");
    wa.setStatus("SENT");
    wa.setCreatedAt(Instant.now());

    CommsAnnouncementEntity email = new CommsAnnouncementEntity();
    email.setId(UUID.randomUUID());
    email.setOrganizationId("demo-school");
    email.setTitle("Email only");
    email.setBody("Hello");
    email.setChannel("EMAIL");
    email.setAudience("PARENTS");
    email.setStatus("SENT");
    email.setCreatedAt(Instant.now());

    when(announcements.findByOrganizationIdOrderByCreatedAtDesc("demo-school"))
        .thenReturn(List.of(wa, email));

    CommsAlertOutboxEntity log = new CommsAlertOutboxEntity();
    log.setId(UUID.randomUUID());
    log.setAnnouncementId(wa.getId());
    log.setChannel("WHATSAPP");
    log.setRecipient("9800000001");
    log.setGuardianName("Parent");
    log.setSubject("Fee reminder");
    log.setBody("Pay fees");
    log.setStatus("SENT");
    log.setAttempts(1);
    log.setCreatedAt(Instant.now());
    when(outbox.findByOrganizationIdAndChannelOrderByCreatedAtDesc(
            eq("demo-school"), eq("WHATSAPP"), any(Pageable.class)))
        .thenReturn(List.of(log));

    Map<String, Object> desk = service.bootstrap();

    assertEquals(true, desk.get("featureEnabled"));
    assertEquals(true, desk.get("dryRunOnlyPreview"));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> tpl = (List<Map<String, Object>>) desk.get("templates");
    assertEquals(1, tpl.size());
    assertEquals("fee_wa", tpl.get(0).get("id"));

    @SuppressWarnings("unchecked")
    List<Map<String, Object>> campaigns = (List<Map<String, Object>>) desk.get("campaigns");
    assertEquals(1, campaigns.size());
    assertEquals("Fee reminder", campaigns.get(0).get("title"));

    @SuppressWarnings("unchecked")
    List<Map<String, Object>> logs = (List<Map<String, Object>>) desk.get("logs");
    assertEquals(1, logs.size());
    assertEquals("980****001", logs.get(0).get("recipient"));

    @SuppressWarnings("unchecked")
    List<Map<String, Object>> automations = (List<Map<String, Object>>) desk.get("automations");
    assertEquals(2, automations.size());
    assertEquals(true, automations.get(0).get("whatsappEnabled"));
    assertEquals(false, automations.get(1).get("whatsappEnabled"));
  }

  @Test
  void previewIsDryRunAndNeverTouchesOutbox() {
    when(templates.preview(any(), eq("demo-school")))
        .thenReturn(
            Map.of(
                "event",
                "FEES",
                "intent",
                "FEE_APPROVED",
                "subject",
                "Fee receipt",
                "rendered",
                "Dear Parent",
                "resolved",
                true,
                "channels",
                List.of("WHATSAPP")));

    Map<String, Object> preview =
        service.preview(Map.of("event", "FEES", "intent", "FEE_APPROVED"));

    assertEquals(true, preview.get("dryRun"));
    assertEquals(false, preview.get("sent"));
    assertEquals("WHATSAPP", preview.get("channel"));
    assertTrue(String.valueOf(preview.get("note")).toLowerCase().contains("dry-run"));
    verify(outbox, never())
        .findByOrganizationIdAndChannelOrderByCreatedAtDesc(any(), any(), any());
    verify(announcements, never()).save(any());
  }

  @Test
  void emptyDeskReturnsHonestHint() {
    when(templates.list("demo-school")).thenReturn(List.of());
    when(templates.listRouting("demo-school")).thenReturn(List.of());
    when(templates.eventKeys()).thenReturn(List.of("FEES"));
    when(announcements.findByOrganizationIdOrderByCreatedAtDesc("demo-school"))
        .thenReturn(List.of());
    when(outbox.findByOrganizationIdAndChannelOrderByCreatedAtDesc(
            eq("demo-school"), eq("WHATSAPP"), any(Pageable.class)))
        .thenReturn(List.of());

    Map<String, Object> desk = service.bootstrap();
    assertFalse(String.valueOf(desk.get("emptyHint")).isBlank());
  }
}
