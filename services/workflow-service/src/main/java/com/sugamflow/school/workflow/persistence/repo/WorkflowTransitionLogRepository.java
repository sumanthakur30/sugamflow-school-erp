package com.sugamflow.school.workflow.persistence.repo;

import com.sugamflow.school.workflow.persistence.entity.WorkflowTransitionLogEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkflowTransitionLogRepository
    extends JpaRepository<WorkflowTransitionLogEntity, Long> {

  List<WorkflowTransitionLogEntity> findByInstanceIdOrderByCreatedAtAsc(UUID instanceId);
}
