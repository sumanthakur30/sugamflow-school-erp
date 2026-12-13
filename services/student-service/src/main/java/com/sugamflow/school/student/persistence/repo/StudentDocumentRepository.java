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

  long countByOrganizationIdAndDocumentTypeAndStatus(
      String organizationId, String documentType, String status);

  @Query(
      """
      select e.documentType, count(e) from StudentDocumentEntity e
      where e.organizationId = :organizationId and e.status = :status
      group by e.documentType
      order by e.documentType
      """)
  List<Object[]> countByOrganizationIdAndStatusGroupByDocumentType(
      @Param("organizationId") String organizationId, @Param("status") String status);

  List<StudentDocumentEntity>
      findByOrganizationIdAndStudentIdAndDocumentTypeAndStatusOrderByIssuedAtDesc(
          String organizationId, UUID studentId, String documentType, String status);

  List<StudentDocumentEntity>
      findByOrganizationIdAndSubjectTypeAndSubjectIdAndDocumentTypeAndStatusOrderByIssuedAtDesc(
          String organizationId,
          String subjectType,
          UUID subjectId,
          String documentType,
          String status);

  /** Active students with no active student ID_CARD (pending issuance). */
  @Query(
      """
      select count(s) from StudentRecordEntity s
      where s.organizationId = :organizationId
        and s.deletedAt is null
        and upper(s.status) = 'ACTIVE'
        and not exists (
          select 1 from StudentDocumentEntity d
          where d.organizationId = s.organizationId
            and d.studentId = s.id
            and d.documentType = 'ID_CARD'
            and upper(d.status) = 'ISSUED'
            and (d.subjectType is null or d.subjectType = '' or upper(d.subjectType) = 'STUDENT')
        )
      """)
  long countStudentsPendingIdCard(@Param("organizationId") String organizationId);

  /**
   * Active students whose profile was updated after their latest active ID_CARD was issued
   * (reissue required to pick up new data).
   */
  @Query(
      """
      select count(distinct s.id) from StudentRecordEntity s, StudentDocumentEntity d
      where s.organizationId = :organizationId
        and d.organizationId = :organizationId
        and d.studentId = s.id
        and d.documentType = 'ID_CARD'
        and upper(d.status) = 'ISSUED'
        and (d.subjectType is null or d.subjectType = '' or upper(d.subjectType) = 'STUDENT')
        and s.deletedAt is null
        and upper(s.status) = 'ACTIVE'
        and s.updatedAt is not null
        and d.issuedAt is not null
        and s.updatedAt > d.issuedAt
        and d.issuedAt = (
          select max(d2.issuedAt) from StudentDocumentEntity d2
          where d2.organizationId = d.organizationId
            and d2.studentId = d.studentId
            and d2.documentType = 'ID_CARD'
            and upper(d2.status) = 'ISSUED'
            and (d2.subjectType is null or d2.subjectType = '' or upper(d2.subjectType) = 'STUDENT')
        )
      """)
  long countStudentsReissueRequired(@Param("organizationId") String organizationId);
}
