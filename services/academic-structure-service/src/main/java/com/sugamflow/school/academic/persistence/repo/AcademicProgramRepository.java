package com.sugamflow.school.academic.persistence.repo;

import com.sugamflow.school.academic.persistence.entity.AcademicProgramEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AcademicProgramRepository extends JpaRepository<AcademicProgramEntity, UUID> {
  List<AcademicProgramEntity> findByOrganizationIdOrderByNameAsc(String organizationId);

  List<AcademicProgramEntity> findByOrganizationIdAndDepartmentIdOrderByNameAsc(
      String organizationId, UUID departmentId);

  Optional<AcademicProgramEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  long countByOrganizationId(String organizationId);
}
