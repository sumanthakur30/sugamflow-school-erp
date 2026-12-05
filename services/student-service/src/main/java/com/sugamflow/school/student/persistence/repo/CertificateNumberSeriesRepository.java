package com.sugamflow.school.student.persistence.repo;

import com.sugamflow.school.student.persistence.entity.CertificateNumberSeriesEntity;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CertificateNumberSeriesRepository
    extends JpaRepository<CertificateNumberSeriesEntity, UUID> {

  List<CertificateNumberSeriesEntity> findByOrganizationIdOrderBySeriesKeyAsc(String organizationId);

  Optional<CertificateNumberSeriesEntity> findByOrganizationIdAndSeriesKey(
      String organizationId, String seriesKey);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query(
      """
      select s from CertificateNumberSeriesEntity s
      where s.organizationId = :org and s.seriesKey = :seriesKey
      """)
  Optional<CertificateNumberSeriesEntity> findForAllocation(
      @Param("org") String organizationId, @Param("seriesKey") String seriesKey);
}
