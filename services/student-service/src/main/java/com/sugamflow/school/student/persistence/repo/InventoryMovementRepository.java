package com.sugamflow.school.student.persistence.repo;

import com.sugamflow.school.student.persistence.entity.InventoryMovementEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InventoryMovementRepository extends JpaRepository<InventoryMovementEntity, UUID> {

  List<InventoryMovementEntity> findTop50ByOrganizationIdAndItemIdOrderByCreatedAtDesc(
      String organizationId, UUID itemId);
}
