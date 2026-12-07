package com.sugamflow.school.settings.service;

import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.model.listconfig.ListSavedViewDef;
import com.sugamflow.school.settings.model.listconfig.ListSavedViewSaveRequest;
import com.sugamflow.school.settings.persistence.entity.ListPageRegistryEntity;
import com.sugamflow.school.settings.persistence.entity.ListSavedViewEntity;
import com.sugamflow.school.settings.persistence.repo.ListPageRegistryRepository;
import com.sugamflow.school.settings.persistence.repo.ListSavedViewRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Phase 7 — named saved views for list pages (owner + optional share). */
@Service
public class ListSavedViewService {

  private static final Set<Integer> PAGE_SIZES = Set.of(10, 20, 25, 50, 100, 200);
  private static final int MAX_NAME = 128;

  private final ListPageRegistryRepository pages;
  private final ListSavedViewRepository views;

  public ListSavedViewService(ListPageRegistryRepository pages, ListSavedViewRepository views) {
    this.pages = pages;
    this.views = views;
  }

  @Transactional(readOnly = true)
  public List<ListSavedViewDef> list(String pageKey, TenantScope scope) {
    ListPageRegistryEntity page = requirePage(pageKey);
    String org = requireOrg(scope);
    String userId = requireUser(scope);
    List<ListSavedViewDef> out = new ArrayList<>();
    for (ListSavedViewEntity entity : views.findVisible(org, page.getPageKey(), userId)) {
      out.add(toDef(entity, userId));
    }
    return out;
  }

  @Transactional
  public ListSavedViewDef create(
      String pageKey, TenantScope scope, ListSavedViewSaveRequest body) {
    ListPageRegistryEntity page = requirePage(pageKey);
    String org = requireOrg(scope);
    String userId = requireUser(scope);
    ListSavedViewSaveRequest req = body == null ? new ListSavedViewSaveRequest() : body;
    String name = requireName(req.getName());
    views
        .findByOrganizationIdAndPageKeyAndOwnerUserIdAndNameIgnoreCase(
            org, page.getPageKey(), userId, name)
        .ifPresent(
            existing -> {
              throw new ResponseStatusException(
                  HttpStatus.CONFLICT, "A saved view named \"" + name + "\" already exists");
            });

    ListSavedViewEntity entity = new ListSavedViewEntity();
    entity.setOrganizationId(org);
    entity.setPageKey(page.getPageKey());
    entity.setOwnerUserId(userId);
    entity.setName(name);
    entity.setShared(Boolean.TRUE.equals(req.getShared()) && canShare(scope));
    entity.setPayload(sanitizePayload(req.getPayload()));
    entity.setUpdatedAt(Instant.now());
    return toDef(views.save(entity), userId);
  }

  @Transactional
  public ListSavedViewDef update(
      String pageKey, Long viewId, TenantScope scope, ListSavedViewSaveRequest body) {
    ListPageRegistryEntity page = requirePage(pageKey);
    String org = requireOrg(scope);
    String userId = requireUser(scope);
    ListSavedViewEntity entity = requireOwnedView(org, page.getPageKey(), viewId, userId);
    ListSavedViewSaveRequest req = body == null ? new ListSavedViewSaveRequest() : body;
    if (req.getName() != null && !req.getName().isBlank()) {
      String name = requireName(req.getName());
      views
          .findByOrganizationIdAndPageKeyAndOwnerUserIdAndNameIgnoreCase(
              org, page.getPageKey(), userId, name)
          .ifPresent(
              other -> {
                if (!other.getId().equals(entity.getId())) {
                  throw new ResponseStatusException(
                      HttpStatus.CONFLICT, "A saved view named \"" + name + "\" already exists");
                }
              });
      entity.setName(name);
    }
    if (req.getShared() != null) {
      entity.setShared(Boolean.TRUE.equals(req.getShared()) && canShare(scope));
    }
    if (req.getPayload() != null && !req.getPayload().isEmpty()) {
      entity.setPayload(sanitizePayload(req.getPayload()));
    }
    entity.setUpdatedAt(Instant.now());
    return toDef(views.save(entity), userId);
  }

  @Transactional
  public void delete(String pageKey, Long viewId, TenantScope scope) {
    ListPageRegistryEntity page = requirePage(pageKey);
    String org = requireOrg(scope);
    String userId = requireUser(scope);
    ListSavedViewEntity entity = requireOwnedView(org, page.getPageKey(), viewId, userId);
    views.delete(entity);
  }

  private ListSavedViewEntity requireOwnedView(
      String org, String pageKey, Long viewId, String userId) {
    if (viewId == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "view id required");
    }
    ListSavedViewEntity entity =
        views
            .findByIdAndOrganizationId(viewId, org)
            .orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Saved view not found"));
    if (!pageKey.equals(entity.getPageKey())) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Saved view not found");
    }
    if (!userId.equals(entity.getOwnerUserId())) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the view owner can change it");
    }
    return entity;
  }

  private static boolean canShare(TenantScope scope) {
    return SchoolPermissions.canManageInstitutionSettings(scope);
  }

  private static Map<String, Object> sanitizePayload(Map<String, Object> raw) {
    Map<String, Object> src = raw == null ? Map.of() : raw;
    Map<String, Object> out = new LinkedHashMap<>();
    Object columns = src.get("columns");
    if (columns instanceof List<?> list) {
      List<Map<String, Object>> cols = new ArrayList<>();
      int seq = 10;
      for (Object item : list) {
        if (!(item instanceof Map<?, ?> map)) {
          continue;
        }
        Object keyObj = map.get("key");
        if (keyObj == null) {
          continue;
        }
        String key = String.valueOf(keyObj).trim();
        if (key.isEmpty()) {
          continue;
        }
        Map<String, Object> col = new LinkedHashMap<>();
        col.put("key", key);
        if (map.get("visible") instanceof Boolean visible) {
          col.put("visible", visible);
        }
        Object sequence = map.get("sequence");
        if (sequence instanceof Number number) {
          col.put("sequence", number.intValue());
        } else {
          col.put("sequence", seq);
        }
        if (map.get("label") != null) {
          col.put("label", String.valueOf(map.get("label")).trim());
        }
        cols.add(col);
        seq += 10;
      }
      out.put("columns", cols);
    }
    Object filters = src.get("filters");
    if (filters instanceof Map<?, ?> filterMap) {
      Map<String, Object> copy = new LinkedHashMap<>();
      for (Map.Entry<?, ?> e : filterMap.entrySet()) {
        if (e.getKey() == null) {
          continue;
        }
        copy.put(String.valueOf(e.getKey()), e.getValue());
      }
      out.put("filters", copy);
    } else if (filters instanceof List<?> filterList) {
      out.put("filters", filterList);
    }
    if (src.get("sortBy") != null) {
      String sortBy = String.valueOf(src.get("sortBy")).trim();
      if (!sortBy.isEmpty()) {
        out.put("sortBy", sortBy);
      }
    }
    if (src.get("sortDir") != null) {
      String dir = String.valueOf(src.get("sortDir")).trim().toUpperCase(Locale.ROOT);
      if ("ASC".equals(dir) || "DESC".equals(dir)) {
        out.put("sortDir", dir);
      }
    }
    if (src.get("pageSize") instanceof Number number) {
      int size = number.intValue();
      if (PAGE_SIZES.contains(size)) {
        out.put("pageSize", size);
      }
    }
    return out;
  }

  private static ListSavedViewDef toDef(ListSavedViewEntity entity, String userId) {
    ListSavedViewDef def = new ListSavedViewDef();
    def.setId(entity.getId());
    def.setPageKey(entity.getPageKey());
    def.setName(entity.getName());
    def.setShared(entity.isShared());
    def.setOwnedByMe(userId != null && userId.equals(entity.getOwnerUserId()));
    def.setPayload(entity.getPayload() == null ? Map.of() : new LinkedHashMap<>(entity.getPayload()));
    def.setUpdatedAt(entity.getUpdatedAt());
    return def;
  }

  private ListPageRegistryEntity requirePage(String pageKey) {
    return pages
        .findByPageKey(pageKey)
        .orElseThrow(
            () ->
                new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "Unknown list page: " + pageKey));
  }

  private static String requireOrg(TenantScope scope) {
    if (scope == null || scope.organizationId() == null || scope.organizationId().isBlank()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Organization context required");
    }
    return scope.organizationId();
  }

  private static String requireUser(TenantScope scope) {
    if (scope == null || scope.userId() == null || scope.userId().isBlank()) {
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Signed-in user required");
    }
    return scope.userId();
  }

  private static String requireName(String name) {
    String trimmed = name == null ? "" : name.trim();
    if (trimmed.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "View name is required");
    }
    if (trimmed.length() > MAX_NAME) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "View name must be at most " + MAX_NAME + " characters");
    }
    return trimmed;
  }
}
