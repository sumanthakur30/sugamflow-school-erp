package com.sugamflow.school.academic.persistence.repo;

import com.sugamflow.school.academic.persistence.entity.CourseCatalogEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CourseCatalogRepository extends JpaRepository<CourseCatalogEntity, UUID> {
  List<CourseCatalogEntity> findByOrganizationIdOrderByCodeAsc(String organizationId);

  List<CourseCatalogEntity> findByOrganizationIdAndProgramIdOrderByCodeAsc(
      String organizationId, UUID programId);

  Optional<CourseCatalogEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  long countByOrganizationId(String organizationId);
}
