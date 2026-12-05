package com.sugamflow.school.fee.persistence.repo;

import com.sugamflow.school.fee.persistence.entity.FeeDemandBillBatchEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FeeDemandBillBatchRepository extends JpaRepository<FeeDemandBillBatchEntity, UUID> {

  Optional<FeeDemandBillBatchEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  Optional<FeeDemandBillBatchEntity> findByOrganizationIdAndIdempotencyKey(
      String organizationId, String idempotencyKey);

  List<FeeDemandBillBatchEntity> findTop50ByOrganizationIdOrderByCreatedAtDesc(String organizationId);
}
