package com.sugamflow.school.attendance.persistence.repo;

import com.sugamflow.school.attendance.persistence.entity.AttendancePendingEscalationEntity;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AttendancePendingEscalationRepository
    extends JpaRepository<AttendancePendingEscalationEntity, UUID> {

  Optional<AttendancePendingEscalationEntity>
      findByOrganizationIdAndSectionIdAndAttendanceDate(
          String organizationId, UUID sectionId, LocalDate attendanceDate);

  @Query(
      """
      select e from AttendancePendingEscalationEntity e
      where e.status in ('PENDING', 'FAILED')
        and e.attempts < :maxAttempts
      order by e.createdAt asc
      """)
  List<AttendancePendingEscalationEntity> findRetryable(
      @Param("maxAttempts") int maxAttempts, Pageable pageable);
}
