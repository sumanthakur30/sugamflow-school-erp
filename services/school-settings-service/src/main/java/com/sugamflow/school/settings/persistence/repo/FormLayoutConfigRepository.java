package com.sugamflow.school.settings.persistence.repo;

import com.sugamflow.school.settings.persistence.entity.FormLayoutConfigEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FormLayoutConfigRepository extends JpaRepository<FormLayoutConfigEntity, Long> {
  Optional<FormLayoutConfigEntity>
      findByOrganizationIdAndFormKeyAndScopeKindAndBranchIdIsNullAndRoleCodeIsNullAndUserIdIsNull(
          String organizationId, String formKey, String scopeKind);

  List<FormLayoutConfigEntity> findByOrganizationIdAndFormKey(String organizationId, String formKey);
}
