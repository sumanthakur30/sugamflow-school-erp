package com.sugamflow.school.student.persistence.repo;

import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface StudentRecordRepository extends JpaRepository<StudentRecordEntity, UUID> {

  List<StudentRecordEntity> findByOrganizationIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
      String organizationId);

  Page<StudentRecordEntity> findByOrganizationIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
      String organizationId, Pageable pageable);

  Page<StudentRecordEntity>
      findByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
          String organizationId, String branchId, String academicSessionId, Pageable pageable);

  List<StudentRecordEntity>
      findByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNullOrderByUpdatedAtDesc(
          String organizationId, String branchId, String academicSessionId);

  Page<StudentRecordEntity> findByOrganizationIdAndDeletedAtIsNotNullOrderByDeletedAtDesc(
      String organizationId, Pageable pageable);

  Optional<StudentRecordEntity> findByIdAndOrganizationId(UUID id, String organizationId);

  Optional<StudentRecordEntity> findByOrganizationIdAndSourceApplicationIdAndDeletedAtIsNull(
      String organizationId, UUID sourceApplicationId);

  Optional<StudentRecordEntity> findByOrganizationIdAndAdmissionNoIgnoreCaseAndDeletedAtIsNull(
      String organizationId, String admissionNo);

  @Query(
      value =
          """
          SELECT * FROM student_record s
          WHERE s.organization_id = :org
            AND s.deleted_at IS NULL
            AND lower(coalesce(s.answers->>'penNumber', '')) = lower(:pen)
          LIMIT 1
          """,
      nativeQuery = true)
  Optional<StudentRecordEntity> findActiveByPen(
      @Param("org") String organizationId, @Param("pen") String pen);

  /** Active student other than {@code selfId} whose Aadhaar digits equal {@code aadhaar} (case-insensitive). */
  @Query(
      value =
          """
          SELECT EXISTS (
            SELECT 1 FROM student_record s
            WHERE s.organization_id = :org
              AND s.deleted_at IS NULL
              AND s.id <> :selfId
              AND regexp_replace(
                    coalesce(nullif(btrim(s.answers->>'aadhaar'), ''), nullif(btrim(s.answers->>'aadhaarNumber'), ''), ''),
                    '\\D', '', 'g') = lower(:aadhaar)
          )
          """,
      nativeQuery = true)
  boolean existsOtherActiveWithAadhaar(
      @Param("org") String organizationId,
      @Param("aadhaar") String aadhaar,
      @Param("selfId") UUID selfId);

  @Query(
      value =
          """
          SELECT EXISTS (
            SELECT 1 FROM student_record s
            WHERE s.organization_id = :org
              AND s.deleted_at IS NULL
              AND s.id <> :selfId
              AND lower(btrim(coalesce(s.answers->>'penNumber', ''))) = lower(:pen)
          )
          """,
      nativeQuery = true)
  boolean existsOtherActiveWithPen(
      @Param("org") String organizationId, @Param("pen") String pen, @Param("selfId") UUID selfId);

  @Query(
      value =
          """
          SELECT EXISTS (
            SELECT 1 FROM student_record s
            WHERE s.organization_id = :org
              AND s.deleted_at IS NULL
              AND s.id <> :selfId
              AND lower(coalesce(nullif(btrim(s.answers->>'classApplied'), ''), nullif(btrim(s.answers->>'classSection'), ''), '')) = lower(:cls)
              AND lower(coalesce(nullif(btrim(s.answers->>'rollNo'), ''), nullif(btrim(s.answers->>'rollNumber'), ''), '')) = lower(:roll)
          )
          """,
      nativeQuery = true)
  boolean existsOtherActiveWithRollInClass(
      @Param("org") String organizationId,
      @Param("roll") String roll,
      @Param("cls") String cls,
      @Param("selfId") UUID selfId);

  long countByOrganizationIdAndDeletedAtIsNull(String organizationId);

  @Query(
      """
      select count(s) from StudentRecordEntity s
      where s.organizationId = :org
        and s.deletedAt is null
        and lower(s.admissionNo) like lower(concat(:prefix, '%'))
      """)
  long countByOrganizationAndAdmissionPrefix(
      @Param("org") String organizationId, @Param("prefix") String prefix);

  long countByOrganizationIdAndStatusAndDeletedAtIsNull(String organizationId, String status);

  long countByOrganizationIdAndBranchIdAndAcademicSessionIdAndDeletedAtIsNull(
      String organizationId, String branchId, String academicSessionId);

  long countByOrganizationIdAndBranchIdAndAcademicSessionIdAndStatusAndDeletedAtIsNull(
      String organizationId, String branchId, String academicSessionId, String status);

  @Query(
      value =
          """
          SELECT * FROM student_record s
          WHERE s.organization_id = :org
            AND (
              (:includeDeleted = true AND s.deleted_at IS NOT NULL)
              OR (:includeDeleted = false AND s.deleted_at IS NULL)
              OR (:includeDeleted IS NULL AND s.deleted_at IS NULL)
            )
            AND (:branchBlank = true OR s.branch_id = :branch)
            AND (:sessionBlank = true OR s.academic_session_id = :session)
            AND (:statusBlank = true OR s.status = :status)
            AND (
              :qBlank = true OR
              s.search_text LIKE concat('%', lower(cast(:q as text)), '%')
            )
            AND (
              :classBlank = true OR
              s.answers->>'classSection' = :classSection OR
              s.answers->>'classApplied' = :classSection
            )
            AND (
              :classLikeBlank = true OR
              replace(replace(lower(coalesce(s.answers->>'classApplied', '')), ' ', ''), '-', '')
                LIKE replace(replace(lower(cast(:classLike as text)), ' ', ''), '-', '') OR
              replace(replace(lower(coalesce(s.answers->>'classSection', '')), ' ', ''), '-', '')
                LIKE replace(replace(lower(cast(:classLike as text)), ' ', ''), '-', '') OR
              -- classGrade+section alone ("3a") and with Grade prefix ("grade3a") both match UI "Grade 3-A"
              replace(replace(lower(concat(
                coalesce(s.answers->>'classGrade', ''),
                coalesce(s.answers->>'sectionLetter', s.answers->>'section', '')
              )), ' ', ''), '-', '')
                LIKE replace(replace(lower(regexp_replace(cast(:classLike as text), '^\\s*grade\\s*', '', 'i')), ' ', ''), '-', '') OR
              replace(replace(lower(concat(
                'grade',
                coalesce(s.answers->>'classGrade', ''),
                coalesce(s.answers->>'sectionLetter', s.answers->>'section', '')
              )), ' ', ''), '-', '')
                LIKE replace(replace(lower(cast(:classLike as text)), ' ', ''), '-', '')
            )
            AND (:genderBlank = true OR lower(coalesce(s.answers->>'gender', '')) = lower(cast(:gender as text)))
            AND (:categoryBlank = true OR lower(coalesce(s.answers->>'category', '')) = lower(cast(:category as text)))
            AND (:houseBlank = true OR lower(coalesce(s.answers->>'house', '')) = lower(cast(:house as text)))
            AND (:transportBlank = true OR lower(coalesce(s.answers->>'transport', 'false')) IN ('true','yes','1'))
            AND (:hostelBlank = true OR lower(coalesce(s.answers->>'hostel', 'false')) IN ('true','yes','1'))
            AND (:scholarshipBlank = true OR lower(coalesce(s.answers->>'scholarship', 'false')) IN ('true','yes','1'))
          ORDER BY
            CASE
              WHEN :qBlank = true THEN 3
              WHEN lower(coalesce(s.answers->>'fullName', s.answers->>'studentName', ''))
                LIKE lower(cast(:q as text)) || '%' THEN 0
              WHEN lower(coalesce(s.answers->>'fullName', s.answers->>'studentName', ''))
                LIKE '%' || lower(cast(:q as text)) || '%' THEN 1
              WHEN lower(coalesce(s.admission_no, '')) LIKE '%' || lower(cast(:q as text)) || '%' THEN 2
              ELSE 3
            END,
            s.updated_at DESC
          """,
      countQuery =
          """
          SELECT count(*) FROM student_record s
          WHERE s.organization_id = :org
            AND (
              (:includeDeleted = true AND s.deleted_at IS NOT NULL)
              OR (:includeDeleted = false AND s.deleted_at IS NULL)
              OR (:includeDeleted IS NULL AND s.deleted_at IS NULL)
            )
            AND (:branchBlank = true OR s.branch_id = :branch)
            AND (:sessionBlank = true OR s.academic_session_id = :session)
            AND (:statusBlank = true OR s.status = :status)
            AND (
              :qBlank = true OR
              s.search_text LIKE concat('%', lower(cast(:q as text)), '%')
            )
            AND (
              :classBlank = true OR
              s.answers->>'classSection' = :classSection OR
              s.answers->>'classApplied' = :classSection
            )
            AND (
              :classLikeBlank = true OR
              replace(replace(lower(coalesce(s.answers->>'classApplied', '')), ' ', ''), '-', '')
                LIKE replace(replace(lower(cast(:classLike as text)), ' ', ''), '-', '') OR
              replace(replace(lower(coalesce(s.answers->>'classSection', '')), ' ', ''), '-', '')
                LIKE replace(replace(lower(cast(:classLike as text)), ' ', ''), '-', '') OR
              replace(replace(lower(concat(
                coalesce(s.answers->>'classGrade', ''),
                coalesce(s.answers->>'sectionLetter', s.answers->>'section', '')
              )), ' ', ''), '-', '')
                LIKE replace(replace(lower(regexp_replace(cast(:classLike as text), '^\\s*grade\\s*', '', 'i')), ' ', ''), '-', '') OR
              replace(replace(lower(concat(
                'grade',
                coalesce(s.answers->>'classGrade', ''),
                coalesce(s.answers->>'sectionLetter', s.answers->>'section', '')
              )), ' ', ''), '-', '')
                LIKE replace(replace(lower(cast(:classLike as text)), ' ', ''), '-', '')
            )
            AND (:genderBlank = true OR lower(coalesce(s.answers->>'gender', '')) = lower(cast(:gender as text)))
            AND (:categoryBlank = true OR lower(coalesce(s.answers->>'category', '')) = lower(cast(:category as text)))
            AND (:houseBlank = true OR lower(coalesce(s.answers->>'house', '')) = lower(cast(:house as text)))
            AND (:transportBlank = true OR lower(coalesce(s.answers->>'transport', 'false')) IN ('true','yes','1'))
            AND (:hostelBlank = true OR lower(coalesce(s.answers->>'hostel', 'false')) IN ('true','yes','1'))
            AND (:scholarshipBlank = true OR lower(coalesce(s.answers->>'scholarship', 'false')) IN ('true','yes','1'))
          """,
      nativeQuery = true)
  Page<StudentRecordEntity> searchDirectory(
      @Param("org") String org,
      @Param("branch") String branch,
      @Param("branchBlank") boolean branchBlank,
      @Param("session") String session,
      @Param("sessionBlank") boolean sessionBlank,
      @Param("status") String status,
      @Param("statusBlank") boolean statusBlank,
      @Param("q") String q,
      @Param("qBlank") boolean qBlank,
      @Param("classSection") String classSection,
      @Param("classBlank") boolean classBlank,
      @Param("classLike") String classLike,
      @Param("classLikeBlank") boolean classLikeBlank,
      @Param("gender") String gender,
      @Param("genderBlank") boolean genderBlank,
      @Param("category") String category,
      @Param("categoryBlank") boolean categoryBlank,
      @Param("house") String house,
      @Param("houseBlank") boolean houseBlank,
      @Param("transportBlank") boolean transportBlank,
      @Param("hostelBlank") boolean hostelBlank,
      @Param("scholarshipBlank") boolean scholarshipBlank,
      @Param("includeDeleted") Boolean includeDeleted,
      Pageable pageable);

  @Query(
      value =
          """
          SELECT DISTINCT coalesce(
            nullif(btrim(s.answers->>'classApplied'), ''),
            nullif(btrim(s.answers->>'classSection'), ''),
            nullif(btrim(concat_ws('-',
              nullif(btrim(s.answers->>'classGrade'), ''),
              nullif(btrim(coalesce(s.answers->>'sectionLetter', s.answers->>'section')), '')
            )), '')
          )
          FROM student_record s
          WHERE s.organization_id = :org
            AND s.deleted_at IS NULL
            AND (:branchBlank = true OR s.branch_id = :branch)
            AND (:sessionBlank = true OR s.academic_session_id = :session)
            AND (:statusBlank = true OR s.status = :status)
          """,
      nativeQuery = true)
  List<String> distinctClassLabels(
      @Param("org") String org,
      @Param("branch") String branch,
      @Param("branchBlank") boolean branchBlank,
      @Param("session") String session,
      @Param("sessionBlank") boolean sessionBlank,
      @Param("status") String status,
      @Param("statusBlank") boolean statusBlank);

  /**
   * Distinct student ids (the primary key). A student is one row, so a section assignment does not
   * add a second count. Soft-deleted rows and any status other than the supplied billable status are
   * excluded.
   */
  @Query(
      """
      SELECT COUNT(s.id) FROM StudentRecordEntity s
      WHERE s.organizationId = :organizationId
        AND s.deletedAt IS NULL
        AND UPPER(s.status) = UPPER(:status)
      """)
  long countBillableActiveStudents(
      @Param("organizationId") String organizationId, @Param("status") String status);

  /**
   * SPM-9 / D7 - SQL gender aggregate (matches prior in-memory heuristic: male-prefix or boy =
   * boys; female-prefix or girl = girls). Scoped when branch/session blanks are false.
   */
  @Query(
      value =
          """
          SELECT count(*) FROM student_record s
          WHERE s.organization_id = :org
            AND s.deleted_at IS NULL
            AND (:branchBlank = true OR s.branch_id = :branch)
            AND (:sessionBlank = true OR s.academic_session_id = :session)
            AND (
              lower(coalesce(s.answers->>'gender', '')) LIKE 'm%'
              OR lower(coalesce(s.answers->>'gender', '')) = 'boy'
            )
          """,
      nativeQuery = true)
  long countBoys(
      @Param("org") String org,
      @Param("branch") String branch,
      @Param("branchBlank") boolean branchBlank,
      @Param("session") String session,
      @Param("sessionBlank") boolean sessionBlank);

  @Query(
      value =
          """
          SELECT count(*) FROM student_record s
          WHERE s.organization_id = :org
            AND s.deleted_at IS NULL
            AND (:branchBlank = true OR s.branch_id = :branch)
            AND (:sessionBlank = true OR s.academic_session_id = :session)
            AND (
              lower(coalesce(s.answers->>'gender', '')) LIKE 'f%'
              OR lower(coalesce(s.answers->>'gender', '')) = 'girl'
            )
          """,
      nativeQuery = true)
  long countGirls(
      @Param("org") String org,
      @Param("branch") String branch,
      @Param("branchBlank") boolean branchBlank,
      @Param("session") String session,
      @Param("sessionBlank") boolean sessionBlank);

  @Query(
      value =
          """
          SELECT count(*) FROM student_record s
          WHERE s.organization_id = :org
            AND s.deleted_at IS NULL
            AND (:branchBlank = true OR s.branch_id = :branch)
            AND (:sessionBlank = true OR s.academic_session_id = :session)
            AND s.created_at >= :since
          """,
      nativeQuery = true)
  long countCreatedSince(
      @Param("org") String org,
      @Param("branch") String branch,
      @Param("branchBlank") boolean branchBlank,
      @Param("session") String session,
      @Param("sessionBlank") boolean sessionBlank,
      @Param("since") Instant since);

  @Query(
      value =
          """
          SELECT coalesce(
                   nullif(btrim(s.answers->>'classSection'), ''),
                   nullif(btrim(s.answers->>'classApplied'), ''),
                   ''
                 ) AS cls,
                 count(*) AS cnt
          FROM student_record s
          WHERE s.organization_id = :org
            AND s.deleted_at IS NULL
            AND (:branchBlank = true OR s.branch_id = :branch)
            AND (:sessionBlank = true OR s.academic_session_id = :session)
          GROUP BY 1
          HAVING coalesce(
                   nullif(btrim(s.answers->>'classSection'), ''),
                   nullif(btrim(s.answers->>'classApplied'), ''),
                   ''
                 ) <> ''
          ORDER BY cls
          """,
      nativeQuery = true)
  List<Object[]> countByClassLabel(
      @Param("org") String org,
      @Param("branch") String branch,
      @Param("branchBlank") boolean branchBlank,
      @Param("session") String session,
      @Param("sessionBlank") boolean sessionBlank);

  @Query(
      value =
          """
          SELECT coalesce(nullif(btrim(s.branch_id), ''), 'unknown') AS branch,
                 count(*) AS cnt
          FROM student_record s
          WHERE s.organization_id = :org
            AND s.deleted_at IS NULL
            AND (:branchBlank = true OR s.branch_id = :branch)
            AND (:sessionBlank = true OR s.academic_session_id = :session)
          GROUP BY 1
          ORDER BY branch
          """,
      nativeQuery = true)
  List<Object[]> countByBranchId(
      @Param("org") String org,
      @Param("branch") String branch,
      @Param("branchBlank") boolean branchBlank,
      @Param("session") String session,
      @Param("sessionBlank") boolean sessionBlank);

  /**
   * One count per student id. Class label prefers the stored grade, then class-section, then the
   * class applied for. Gender is the raw recorded value so the report can use the same boys/girls
   * rule as the directory summary.
   */
  @Query(
      value =
          """
          SELECT coalesce(
                   nullif(btrim(s.answers->>'classGrade'), ''),
                   nullif(btrim(s.answers->>'classSection'), ''),
                   nullif(btrim(s.answers->>'classApplied'), ''),
                   ''
                 ) AS cls,
                 coalesce(s.answers->>'gender', '') AS gender,
                 count(*) AS cnt
          FROM student_record s
          WHERE s.organization_id = :org
            AND s.deleted_at IS NULL
            AND (:branchBlank = true OR s.branch_id = :branch)
            AND (:sessionBlank = true OR s.academic_session_id = :session)
            AND (:statusBlank = true OR upper(s.status) = upper(:status))
          GROUP BY 1, 2
          """,
      nativeQuery = true)
  List<Object[]> countGenderByClassLabel(
      @Param("org") String org,
      @Param("branch") String branch,
      @Param("branchBlank") boolean branchBlank,
      @Param("session") String session,
      @Param("sessionBlank") boolean sessionBlank,
      @Param("status") String status,
      @Param("statusBlank") boolean statusBlank);
}
