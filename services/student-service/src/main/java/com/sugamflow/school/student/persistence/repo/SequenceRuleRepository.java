package com.sugamflow.school.student.persistence.repo;

import com.sugamflow.school.student.persistence.entity.SequenceRuleEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SequenceRuleRepository extends JpaRepository<SequenceRuleEntity, UUID> {

  List<SequenceRuleEntity> findByOrganizationIdAndSequenceKey(
      String organizationId, String sequenceKey);

  @Query(
      """
      select e from SequenceRuleEntity e
      where e.organizationId = :org
        and e.sequenceKey = :sequenceKey
        and (
          (e.branchId = :branch and e.academicSessionId = :session)
          or (e.branchId = :branch and e.academicSessionId is null)
          or (e.branchId is null and e.academicSessionId is null)
        )
      """)
  List<SequenceRuleEntity> findInheritanceCandidates(
      @Param("org") String organizationId,
      @Param("branch") String branchId,
      @Param("session") String academicSessionId,
      @Param("sequenceKey") String sequenceKey);

  @Query(
      """
      select e from SequenceRuleEntity e
      where e.organizationId = :org
        and e.sequenceKey = :sequenceKey
        and (
          (e.branchId = :branch and e.academicSessionId is null)
          or (e.branchId is null and e.academicSessionId is null)
        )
      """)
  List<SequenceRuleEntity> findInheritanceCandidatesWithoutSession(
      @Param("org") String organizationId,
      @Param("branch") String branchId,
      @Param("sequenceKey") String sequenceKey);

  @Query(
      """
      select e from SequenceRuleEntity e
      where e.organizationId = :org
        and e.sequenceKey = :sequenceKey
        and ((:branch is null and e.branchId is null) or e.branchId = :branch)
        and ((:session is null and e.academicSessionId is null) or e.academicSessionId = :session)
      """)
  Optional<SequenceRuleEntity> findExactScope(
      @Param("org") String organizationId,
      @Param("branch") String branchId,
      @Param("session") String academicSessionId,
      @Param("sequenceKey") String sequenceKey);
}