package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.persistence.entity.SequenceCounterEntity;
import com.sugamflow.school.student.persistence.entity.SequenceRuleEntity;
import com.sugamflow.school.student.persistence.repo.SequenceCounterRepository;
import com.sugamflow.school.student.persistence.repo.SequenceRuleRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class SequenceNumberServiceTest {

  private static final TenantScope ADMIN =
      new TenantScope("ORG-1", "main", "2025-26", "admin-1", "ADMIN");

  @Mock private SequenceRuleRepository rules;
  @Mock private SequenceCounterRepository counters;

  private SequenceNumberService service;

  @BeforeEach
  void setUp() {
    service = new SequenceNumberService(rules, counters);
    TenantContext.set(ADMIN);
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void listFallsBackToDefaultRulesWhenNothingStored() {
    when(rules.findInheritanceCandidates(eq("ORG-1"), eq("main"), eq("2025-26"), any()))
        .thenReturn(List.of());

    var admission =
        service.listRules().stream()
            .filter(row -> "ADMISSION".equals(row.get("sequenceKey")))
            .findFirst()
            .orElseThrow();
    assertEquals("DEFAULT", admission.get("resolvedFrom"));
    assertEquals("ADM", admission.get("prefix"));
  }

  @Test
  void previewHonoursStoredBranchOverride() {
    when(rules.findInheritanceCandidates(eq("ORG-1"), eq("main"), eq("2025-26"), eq("RECEIPT")))
        .thenReturn(List.of());

    var preview = service.preview("RECEIPT", "west", 42);
    assertEquals("WEST", preview.get("branchId"));
    String text = String.valueOf(preview.get("preview"));
    assertEquals(true, text.contains("WEST") && text.endsWith("0042"));
  }

  @Test
  void nextValueAllocatesFromCounterRow() {
  SequenceRuleEntity stored = SequenceNumberFormat.defaultRule(SequenceKey.SR);
    stored.setId(UUID.randomUUID());
    stored.setOrganizationId("ORG-1");
    stored.setBranchId("main");
    stored.setAcademicSessionId("2025-26");
    when(rules.findInheritanceCandidates(eq("ORG-1"), eq("main"), eq("2025-26"), eq("SR")))
        .thenReturn(List.of(stored));

    SequenceCounterEntity counter = new SequenceCounterEntity();
    counter.setId(UUID.randomUUID());
    counter.setNextValue(7L);
    when(counters.findForAllocation(eq("ORG-1"), eq("main"), eq("2025-26"), eq("SR"), any()))
        .thenReturn(Optional.of(counter));
    when(counters.save(any())).thenAnswer(inv -> inv.getArgument(0));

    var result = service.nextValue("SR", null);
    assertEquals(7L, result.get("sequence"));
    assertEquals(8L, counter.getNextValue());
  }
}