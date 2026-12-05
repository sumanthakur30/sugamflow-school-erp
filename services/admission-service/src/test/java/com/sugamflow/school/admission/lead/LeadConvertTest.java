package com.sugamflow.school.admission.lead;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.admission.integration.ConfigEngineClient;
import com.sugamflow.school.admission.persistence.entity.AdmissionLeadEntity;
import com.sugamflow.school.admission.persistence.repo.AdmissionLeadRepository;
import com.sugamflow.school.admission.service.AdmissionApplicationService;
import com.sugamflow.school.admission.web.AdmissionException;
import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class LeadConvertTest {

  @Mock private AdmissionLeadRepository repository;
  @Mock private ConfigEngineClient engines;
  @Mock private AdmissionApplicationService applications;

  @InjectMocks private LeadDeskService service;

  private final UUID leadId = UUID.randomUUID();

  @BeforeEach
  void setTenant() {
    TenantContext.set(
        new TenantScope(
            "demo-school",
            "main",
            "2025-26",
            "admin",
            "ADMIN",
            Set.of(SchoolPermissions.MANAGE_ADMISSIONS)));
  }

  private void stubFeatureOn() {
    when(engines.isFeatureEnabled(any(), eq(AdmissionApplicationService.FEATURE_ADMISSION)))
        .thenReturn(true);
  }

  @AfterEach
  void clearTenant() {
    TenantContext.clear();
  }

  @Test
  void buildConvertAnswersMapsDeskColumnsAndMergesJson() {
    AdmissionLeadEntity lead = sampleLead();
    lead.setAnswers(new LinkedHashMap<>(Map.of("email", "a@school.test", "fullName", "Old")));
    Map<String, Object> answers =
        LeadDeskService.buildConvertAnswers(lead, Map.of("answers", Map.of("age", "8")));
    assertEquals("Asha Verma", answers.get("fullName"));
    assertEquals("9999900001", answers.get("mobile"));
    assertEquals("Nursery", answers.get("classApplied"));
    assertEquals("a@school.test", answers.get("email"));
    assertEquals("8", answers.get("age"));
  }

  @Test
  void convertCreatesApplicationAndLinksLead() {
    stubFeatureOn();
    AdmissionLeadEntity lead = sampleLead();
    when(repository.findByIdAndOrganizationId(leadId, "demo-school")).thenReturn(Optional.of(lead));
    UUID appId = UUID.randomUUID();
    when(applications.submitFromLead(any()))
        .thenReturn(Map.of("id", appId.toString(), "status", "IN_PROGRESS"));
    when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> out = service.convert(leadId, Map.of());
    assertEquals(false, out.get("idempotent"));
    assertEquals(appId, lead.getApplicationId());
    assertEquals(LeadStatus.ADMISSION_CREATED.name(), lead.getStatus());

    @SuppressWarnings("unchecked")
    ArgumentCaptor<Map<String, Object>> body = ArgumentCaptor.forClass(Map.class);
    verify(applications).submitFromLead(body.capture());
    assertEquals(leadId.toString(), body.getValue().get("sourceLeadId"));
    @SuppressWarnings("unchecked")
    Map<String, Object> answers = (Map<String, Object>) body.getValue().get("answers");
    assertEquals("Asha Verma", answers.get("fullName"));
  }

  @Test
  void convertIsIdempotentWhenApplicationAlreadyLinked() {
    stubFeatureOn();
    AdmissionLeadEntity lead = sampleLead();
    UUID appId = UUID.randomUUID();
    lead.setApplicationId(appId);
    lead.setStatus(LeadStatus.ADMISSION_CREATED.name());
    when(repository.findByIdAndOrganizationId(leadId, "demo-school")).thenReturn(Optional.of(lead));
    when(applications.get(appId)).thenReturn(Map.of("id", appId.toString(), "status", "IN_PROGRESS"));

    Map<String, Object> out = service.convert(leadId, Map.of());
    assertEquals(true, out.get("idempotent"));
    verify(applications, never()).submitFromLead(any());
    verify(repository, never()).save(any());
  }

  @Test
  void convertRejectsBlacklistedLead() {
    stubFeatureOn();
    AdmissionLeadEntity lead = sampleLead();
    lead.setStatus(LeadStatus.BLACKLISTED.name());
    when(repository.findByIdAndOrganizationId(leadId, "demo-school")).thenReturn(Optional.of(lead));

    AdmissionException ex =
        assertThrows(AdmissionException.class, () -> service.convert(leadId, Map.of()));
    assertEquals("VALIDATION", ex.getCode());
    assertTrue(ex.getMessage().toLowerCase().contains("blacklist"));
    verify(applications, never()).submitFromLead(any());
  }

  private AdmissionLeadEntity sampleLead() {
    AdmissionLeadEntity lead = new AdmissionLeadEntity();
    lead.setId(leadId);
    lead.setOrganizationId("demo-school");
    lead.setStudentName("Asha Verma");
    lead.setPhone("9999900001");
    lead.setFatherName("Ravi");
    lead.setClassAppliedFor("Nursery");
    lead.setStatus(LeadStatus.INTERESTED.name());
    lead.setCreatedAt(Instant.parse("2026-01-01T00:00:00Z"));
    lead.setUpdatedAt(Instant.parse("2026-01-01T00:00:00Z"));
    lead.setAnswers(new LinkedHashMap<>());
    lead.setExampleSeed(false);
    return lead;
  }
}
