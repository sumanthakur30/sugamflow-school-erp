package com.sugamflow.school.attendance.persistence.repo;

import com.sugamflow.school.attendance.persistence.entity.AttendanceSessionEntity;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AttendanceSessionRepository extends JpaRepository<AttendanceSessionEntity, UUID> {

  @Query(
      "select count(distinct s.sectionId) from AttendanceSessionEntity s"
          + " where s.organizationId = :org"
          + " and s.attendanceDate = :day"
          + " and (:branchBlank = true or s.branchId = :branch)"
          + " and (:sessionBlank = true or s.academicSessionId = :session)"
          + " and upper(s.status) in ('SUBMITTED', 'LOCKED', 'MARKED', 'COMPLETE')")
  long countMarkedSections(
      @Param("org") String organizationId,
      @Param("branch") String branch,
      @Param("branchBlank") boolean branchBlank,
      @Param("session") String session,
      @Param("sessionBlank") boolean sessionBlank,
      @Param("day") LocalDate day);

  @Query(
      "select count(s) from AttendanceSessionEntity s"
          + " where s.organizationId = :org"
          + " and s.attendanceDate = :day"
          + " and (:branchBlank = true or s.branchId = :branch)"
          + " and (:sessionBlank = true or s.academicSessionId = :session)")
  long countSessionsForDay(
      @Param("org") String organizationId,
      @Param("branch") String branch,
      @Param("branchBlank") boolean branchBlank,
      @Param("session") String session,
      @Param("sessionBlank") boolean sessionBlank,
      @Param("day") LocalDate day);

  Optional<AttendanceSessionEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  Optional<AttendanceSessionEntity>
      findByOrganizationIdAndSectionIdAndAttendanceDateAndPeriodId(
          String organizationId, UUID sectionId, LocalDate attendanceDate, UUID periodId);

  Optional<AttendanceSessionEntity>
      findByOrganizationIdAndSectionIdAndAttendanceDateAndPeriodIdIsNull(
          String organizationId, UUID sectionId, LocalDate attendanceDate);

  List<AttendanceSessionEntity> findByOrganizationIdAndSectionIdAndAttendanceDateBetweenOrderByAttendanceDateDesc(
      String organizationId, UUID sectionId, LocalDate from, LocalDate to);

  @Query(
      "select s from AttendanceSessionEntity s"
          + " where s.organizationId = :org"
          + " and s.attendanceDate between :from and :to"
          + " and s.periodId is null"
          + " and (:branchBlank = true or s.branchId = :branch)"
          + " and (:sessionBlank = true or s.academicSessionId = :session)")
  List<AttendanceSessionEntity> findDailySessionsInRange(
      @Param("org") String organizationId,
      @Param("branch") String branch,
      @Param("branchBlank") boolean branchBlank,
      @Param("session") String session,
      @Param("sessionBlank") boolean sessionBlank,
      @Param("from") LocalDate from,
      @Param("to") LocalDate to);

  @Query("select distinct s.organizationId from AttendanceSessionEntity s")
  List<String> findDistinctOrganizationIds();

  boolean existsByOrganizationIdAndSectionId(String organizationId, UUID sectionId);
}
