package com.sugamflow.school.reportbuilder.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.reportbuilder.persistence.entity.CertificateTypeEntity;
import com.sugamflow.school.reportbuilder.persistence.repo.CertificateTypeRepository;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class CertificateTypeThumbnailSyncTest {

  @Mock private CertificateTypeRepository repo;

  private final CertificateTypeThumbnailRenderer renderer = new CertificateTypeThumbnailRenderer();

  @Test
  void syncWritesThumbOnlyForMatchingOrgTemplate() {
    CertificateTypeEntity row = new CertificateTypeEntity();
    row.setId(UUID.randomUUID());
    row.setOrganizationId("org-a");
    row.setTypeKey("id_card");
    row.setTitle("ID Card");
    row.setCategory("Identity");
    row.setStatus("PUBLISHED");
    row.setTemplateKey("id_card");
    row.setCreatedAt(Instant.now());
    row.setUpdatedAt(Instant.now());

    when(repo.findByOrganizationIdAndTemplateKey("org-a", "id_card")).thenReturn(List.of(row));
    when(repo.save(any(CertificateTypeEntity.class))).thenAnswer(inv -> inv.getArgument(0));

    CertificateTypeThumbnailSync sync = new CertificateTypeThumbnailSync(repo, renderer);
    sync.syncFromTemplate(
        "org-a",
        "id_card",
        Map.of(
            "templateKey",
            "id_card",
            "layout",
            Map.of("width", 324, "height", 204),
            "elements",
            List.of(
                Map.of(
                    "type", "box", "x", 0, "y", 0, "width", 324, "height", 36, "fillColor",
                    "#123456"))));

    ArgumentCaptor<CertificateTypeEntity> cap = ArgumentCaptor.forClass(CertificateTypeEntity.class);
    verify(repo).save(cap.capture());
    assertNotNull(cap.getValue().getThumbnailBase64());
    assertEquals("org-a", cap.getValue().getOrganizationId());
  }

  @Test
  void syncNoopWhenNoTypesForTemplate() {
    when(repo.findByOrganizationIdAndTemplateKey("org-a", "other")).thenReturn(List.of());
    CertificateTypeThumbnailSync sync = new CertificateTypeThumbnailSync(repo, renderer);
    sync.syncFromTemplate("org-a", "other", Map.of("layout", Map.of("width", 10, "height", 10)));
    verify(repo, never()).save(any());
  }

  @Test
  void syncIgnoresBlankArgs() {
    CertificateTypeThumbnailSync sync = new CertificateTypeThumbnailSync(repo, renderer);
    sync.syncFromTemplate("", "id_card", Map.of("a", 1));
    sync.syncFromTemplate("org-a", "", Map.of("a", 1));
    sync.syncFromTemplate("org-a", "id_card", null);
    verify(repo, never()).findByOrganizationIdAndTemplateKey(any(), any());
    assertNull(null);
  }
}
