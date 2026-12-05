package com.sugamflow.school.notification.persistence.repo;

import com.sugamflow.school.notification.persistence.entity.NotificationChannelCatalogEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationChannelCatalogRepository
    extends JpaRepository<NotificationChannelCatalogEntity, String> {

  List<NotificationChannelCatalogEntity> findByEnabledTrueOrderBySortOrderAscChannelKeyAsc();
}