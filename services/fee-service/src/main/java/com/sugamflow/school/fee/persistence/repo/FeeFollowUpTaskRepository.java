package com.sugamflow.school.fee.persistence.repo;

import com.sugamflow.school.fee.persistence.entity.FeeFollowUpTaskEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FeeFollowUpTaskRepository extends JpaRepository<FeeFollowUpTaskEntity, UUID> {

  Optional<FeeFollowUpTaskEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  List<FeeFollowUpTaskEntity> findTop200ByOrganizationIdAndStatusOrderByDueAtAscCreatedAtAsc(
      String organizationId, String status);

  List<FeeFollowUpTaskEntity> findTop200ByOrganizationIdOrderByUpdatedAtDesc(String organizationId);
}
