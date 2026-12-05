package com.sugamflow.school.reportbuilder.persistence.repo;

import com.sugamflow.school.reportbuilder.persistence.entity.CertificateTypeEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CertificateTypeRepository extends JpaRepository<CertificateTypeEntity, UUID> {

  Optional<CertificateTypeEntity> findByOrganizationIdAndTypeKey(String organizationId, String typeKey);

  boolean existsByOrganizationIdAndTypeKey(String organizationId, String typeKey);

  List<CertificateTypeEntity> findByOrganizationIdOrderByUpdatedAtDesc(String organizationId);

  List<CertificateTypeEntity> findByOrganizationIdAndTemplateKey(
      String organizationId, String templateKey);

  long countByOrganizationId(String organizationId);
}
