package com.sugamflow.school.settings.persistence.repo;

import com.sugamflow.school.settings.persistence.entity.FormLayoutRegistryEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FormLayoutRegistryRepository extends JpaRepository<FormLayoutRegistryEntity, Long> {
  Optional<FormLayoutRegistryEntity> findByFormKey(String formKey);

  List<FormLayoutRegistryEntity> findByActiveTrueOrderByModuleKeyAscTitleAsc();

  List<FormLayoutRegistryEntity> findByActiveTrueAndModuleKeyOrderByTitleAsc(String moduleKey);
}
