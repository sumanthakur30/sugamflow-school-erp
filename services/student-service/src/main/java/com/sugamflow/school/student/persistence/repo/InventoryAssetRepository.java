package com.sugamflow.school.student.persistence.repo;

import com.sugamflow.school.student.persistence.entity.InventoryAssetEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InventoryAssetRepository extends JpaRepository<InventoryAssetEntity, UUID> {

  List<InventoryAssetEntity> findByOrganizationIdOrderByNameAsc(String organizationId);

  Optional<InventoryAssetEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  boolean existsByOrganizationIdAndAssetTagIgnoreCase(String organizationId, String assetTag);
}
