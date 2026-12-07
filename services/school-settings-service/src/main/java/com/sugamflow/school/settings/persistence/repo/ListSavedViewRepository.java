package com.sugamflow.school.settings.persistence.repo;

import com.sugamflow.school.settings.persistence.entity.ListSavedViewEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ListSavedViewRepository extends JpaRepository<ListSavedViewEntity, Long> {

  @Query(
      """
      select v from ListSavedViewEntity v
      where v.organizationId = :org
        and v.pageKey = :pageKey
        and (v.ownerUserId = :userId or v.shared = true)
      order by v.name asc
      """)
  List<ListSavedViewEntity> findVisible(
      @Param("org") String organizationId,
      @Param("pageKey") String pageKey,
      @Param("userId") String userId);

  Optional<ListSavedViewEntity> findByIdAndOrganizationId(Long id, String organizationId);

  Optional<ListSavedViewEntity> findByOrganizationIdAndPageKeyAndOwnerUserIdAndNameIgnoreCase(
      String organizationId, String pageKey, String ownerUserId, String name);
}
