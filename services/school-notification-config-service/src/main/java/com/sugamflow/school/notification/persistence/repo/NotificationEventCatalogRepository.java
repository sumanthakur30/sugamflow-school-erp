package com.sugamflow.school.notification.persistence.repo;

import com.sugamflow.school.notification.persistence.entity.NotificationEventCatalogEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationEventCatalogRepository
    extends JpaRepository<NotificationEventCatalogEntity, String> {

  List<NotificationEventCatalogEntity> findByEnabledTrueOrderBySortOrderAscEventKeyAsc();
}
