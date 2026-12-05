package com.sugamflow.school.academic.persistence.repo;

import com.sugamflow.school.academic.persistence.entity.StudentCourseRegistrationEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StudentCourseRegistrationRepository
    extends JpaRepository<StudentCourseRegistrationEntity, UUID> {
  List<StudentCourseRegistrationEntity> findByOrganizationIdAndStudentIdOrderByRegisteredAtDesc(
      String organizationId, UUID studentId);

  List<StudentCourseRegistrationEntity> findByOrganizationIdAndTermIdOrderByRegisteredAtDesc(
      String organizationId, UUID termId);

  List<StudentCourseRegistrationEntity> findByOrganizationIdOrderByRegisteredAtDesc(String organizationId);

  Optional<StudentCourseRegistrationEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  long countByOrganizationId(String organizationId);
}
