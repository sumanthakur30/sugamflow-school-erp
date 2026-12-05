package com.sugamflow.school.exam.persistence.repo;

import com.sugamflow.school.exam.persistence.entity.GradingSchemeEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GradingSchemeRepository extends JpaRepository<GradingSchemeEntity, UUID> {

  List<GradingSchemeEntity> findByOrganizationIdAndActiveTrueOrderByUpdatedAtDesc(
      String organizationId);

  Optional<GradingSchemeEntity> findByIdAndOrganizationId(UUID id, String organizationId);
}
