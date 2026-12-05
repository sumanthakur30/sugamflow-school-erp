package com.sugamflow.school.student.persistence.repo;

import com.sugamflow.school.student.persistence.entity.StudentWellnessRecordEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface StudentWellnessRecordRepository
    extends JpaRepository<StudentWellnessRecordEntity, UUID> {

  Optional<StudentWellnessRecordEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  List<StudentWellnessRecordEntity> findByOrganizationIdOrderByOccurredAtDesc(String organizationId);

  List<StudentWellnessRecordEntity> findByOrganizationIdAndStudentIdOrderByOccurredAtDesc(
      String organizationId, UUID studentId);

  @Query(
      """
      select r from StudentWellnessRecordEntity r
      where r.organizationId = :org
        and (:categoryBlank = true or r.category = :category)
        and (:statusBlank = true or r.status = :status)
        and (:studentBlank = true or r.studentId = :studentId)
      order by r.occurredAt desc
      """)
  List<StudentWellnessRecordEntity> findFiltered(
      @Param("org") String organizationId,
      @Param("category") String category,
      @Param("categoryBlank") boolean categoryBlank,
      @Param("status") String status,
      @Param("statusBlank") boolean statusBlank,
      @Param("studentId") UUID studentId,
      @Param("studentBlank") boolean studentBlank);

  long countByOrganizationIdAndCategory(String organizationId, String category);

  long countByOrganizationIdAndStatus(String organizationId, String status);

  long countByOrganizationIdAndCategoryAndStatus(
      String organizationId, String category, String status);
}
