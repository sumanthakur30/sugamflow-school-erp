package com.sugamflow.school.fee.persistence.repo;

import com.sugamflow.school.fee.persistence.entity.FeeDemandBillEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FeeDemandBillRepository extends JpaRepository<FeeDemandBillEntity, UUID> {

  List<FeeDemandBillEntity> findByBatchIdOrderByStudentNameAsc(UUID batchId);

  Optional<FeeDemandBillEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  List<FeeDemandBillEntity> findByOrganizationIdAndStudentRefAndPeriodKey(
      String organizationId, String studentRef, String periodKey);
}
