package com.sugamflow.school.student.persistence.repo;

import com.sugamflow.school.student.persistence.entity.InventoryItemEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InventoryItemRepository extends JpaRepository<InventoryItemEntity, UUID> {

  List<InventoryItemEntity> findByOrganizationIdOrderByNameAsc(String organizationId);

  Optional<InventoryItemEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  Optional<InventoryItemEntity> findByOrganizationIdAndSkuIgnoreCase(String organizationId, String sku);

  boolean existsByOrganizationIdAndSkuIgnoreCase(String organizationId, String sku);
}
