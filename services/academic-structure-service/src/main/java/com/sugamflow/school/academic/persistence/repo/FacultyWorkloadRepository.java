package com.sugamflow.school.academic.persistence.repo;

import com.sugamflow.school.academic.persistence.entity.FacultyWorkloadEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FacultyWorkloadRepository extends JpaRepository<FacultyWorkloadEntity, UUID> {
  List<FacultyWorkloadEntity> findByOrganizationIdOrderByFacultyUsernameAsc(String organizationId);

  List<FacultyWorkloadEntity> findByOrganizationIdAndFacultyUsernameOrderByUpdatedAtDesc(
      String organizationId, String facultyUsername);

  Optional<FacultyWorkloadEntity> findByIdAndOrganizationId(UUID id, String organizationId);
}
