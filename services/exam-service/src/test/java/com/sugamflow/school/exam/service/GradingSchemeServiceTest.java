package com.sugamflow.school.exam.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.exam.persistence.entity.GradingSchemeEntity;
import com.sugamflow.school.exam.persistence.repo.GradingSchemeRepository;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class GradingSchemeServiceTest {

  private static final String ORG = "demo-school";

  @Mock private GradingSchemeRepository schemes;
  @Mock private GradingSupport grading;
  @InjectMocks private GradingSchemeService service;

  @AfterEach
  void clearTenant() {
    TenantContext.clear();
  }

  @Test
  void defaultsExposeExamMarkDefaultsAndBuiltInBands() {
    TenantContext.set(new TenantScope(ORG, "main", "2025-26", "admin", "SHOP_OWNER"));

    Map<String, Object> defaults = service.defaults();

    assertEquals(100, defaults.get("maxMarks"));
    assertEquals(33, defaults.get("passingMarks"));
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> bands = (List<Map<String, Object>>) defaults.get("bands");
    assertEquals(GradingSupport.defaultBands().size(), bands.size());
    assertEquals("A+", bands.get(0).get("grade"));
    assertEquals("F", bands.get(bands.size() - 1).get("grade"));
  }

  @Test
  void copyToSessionCreatesNewRowWithCopiedBands() {
    TenantContext.set(new TenantScope(ORG, "main", "2026-27", "admin", "SHOP_OWNER"));
    UUID sourceId = UUID.randomUUID();
    GradingSchemeEntity source = scheme(sourceId, "2025-26", "School scale");
    when(schemes.findByIdAndOrganizationId(sourceId, ORG)).thenReturn(Optional.of(source));
    when(schemes.save(any(GradingSchemeEntity.class))).thenAnswer(i -> i.getArgument(0));

    Map<String, Object> result =
        service.copyToSession(sourceId, Map.of("academicSessionId", "2026-27"));

    ArgumentCaptor<GradingSchemeEntity> saved = ArgumentCaptor.forClass(GradingSchemeEntity.class);
    verify(schemes).save(saved.capture());
    GradingSchemeEntity copy = saved.getValue();
    assertNotEquals(sourceId, copy.getId());
    assertEquals("2026-27", copy.getAcademicSessionId());
    assertEquals(source.getName(), copy.getName());
    assertEquals(source.getBands().size(), copy.getBands().size());
    assertEquals("A+", copy.getBands().get(0).get("grade"));
    assertEquals("2026-27", result.get("academicSessionId"));
    assertNotNull(result.get("id"));
  }

  @Test
  void activeBandsUsesGradingSupportForCurrentSession() {
    TenantContext.set(new TenantScope(ORG, "main", "2025-26", "admin", "SHOP_OWNER"));
    List<Map<String, Object>> resolved = GradingSupport.defaultBands();
    when(grading.bandsFor(any())).thenReturn(resolved);

    Map<String, Object> active = service.activeBands();

    assertEquals("2025-26", active.get("academicSessionId"));
    assertEquals(resolved, active.get("bands"));
  }

  private static GradingSchemeEntity scheme(UUID id, String session, String name) {
    GradingSchemeEntity e = new GradingSchemeEntity();
    e.setId(id);
    e.setOrganizationId(ORG);
    e.setAcademicSessionId(session);
    e.setName(name);
    e.setActive(true);
    List<Map<String, Object>> bands = new ArrayList<>(GradingSupport.defaultBands());
    bands.set(0, new LinkedHashMap<>(bands.get(0)));
    bands.get(0).put("grade", "A+");
    e.setBands(bands);
    return e;
  }
}