package com.sugamflow.school.workflow.persistence.repo;

import com.sugamflow.school.workflow.persistence.entity.WorkflowTaskEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface WorkflowTaskRepository extends JpaRepository<WorkflowTaskEntity, UUID> {

  Optional<WorkflowTaskEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  List<WorkflowTaskEntity> findByInstanceIdOrderByStepSequenceAscCreatedAtAsc(UUID instanceId);

  Optional<WorkflowTaskEntity> findFirstByInstanceIdAndStatusOrderByCreatedAtDesc(
      UUID instanceId, String status);

  List<WorkflowTaskEntity> findByOrganizationIdAndAssigneeRoleAndStatusOrderBySlaDueAtAscCreatedAtAsc(
      String organizationId, String assigneeRole, String status);

  List<WorkflowTaskEntity> findByOrganizationIdAndStatusOrderBySlaDueAtAscCreatedAtAsc(
      String organizationId, String status);

  long countByOrganizationIdAndAssigneeRoleAndStatus(
      String organizationId, String assigneeRole, String status);

  long countByOrganizationIdAndStatus(String organizationId, String status);

  @Query(
      """
      select t from WorkflowTaskEntity t
      where t.status = 'PENDING'
        and t.slaDueAt is not null
        and t.slaDueAt < :now
        and t.escalatedAt is null
      order by t.slaDueAt asc
      """)
  List<WorkflowTaskEntity> findDueForEscalation(@Param("now") Instant now);
}
