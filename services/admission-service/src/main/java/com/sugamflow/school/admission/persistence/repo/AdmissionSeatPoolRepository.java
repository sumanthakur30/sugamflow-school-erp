package com.sugamflow.school.admission.persistence.repo;

import com.sugamflow.school.admission.persistence.entity.AdmissionSeatPoolEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AdmissionSeatPoolRepository extends JpaRepository<AdmissionSeatPoolEntity, UUID> {

  Optional<AdmissionSeatPoolEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  @Query(
      """
      select p from AdmissionSeatPoolEntity p
      where p.organizationId = :org
        and (:branchBlank = true or p.branchId = :branch)
        and (:sessionBlank = true or p.academicSessionId = :session)
      order by lower(p.classLabel) asc
      """)
  List<AdmissionSeatPoolEntity> findScoped(
      @Param("org") String organizationId,
      @Param("branch") String branch,
      @Param("branchBlank") boolean branchBlank,
      @Param("session") String session,
      @Param("sessionBlank") boolean sessionBlank);

  @Query(
      value =
          """
          SELECT * FROM admission_seat_pool p
          WHERE p.organization_id = :org
            AND coalesce(p.branch_id, '') = coalesce(cast(:branch as text), '')
            AND coalesce(p.academic_session_id, '') = coalesce(cast(:session as text), '')
            AND lower(p.class_label) = lower(cast(:classLabel as text))
          LIMIT 1
          """,
      nativeQuery = true)
  Optional<AdmissionSeatPoolEntity> findByScopeAndClass(
      @Param("org") String organizationId,
      @Param("branch") String branch,
      @Param("session") String session,
      @Param("classLabel") String classLabel);
}
