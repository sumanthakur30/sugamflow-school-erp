package com.sugamflow.school.student.persistence.repo;

import com.sugamflow.school.student.persistence.entity.CertificateNumberSeriesCounterEntity;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CertificateNumberSeriesCounterRepository
    extends JpaRepository<CertificateNumberSeriesCounterEntity, UUID> {

  Optional<CertificateNumberSeriesCounterEntity>
      findByOrganizationIdAndSeriesKeyAndAcademicSessionId(
          String organizationId, String seriesKey, String academicSessionId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query(
      """
      select c from CertificateNumberSeriesCounterEntity c
      where c.organizationId = :org
        and c.seriesKey = :seriesKey
        and c.academicSessionId = :session
      """)
  Optional<CertificateNumberSeriesCounterEntity> findForAllocation(
      @Param("org") String organizationId,
      @Param("seriesKey") String seriesKey,
      @Param("session") String academicSessionId);
}
