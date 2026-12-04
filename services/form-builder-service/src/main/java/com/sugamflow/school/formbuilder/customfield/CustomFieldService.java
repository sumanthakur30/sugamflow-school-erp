package com.sugamflow.school.formbuilder.customfield;

import com.sugamflow.school.common.customfield.CustomFieldSpec;
import com.sugamflow.school.common.customfield.CustomFieldType;
import com.sugamflow.school.common.customfield.CustomFieldValidator;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Custom field definitions per tenant. Values are never stored here: they live in the owning
 * entity's {@code answers} JSON under {@code cf_<key>}. Fields are archived, not deleted, so
 * stored values keep their meaning.
 */
@Service
public class CustomFieldService {

  public static final Set<String> ENTITIES = Set.of("STUDENT");

  private final CustomFieldRepository repository;
  private final int maxPerEntity;

  public CustomFieldService(
      CustomFieldRepository repository,
      @Value("${forms.custom-fields.max-per-entity:40}") int maxPerEntity) {
    this.repository = repository;
    this.maxPerEntity = maxPerEntity;
  }

  public static String normalizeEntity(String entity) {
    String e = entity == null || entity.isBlank() ? "STUDENT" : entity.trim().toUpperCase(Locale.ROOT);
    if (!ENTITIES.contains(e)) {
      throw new CustomFieldException(
          HttpStatus.BAD_REQUEST, "UNKNOWN_ENTITY", "Custom fields are not available for " + e);
    }
    return e;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> list(String org, String entity, boolean includeArchived) {
    String e = normalizeEntity(entity);
    List<CustomFieldEntity> rows =
        includeArchived
            ? repository.findByOrganizationIdAndEntityTypeOrderBySortOrderAscFieldKeyAsc(org, e)
            : repository.findByOrganizationIdAndEntityTypeAndStatusOrderBySortOrderAscFieldKeyAsc(
                org, e, CustomFieldEntity.ACTIVE);
    return rows.stream().map(CustomFieldService::toView).toList();
  }

  @Transactional(readOnly = true)
  public Map<String, Object> quota(String org, String entity) {
    String e = normalizeEntity(entity);
    long used = repository.countByOrganizationIdAndEntityTypeAndStatus(org, e, CustomFieldEntity.ACTIVE);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("entity", e);
    out.put("used", used);
    out.put("max", maxPerEntity);
    out.put("remaining", Math.max(0, maxPerEntity - used));
    return out;
  }

  @Transactional
  public Map<String, Object> create(
      String org, String entity, String userId, Map<String, Object> body) {
    String e = normalizeEntity(entity);
    CustomFieldSpec spec = CustomFieldSpec.fromMap(body);
    if (repository.findByOrganizationIdAndEntityTypeAndFieldKey(org, e, spec.key()).isPresent()) {
      throw new CustomFieldException(
          HttpStatus.CONFLICT, "DUPLICATE_KEY", "A custom field with key '" + spec.key() + "' already exists");
    }
    long used = repository.countByOrganizationIdAndEntityTypeAndStatus(org, e, CustomFieldEntity.ACTIVE);
    if (used >= maxPerEntity) {
      throw new CustomFieldException(
          HttpStatus.CONFLICT,
          "QUOTA_EXCEEDED",
          "Custom field limit reached (" + maxPerEntity + "). Archive a field or upgrade the plan.");
    }
    checkDefinition(spec, activeKeys(org, e));
    CustomFieldEntity row = new CustomFieldEntity();
    row.setOrganizationId(org);
    row.setEntityType(e);
    row.setFieldKey(spec.key());
    apply(row, spec, userId);
    row.setCreatedBy(userId);
    return toView(repository.save(row));
  }

  @Transactional
  public Map<String, Object> update(
      String org, String entity, String userId, String key, Map<String, Object> body) {
    String e = normalizeEntity(entity);
    CustomFieldEntity row = find(org, e, key);
    Map<String, Object> merged = new LinkedHashMap<>(body);
    merged.put("key", row.getFieldKey());
    CustomFieldSpec spec = CustomFieldSpec.fromMap(merged);
    if (!spec.type().name().equals(row.getFieldType())) {
      throw new CustomFieldException(
          HttpStatus.CONFLICT,
          "TYPE_LOCKED",
          "The type of an existing field cannot change. Archive it and add a new field.");
    }
    Set<String> keys = activeKeys(org, e);
    keys.remove(spec.key());
    checkDefinition(spec, keys);
    apply(row, spec, userId);
    return toView(repository.save(row));
  }

  @Transactional
  public Map<String, Object> archive(String org, String entity, String userId, String key) {
    CustomFieldEntity row = find(org, normalizeEntity(entity), key);
    row.setStatus(CustomFieldEntity.ARCHIVED);
    row.setUpdatedBy(userId);
    row.setUpdatedAt(Instant.now());
    return toView(repository.save(row));
  }

  @Transactional
  public Map<String, Object> restore(String org, String entity, String userId, String key) {
    String e = normalizeEntity(entity);
    CustomFieldEntity row = find(org, e, key);
    if (CustomFieldEntity.ARCHIVED.equals(row.getStatus())
        && repository.countByOrganizationIdAndEntityTypeAndStatus(org, e, CustomFieldEntity.ACTIVE)
            >= maxPerEntity) {
      throw new CustomFieldException(
          HttpStatus.CONFLICT, "QUOTA_EXCEEDED", "Custom field limit reached (" + maxPerEntity + ").");
    }
    row.setStatus(CustomFieldEntity.ACTIVE);
    row.setUpdatedBy(userId);
    row.setUpdatedAt(Instant.now());
    return toView(repository.save(row));
  }

  public static List<Map<String, Object>> typeCatalog() {
    return java.util.Arrays.stream(CustomFieldType.values())
        .map(
            t -> {
              Map<String, Object> m = new LinkedHashMap<>();
              m.put("type", t.name());
              m.put("governmentId", t.isGovernmentId());
              m.put("hasOptions", t.hasOptions());
              return m;
            })
        .toList();
  }

  private CustomFieldEntity find(String org, String entity, String key) {
    return repository
        .findByOrganizationIdAndEntityTypeAndFieldKey(org, entity, key)
        .orElseThrow(
            () ->
                new CustomFieldException(
                    HttpStatus.NOT_FOUND, "NOT_FOUND", "Custom field '" + key + "' was not found"));
  }

  private Set<String> activeKeys(String org, String entity) {
    Set<String> keys = new LinkedHashSet<>();
    repository
        .findByOrganizationIdAndEntityTypeAndStatusOrderBySortOrderAscFieldKeyAsc(
            org, entity, CustomFieldEntity.ACTIVE)
        .forEach(r -> keys.add(r.getFieldKey()));
    return keys;
  }

  private static void checkDefinition(CustomFieldSpec spec, Set<String> otherKeys) {
    List<String> problems = CustomFieldValidator.validateDefinition(spec, otherKeys);
    if (!problems.isEmpty()) {
      Map<String, String> details = new LinkedHashMap<>();
      details.put("definition", String.join("; ", problems));
      throw new CustomFieldException(
          HttpStatus.BAD_REQUEST, "INVALID_DEFINITION", String.join("; ", problems), details);
    }
  }

  private static void apply(CustomFieldEntity row, CustomFieldSpec spec, String userId) {
    row.setFieldType(spec.type().name());
    row.setDefinition(spec.toMap());
    row.setSortOrder(spec.sortOrder());
    row.setUpdatedBy(userId);
    row.setUpdatedAt(Instant.now());
  }

  static Map<String, Object> toView(CustomFieldEntity row) {
    Map<String, Object> view = new LinkedHashMap<>(row.getDefinition());
    view.put("key", row.getFieldKey());
    view.put("type", row.getFieldType());
    view.put("entity", row.getEntityType());
    view.put("status", row.getStatus());
    view.put("sortOrder", row.getSortOrder());
    view.put("updatedAt", row.getUpdatedAt() == null ? null : row.getUpdatedAt().toString());
    return view;
  }
}
