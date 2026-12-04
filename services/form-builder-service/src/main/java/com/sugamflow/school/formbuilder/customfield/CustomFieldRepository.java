package com.sugamflow.school.formbuilder.customfield;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CustomFieldRepository extends JpaRepository<CustomFieldEntity, Long> {

  List<CustomFieldEntity> findByOrganizationIdAndEntityTypeOrderBySortOrderAscFieldKeyAsc(
      String organizationId, String entityType);

  List<CustomFieldEntity> findByOrganizationIdAndEntityTypeAndStatusOrderBySortOrderAscFieldKeyAsc(
      String organizationId, String entityType, String status);

  Optional<CustomFieldEntity> findByOrganizationIdAndEntityTypeAndFieldKey(
      String organizationId, String entityType, String fieldKey);

  long countByOrganizationIdAndEntityTypeAndStatus(
      String organizationId, String entityType, String status);
}
