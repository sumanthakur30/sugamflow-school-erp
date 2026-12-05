package com.sugamflow.school.student.persistence.repo;

import com.sugamflow.school.student.persistence.entity.StudentDocumentEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface StudentDocumentRepository extends JpaRepository<StudentDocumentEntity, UUID> {

  List<StudentDocumentEntity> findByOrganizationIdAndStudentIdOrderByIssuedAtDesc(
      String organizationId, UUID studentId);

  List<StudentDocumentEntity> findByOrganizationIdOrderByIssuedAtDesc(String organizationId);

  Optional<StudentDocumentEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  Optional<StudentDocumentEntity> findByVerificationToken(String verificationToken);

  List<StudentDocumentEntity> findTop200ByOrganizationIdAndStatusOrderByIssuedAtDesc(
      String organizationId, String status);

  Optional<StudentDocumentEntity>
      findFirstByOrganizationIdAndAdmissionNoAndDocumentTypeAndStatusOrderByIssuedAtDesc(
          String organizationId, String admissionNo, String documentType, String status);

  long countByOrganizationIdAndStatus(String organizationId, String status);

  @Query(
      """
      select e.documentType, count(e) from StudentDocumentEntity e
      where e.organizationId = :organizationId and e.status = :status
      group by e.documentType
      order by e.documentType
      """)
  List<Object[]> countByOrganizationIdAndStatusGroupByDocumentType(
      @Param("organizationId") String organizationId, @Param("status") String status);
}
