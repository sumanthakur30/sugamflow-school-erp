package com.sugamflow.school.student.persistence.repo;

import com.sugamflow.school.student.persistence.entity.SequenceCounterEntity;
import java.util.Optional;
import java.util.UUID;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SequenceCounterRepository extends JpaRepository<SequenceCounterEntity, UUID> {

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query(
      """
      select c from SequenceCounterEntity c
      where c.organizationId = :org
        and c.sequenceKey = :sequenceKey
        and c.stem = :stem
        and ((:branch is null and c.branchId is null) or c.branchId = :branch)
        and ((:session is null and c.academicSessionId is null) or c.academicSessionId = :session)
      """)
  Optional<SequenceCounterEntity> findForAllocation(
      @Param("org") String organizationId,
      @Param("branch") String branchId,
      @Param("session") String academicSessionId,
      @Param("sequenceKey") String sequenceKey,
      @Param("stem") String stem);
}