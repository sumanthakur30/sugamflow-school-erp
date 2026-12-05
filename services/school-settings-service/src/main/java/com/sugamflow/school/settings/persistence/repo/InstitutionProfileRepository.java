package com.sugamflow.school.settings.persistence.repo;

import com.sugamflow.school.settings.persistence.entity.InstitutionProfileEntity;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InstitutionProfileRepository extends JpaRepository<InstitutionProfileEntity, Long> {
  Optional<InstitutionProfileEntity> findByOrganizationIdAndBranchId(
      String organizationId, String branchId);

  Optional<InstitutionProfileEntity> findFirstByOrganizationIdAndBranchIdIsNull(String organizationId);
}
