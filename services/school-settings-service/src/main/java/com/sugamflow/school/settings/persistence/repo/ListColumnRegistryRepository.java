package com.sugamflow.school.settings.persistence.repo;

import com.sugamflow.school.settings.persistence.entity.ListColumnRegistryEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ListColumnRegistryRepository extends JpaRepository<ListColumnRegistryEntity, Long> {
  List<ListColumnRegistryEntity> findByPageKeyOrderByDefaultSequenceAsc(String pageKey);
}
