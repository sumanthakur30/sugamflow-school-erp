package com.sugamflow.school.student.persistence.repo;

import com.sugamflow.school.student.persistence.entity.MigrationRunEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MigrationRunRepository extends JpaRepository<MigrationRunEntity, UUID> {

  List<MigrationRunEntity> findByOrganizationIdOrderByCreatedAtDesc(String organizationId);

  Optional<MigrationRunEntity> findByIdAndOrganizationId(UUID id, String organizationId);
}
