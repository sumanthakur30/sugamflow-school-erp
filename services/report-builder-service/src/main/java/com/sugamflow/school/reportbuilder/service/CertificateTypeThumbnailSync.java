package com.sugamflow.school.reportbuilder.service;

import com.sugamflow.school.reportbuilder.persistence.entity.CertificateTypeEntity;
import com.sugamflow.school.reportbuilder.persistence.repo.CertificateTypeRepository;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Keeps certificate_type.thumbnail_base64 in sync when a report_template is saved or rendered.
 * Avoids a circular dependency with {@link CertificateTypeService} by talking to the repository.
 */
@Service
public class CertificateTypeThumbnailSync {

  private final CertificateTypeRepository repo;
  private final CertificateTypeThumbnailRenderer renderer;

  public CertificateTypeThumbnailSync(
      CertificateTypeRepository repo, CertificateTypeThumbnailRenderer renderer) {
    this.repo = repo;
    this.renderer = renderer;
  }

  @Transactional
  public void syncFromTemplate(String organizationId, String templateKey, Map<String, Object> template) {
    if (organizationId == null
        || organizationId.isBlank()
        || templateKey == null
        || templateKey.isBlank()
        || template == null
        || template.isEmpty()) {
      return;
    }
    List<CertificateTypeEntity> rows =
        repo.findByOrganizationIdAndTemplateKey(organizationId, templateKey);
    if (rows.isEmpty()) {
      return;
    }
    String thumb = renderer.renderBase64Png(template);
    Instant now = Instant.now();
    for (CertificateTypeEntity row : rows) {
      row.setThumbnailBase64(thumb);
      row.setUpdatedAt(now);
      repo.save(row);
    }
  }
}
