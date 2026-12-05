package com.sugamflow.school.settings.persistence.repo;

import com.sugamflow.school.settings.persistence.entity.ModuleSettingsEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ModuleSettingsRepository extends JpaRepository<ModuleSettingsEntity, Long> {

  /** Legacy lookup used by older call sites; prefers branch-scoped rows without a session. */
  Optional<ModuleSettingsEntity> findByOrganizationIdAndBranchIdAndModuleKey(
      String organizationId, String branchId, String moduleKey);

  Optional<ModuleSettingsEntity>
      findByOrganizationIdAndBranchIdAndAcademicSessionIdAndModuleKey(
          String organizationId, String branchId, String academicSessionId, String moduleKey);

  @Query(
      """
      select e from ModuleSettingsEntity e
      where e.organizationId = :org
        and e.moduleKey = :moduleKey
        and (
          (e.branchId = :branch and e.academicSessionId = :session)
          or (e.branchId = :branch and e.academicSessionId is null)
          or (e.branchId is null and e.academicSessionId is null)
        )
      """)
  List<ModuleSettingsEntity> findInheritanceCandidates(
      @Param("org") String organizationId,
      @Param("branch") String branchId,
      @Param("session") String academicSessionId,
      @Param("moduleKey") String moduleKey);

  @Query(
      """
      select e from ModuleSettingsEntity e
      where e.organizationId = :org
        and e.moduleKey = :moduleKey
        and (
          (e.branchId = :branch and e.academicSessionId is null)
          or (e.branchId is null and e.academicSessionId is null)
        )
      """)
  List<ModuleSettingsEntity> findInheritanceCandidatesWithoutSession(
      @Param("org") String organizationId,
      @Param("branch") String branchId,
      @Param("moduleKey") String moduleKey);
}
