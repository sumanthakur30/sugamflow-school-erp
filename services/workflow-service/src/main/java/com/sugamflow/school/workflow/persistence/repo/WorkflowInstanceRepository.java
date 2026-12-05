package com.sugamflow.school.workflow.persistence.repo;

import com.sugamflow.school.workflow.persistence.entity.WorkflowInstanceEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkflowInstanceRepository extends JpaRepository<WorkflowInstanceEntity, UUID> {

  Optional<WorkflowInstanceEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  Optional<WorkflowInstanceEntity>
      findFirstByOrganizationIdAndEntityTypeAndEntityIdAndWorkflowKeyAndStatusOrderByStartedAtDesc(
          String organizationId,
          String entityType,
          String entityId,
          String workflowKey,
          String status);

  Optional<WorkflowInstanceEntity>
      findFirstByOrganizationIdAndEntityTypeAndEntityIdAndStatusOrderByStartedAtDesc(
          String organizationId, String entityType, String entityId, String status);

  List<WorkflowInstanceEntity> findByOrganizationIdAndStatusOrderByUpdatedAtDesc(
      String organizationId, String status);
}
