package com.sugamflow.school.exam.persistence.repo;

import com.sugamflow.school.exam.persistence.entity.StudentTermGpaEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StudentTermGpaRepository extends JpaRepository<StudentTermGpaEntity, UUID> {
  List<StudentTermGpaEntity> findByOrganizationIdAndStudentIdOrderByUpdatedAtDesc(
      String organizationId, UUID studentId);

  Optional<StudentTermGpaEntity> findFirstByOrganizationIdAndStudentIdOrderByUpdatedAtDesc(
      String organizationId, UUID studentId);
}
