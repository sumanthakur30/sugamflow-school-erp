package com.sugamflow.school.student.persistence.repo;

import com.sugamflow.school.student.persistence.entity.StudentEnrollmentEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StudentEnrollmentRepository extends JpaRepository<StudentEnrollmentEntity, UUID> {

  List<StudentEnrollmentEntity> findByOrganizationIdAndStudentIdOrderByCreatedAtDesc(
      String organizationId, UUID studentId);

  List<StudentEnrollmentEntity> findByOrganizationIdAndMigrationRunId(
      String organizationId, UUID migrationRunId);
}
