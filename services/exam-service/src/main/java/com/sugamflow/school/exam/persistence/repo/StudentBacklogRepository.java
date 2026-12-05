package com.sugamflow.school.exam.persistence.repo;

import com.sugamflow.school.exam.persistence.entity.StudentBacklogEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StudentBacklogRepository extends JpaRepository<StudentBacklogEntity, UUID> {
  List<StudentBacklogEntity> findByOrganizationIdAndStudentIdOrderByUpdatedAtDesc(
      String organizationId, UUID studentId);

  List<StudentBacklogEntity> findByOrganizationIdAndStudentIdAndStatusOrderByUpdatedAtDesc(
      String organizationId, UUID studentId, String status);

  Optional<StudentBacklogEntity> findByIdAndOrganizationId(UUID id, String organizationId);
}
