package com.sugamflow.school.academic.persistence.repo;

import com.sugamflow.school.academic.persistence.entity.PlacementDriveEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PlacementDriveRepository extends JpaRepository<PlacementDriveEntity, UUID> {
  List<PlacementDriveEntity> findByOrganizationIdOrderByDriveDateDesc(String organizationId);

  Optional<PlacementDriveEntity> findByIdAndOrganizationId(UUID id, String organizationId);
}
