package com.sugamflow.school.academic.persistence.repo;

import com.sugamflow.school.academic.persistence.entity.AcademicDepartmentEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AcademicDepartmentRepository extends JpaRepository<AcademicDepartmentEntity, UUID> {
  List<AcademicDepartmentEntity> findByOrganizationIdOrderByNameAsc(String organizationId);

  Optional<AcademicDepartmentEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  long countByOrganizationId(String organizationId);
}
