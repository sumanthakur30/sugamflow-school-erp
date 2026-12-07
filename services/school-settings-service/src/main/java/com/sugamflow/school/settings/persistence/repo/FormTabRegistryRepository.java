package com.sugamflow.school.settings.persistence.repo;

import com.sugamflow.school.settings.persistence.entity.FormTabRegistryEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FormTabRegistryRepository extends JpaRepository<FormTabRegistryEntity, Long> {
  List<FormTabRegistryEntity> findByFormKeyOrderByDefaultSequenceAsc(String formKey);
}
