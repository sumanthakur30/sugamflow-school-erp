package com.sugamflow.school.settings.persistence.repo;

import com.sugamflow.school.settings.persistence.entity.ListViewConfigEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ListViewConfigRepository extends JpaRepository<ListViewConfigEntity, Long> {
  Optional<ListViewConfigEntity> findByOrganizationIdAndPageKeyAndScopeKindAndBranchIdIsNullAndRoleCodeIsNullAndUserIdIsNull(
      String organizationId, String pageKey, String scopeKind);

  List<ListViewConfigEntity> findByOrganizationIdAndPageKey(String organizationId, String pageKey);
}
