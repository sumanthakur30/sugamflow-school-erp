package com.sugamflow.school.settings.persistence.repo;

import com.sugamflow.school.settings.persistence.entity.ListPageRegistryEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ListPageRegistryRepository extends JpaRepository<ListPageRegistryEntity, Long> {
  Optional<ListPageRegistryEntity> findByPageKey(String pageKey);

  List<ListPageRegistryEntity> findByActiveTrueOrderByModuleKeyAscTitleAsc();

  List<ListPageRegistryEntity> findByActiveTrueAndModuleKeyOrderByTitleAsc(String moduleKey);
}
