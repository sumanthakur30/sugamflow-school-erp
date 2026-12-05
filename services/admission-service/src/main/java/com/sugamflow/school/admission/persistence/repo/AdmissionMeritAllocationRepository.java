package com.sugamflow.school.admission.persistence.repo;

import com.sugamflow.school.admission.persistence.entity.AdmissionMeritAllocationEntity;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AdmissionMeritAllocationRepository
    extends JpaRepository<AdmissionMeritAllocationEntity, UUID> {

  Optional<AdmissionMeritAllocationEntity> findByApplicationIdAndOrganizationId(
      UUID applicationId, String organizationId);

  List<AdmissionMeritAllocationEntity> findByOrganizationIdAndPoolIdOrderByRankNoAsc(
      String organizationId, UUID poolId);

  List<AdmissionMeritAllocationEntity> findByOrganizationIdAndApplicationIdIn(
      String organizationId, Collection<UUID> applicationIds);

  @Query(
      """
      select count(m) from AdmissionMeritAllocationEntity m
      where m.organizationId = :org
        and m.poolId = :poolId
        and upper(m.seatStatus) = 'ALLOCATED'
      """)
  long countAllocated(@Param("org") String organizationId, @Param("poolId") UUID poolId);

  @Query(
      """
      select count(m) from AdmissionMeritAllocationEntity m
      where m.organizationId = :org
        and m.poolId = :poolId
        and upper(m.seatStatus) = 'OFFERED'
      """)
  long countOffered(@Param("org") String organizationId, @Param("poolId") UUID poolId);

  @Query(
      """
      select count(m) from AdmissionMeritAllocationEntity m
      where m.organizationId = :org
        and m.poolId = :poolId
        and upper(m.seatStatus) = 'WAITLISTED'
      """)
  long countWaitlisted(@Param("org") String organizationId, @Param("poolId") UUID poolId);
}