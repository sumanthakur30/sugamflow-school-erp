package com.sugamflow.school.formbuilder.version;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FormVersionRepository extends JpaRepository<FormVersionEntity, Long> {

  List<FormVersionEntity> findByOrganizationIdAndFormKeyOrderByVersionDesc(
      String organizationId, String formKey);

  Optional<FormVersionEntity> findByOrganizationIdAndFormKeyAndVersion(
      String organizationId, String formKey, int version);
}
