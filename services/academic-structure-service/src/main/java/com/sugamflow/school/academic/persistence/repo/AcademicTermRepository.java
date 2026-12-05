package com.sugamflow.school.academic.persistence.repo;

import com.sugamflow.school.academic.persistence.entity.AcademicTermEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AcademicTermRepository extends JpaRepository<AcademicTermEntity, UUID> {
  List<AcademicTermEntity> findByOrganizationIdOrderByTermNoAscNameAsc(String organizationId);

  List<AcademicTermEntity> findByOrganizationIdAndProgramIdOrderByTermNoAsc(
      String organizationId, UUID programId);

  Optional<AcademicTermEntity> findByIdAndOrganizationId(UUID id, String organizationId);
}
