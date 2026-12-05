package com.sugamflow.school.academic.persistence.repo;

import com.sugamflow.school.academic.persistence.entity.ProgramCohortEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProgramCohortRepository extends JpaRepository<ProgramCohortEntity, UUID> {
  List<ProgramCohortEntity> findByOrganizationIdOrderByBatchLabelAsc(String organizationId);

  List<ProgramCohortEntity> findByOrganizationIdAndProgramIdOrderByBatchLabelAsc(
      String organizationId, UUID programId);

  Optional<ProgramCohortEntity> findByIdAndOrganizationId(UUID id, String organizationId);
}
