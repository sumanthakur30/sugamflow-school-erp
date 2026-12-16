package com.sugamflow.school.cms.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sugamflow.school.cms.persistence.entity.CmsDocument;
import com.sugamflow.school.cms.persistence.repo.CmsDocumentRepository;
import com.sugamflow.school.cms.web.dto.DocumentResponse;
import com.sugamflow.school.cms.web.dto.DocumentUpsertRequest;
import com.sugamflow.school.cms.web.dto.MediaAssetResponse;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

class CmsDocumentServiceTest {

  private static final String ORG = "PPS-01";

  private CmsDocumentRepository repository;
  private CmsMediaService mediaService;
  private CmsDocumentService service;

  @BeforeEach
  void setUp() {
    repository = mock(CmsDocumentRepository.class);
    mediaService = mock(CmsMediaService.class);
    service = new CmsDocumentService(repository, mediaService);
    when(repository.save(any(CmsDocument.class))).thenAnswer(inv -> inv.getArgument(0));
  }

  private static CmsDocument published(String title, String category, int sortOrder, Instant at) {
    CmsDocument d = new CmsDocument();
    d.setId(UUID.randomUUID());
    d.setOrganizationId(ORG);
    d.setTitle(title);
    d.setCategory(category);
    d.setFileUrl("/api/cms/public/media/" + d.getId() + "?organizationId=" + ORG);
    d.setStatus("PUBLISHED");
    d.setAudience("PUBLIC");
    d.setPublishedAt(at);
    d.setSortOrder(sortOrder);
    d.setCreatedAt(at);
    d.setUpdatedAt(at);
    return d;
  }

  @Test
  void publicListKeepsExistingDocumentsAndOrder() {
    Instant now = Instant.now();
    CmsDocument ceo = published("CEO Certificate", "DEO", 0, now);
    CmsDocument pta = published("PTA", "PTA", 0, now.minusSeconds(60));
    when(repository.findByOrganizationIdAndStatusOrderByPublishedAtDesc(ORG, "PUBLISHED"))
        .thenReturn(List.of(ceo, pta));

    List<DocumentResponse> out = service.listPublished(ORG, CmsSiteScope.legacy(), 100);

    assertEquals(List.of("CEO Certificate", "PTA"), out.stream().map(DocumentResponse::title).toList());
    assertEquals("DEO", out.get(0).category());
    assertEquals(0, out.get(0).sortOrder());
  }

  @Test
  void publicListOrdersBySortOrderThenPublishedAt() {
    Instant now = Instant.now();
    CmsDocument first = published("B newer", "PTA", 0, now);
    CmsDocument second = published("A pinned last", "PTA", 5, now.plusSeconds(10));
    CmsDocument third = published("C older", "PTA", 0, now.minusSeconds(10));
    when(repository.findByOrganizationIdAndStatusOrderByPublishedAtDesc(ORG, "PUBLISHED"))
        .thenReturn(List.of(second, first, third));

    List<String> titles =
        service.listPublished(ORG, CmsSiteScope.legacy(), 100).stream()
            .map(DocumentResponse::title)
            .toList();

    assertEquals(List.of("B newer", "C older", "A pinned last"), titles);
  }

  @Test
  void uploadDisclosurePublishesImmediatelyUnderCategory() {
    UUID mediaId = UUID.randomUUID();
    when(mediaService.savePrepared(any(), any(), any()))
        .thenReturn(
            new MediaAssetResponse(
                mediaId, "pta.pdf", "application/pdf", "/api/cms/public/media/x", 9L, Instant.now()));
    MockMultipartFile file =
        new MockMultipartFile("file", "pta.pdf", "application/pdf", "%PDF-1.4 body".getBytes());

    DocumentResponse out =
        service.uploadDisclosure(ORG, CmsSiteScope.legacy(), " PTA list ", "pta", 2, file);

    assertEquals("PTA list", out.title());
    assertEquals("PTA", out.category());
    assertEquals("PUBLISHED", out.status());
    assertEquals("PUBLIC", out.audience());
    assertEquals(2, out.sortOrder());
    assertEquals(mediaId, out.mediaAssetId());
  }

  @Test
  void uploadDisclosureRejectsUnknownCategoryAndNonPdf() {
    MockMultipartFile pdf =
        new MockMultipartFile("file", "a.pdf", "application/pdf", "%PDF-1.4".getBytes());
    MockMultipartFile exe =
        new MockMultipartFile("file", "a.exe", "application/octet-stream", new byte[] {1, 2});

    assertThrows(
        ResponseStatusException.class,
        () -> service.uploadDisclosure(ORG, CmsSiteScope.legacy(), "x", "GENERAL", 0, pdf));
    assertThrows(
        ResponseStatusException.class,
        () -> service.uploadDisclosure(ORG, CmsSiteScope.legacy(), "x", "PTA", 0, exe));
    assertThrows(
        ResponseStatusException.class,
        () -> service.uploadDisclosure(ORG, CmsSiteScope.legacy(), " ", "PTA", 0, pdf));
    verify(mediaService, never()).savePrepared(any(), any(), any());
  }

  @Test
  void legacyUpdateWithoutNewFieldsKeepsStoredValues() {
    CmsDocument existing = published("PTA", "PTA", 4, Instant.now());
    existing.setAcademicYear("2026-27");
    existing.setContentType("application/pdf");
    existing.setMediaAssetId(UUID.randomUUID());
    when(repository.findByIdAndOrganizationId(existing.getId(), ORG)).thenReturn(Optional.of(existing));

    DocumentResponse out =
        service.update(
            ORG,
            existing.getId(),
            new DocumentUpsertRequest(
                "PTA renamed", "PTA", null, existing.getFileUrl(), null, "PUBLIC", null, null, null,
                null, null, null));

    assertEquals("PTA renamed", out.title());
    assertEquals(4, out.sortOrder());
    assertEquals("2026-27", out.academicYear());
    assertEquals("application/pdf", out.contentType());
    assertEquals(existing.getMediaAssetId(), out.mediaAssetId());
  }

  @Test
  void downloadsCategoriesStayFreeText() {
    DocumentResponse out =
        service.create(
            ORG,
            new DocumentUpsertRequest(
                "Prospectus", "prospectus", null, "https://x/y.pdf", null, null, null, null, null,
                null, null, null),
            CmsSiteScope.legacy());

    assertEquals("PROSPECTUS", out.category());
    assertEquals("DRAFT", out.status());
    assertEquals(0, out.sortOrder());
    assertNull(out.mediaAssetId());
  }

  @Test
  void deleteRemovesDocumentAndItsStoredFile() {
    CmsDocument existing = published("PTA", "PTA", 0, Instant.now());
    UUID mediaId = UUID.randomUUID();
    existing.setMediaAssetId(mediaId);
    when(repository.findByIdAndOrganizationId(existing.getId(), ORG)).thenReturn(Optional.of(existing));

    service.delete(ORG, existing.getId());

    verify(repository).delete(existing);
    verify(mediaService).delete(ORG, mediaId);
  }
}
