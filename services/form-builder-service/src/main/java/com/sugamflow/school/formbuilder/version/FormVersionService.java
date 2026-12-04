package com.sugamflow.school.formbuilder.version;

import com.sugamflow.school.formbuilder.service.FormDefinitionService;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Versioned drafts over the existing live form. {@code form_definition} stays what every other
 * service reads; only publishing an unscoped version writes into it. Scoped (branch/session)
 * versions are served through {@link #resolve}.
 */
@Service
public class FormVersionService {

  private final FormVersionRepository repo;
  private final FormDefinitionService forms;

  public FormVersionService(FormVersionRepository repo, FormDefinitionService forms) {
    this.repo = repo;
    this.forms = forms;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> list(String org, String formKey) {
    return repo.findByOrganizationIdAndFormKeyOrderByVersionDesc(org, formKey).stream()
        .map(row -> toView(row, false))
        .toList();
  }

  @Transactional(readOnly = true)
  public Map<String, Object> get(String org, String formKey, int version) {
    return toView(load(org, formKey, version), true);
  }

  @Transactional
  public Map<String, Object> createDraft(
      String org, String formKey, Map<String, Object> body, String userId) {
    Map<String, Object> source = payloadOf(body);
    if (source == null) {
      source = forms.get(org, formKey);
    }
    if (source == null) {
      throw new FormVersionException(HttpStatus.NOT_FOUND, "FORM_NOT_FOUND", "No form " + formKey + " to copy");
    }
    String layout = FormVersionRules.normalizeLayout(firstNonNull(body.get("layoutMode"), source.get("layoutMode")));
    Map<String, Object> payload = deepCopy(source);
    FormVersionRules.validatePayload(payload, layout);

    List<FormVersionEntity> existing = repo.findByOrganizationIdAndFormKeyOrderByVersionDesc(org, formKey);
    FormVersionEntity row = new FormVersionEntity();
    row.setOrganizationId(org);
    row.setFormKey(formKey);
    row.setVersion(FormVersionRules.nextVersion(existing.stream().map(FormVersionEntity::getVersion).toList()));
    row.setStatus(FormVersionRules.DRAFT);
    row.setLayoutMode(layout);
    row.setBranchId(FormVersionRules.scope(body.get("branchId")));
    row.setAcademicSessionId(FormVersionRules.scope(body.get("academicSessionId")));
    row.setPayload(payload);
    row.setChangeNote(note(body.get("changeNote")));
    row.setCreatedBy(userId);
    return toView(repo.save(row), true);
  }

  @Transactional
  public Map<String, Object> updateDraft(
      String org, String formKey, int version, Map<String, Object> body) {
    FormVersionEntity row = load(org, formKey, version);
    FormVersionRules.requireEditable(row.getStatus());
    Map<String, Object> incoming = payloadOf(body);
    String layout =
        body.containsKey("layoutMode")
            ? FormVersionRules.normalizeLayout(body.get("layoutMode"))
            : row.getLayoutMode();
    Map<String, Object> payload = incoming != null ? deepCopy(incoming) : row.getPayload();
    FormVersionRules.validatePayload(payload, layout);
    row.setPayload(payload);
    row.setLayoutMode(layout);
    if (body.containsKey("branchId")) {
      row.setBranchId(FormVersionRules.scope(body.get("branchId")));
    }
    if (body.containsKey("academicSessionId")) {
      row.setAcademicSessionId(FormVersionRules.scope(body.get("academicSessionId")));
    }
    if (body.containsKey("changeNote")) {
      row.setChangeNote(note(body.get("changeNote")));
    }
    row.setUpdatedAt(Instant.now());
    return toView(repo.save(row), true);
  }

  @Transactional
  public Map<String, Object> publish(String org, String formKey, int version, String userId) {
    FormVersionEntity row = load(org, formKey, version);
    FormVersionRules.requirePublishable(row.getStatus());
    FormVersionRules.validatePayload(row.getPayload(), row.getLayoutMode());

    for (FormVersionEntity other : repo.findByOrganizationIdAndFormKeyOrderByVersionDesc(org, formKey)) {
      if (other.getVersion() != row.getVersion()
          && FormVersionRules.PUBLISHED.equals(other.getStatus())
          && FormVersionRules.sameScope(
              other.getBranchId(), other.getAcademicSessionId(), row.getBranchId(), row.getAcademicSessionId())) {
        other.setStatus(FormVersionRules.ARCHIVED);
        other.setUpdatedAt(Instant.now());
        repo.save(other);
      }
    }

    Map<String, Object> stamped = deepCopy(row.getPayload());
    stamped.put("version", row.getVersion());
    stamped.put("layoutMode", row.getLayoutMode());
    row.setPayload(stamped);
    row.setStatus(FormVersionRules.PUBLISHED);
    row.setPublishedBy(userId);
    row.setPublishedAt(Instant.now());
    row.setUpdatedAt(Instant.now());
    FormVersionEntity saved = repo.save(row);

    if (isUnscoped(saved)) {
      forms.save(org, formKey, deepCopy(stamped));
    }
    return toView(saved, true);
  }

  @Transactional
  public Map<String, Object> archive(String org, String formKey, int version) {
    FormVersionEntity row = load(org, formKey, version);
    if (FormVersionRules.ARCHIVED.equals(row.getStatus())) {
      return toView(row, false);
    }
    if (FormVersionRules.PUBLISHED.equals(row.getStatus()) && isUnscoped(row)) {
      throw new FormVersionException(
          HttpStatus.CONFLICT,
          "LIVE_VERSION",
          "This version is the live form; publish another version instead of archiving it");
    }
    row.setStatus(FormVersionRules.ARCHIVED);
    row.setUpdatedAt(Instant.now());
    return toView(repo.save(row), false);
  }

  /** Most specific published version for the caller scope, else the live form. */
  @Transactional
  public Map<String, Object> resolve(String org, String formKey, String branchId, String sessionId) {
    String branch = FormVersionRules.scope(branchId);
    String session = FormVersionRules.scope(sessionId);
    List<FormVersionEntity> published =
        repo.findByOrganizationIdAndFormKeyOrderByVersionDesc(org, formKey).stream()
            .filter(r -> FormVersionRules.PUBLISHED.equals(r.getStatus()))
            .toList();
    Optional<FormVersionEntity> match =
        pick(published, branch, session)
            .or(() -> pick(published, branch, null))
            .or(() -> pick(published, null, session))
            .or(() -> pick(published, null, null));
    Map<String, Object> out = new LinkedHashMap<>();
    if (match.isPresent()) {
      FormVersionEntity row = match.get();
      out.put("source", "VERSION");
      out.put("version", row.getVersion());
      out.put("layoutMode", row.getLayoutMode());
      out.put("form", row.getPayload());
      return out;
    }
    Map<String, Object> live = forms.get(org, formKey);
    if (live == null) {
      throw new FormVersionException(HttpStatus.NOT_FOUND, "FORM_NOT_FOUND", "No form " + formKey);
    }
    out.put("source", "LIVE");
    out.put("version", live.get("version"));
    out.put("layoutMode", FormVersionRules.normalizeLayout(live.get("layoutMode")));
    out.put("form", live);
    return out;
  }

  @Transactional
  public byte[] importTemplate(String org, String formKey, Integer version) {
    Map<String, Object> payload =
        version != null ? load(org, formKey, version).getPayload() : liveForm(org, formKey);
    return FormImportTemplateBuilder.build(payload);
  }

  private Map<String, Object> liveForm(String org, String formKey) {
    Map<String, Object> live = forms.get(org, formKey);
    if (live == null) {
      throw new FormVersionException(HttpStatus.NOT_FOUND, "FORM_NOT_FOUND", "No form " + formKey);
    }
    return live;
  }

  private static Optional<FormVersionEntity> pick(
      List<FormVersionEntity> published, String branch, String session) {
    return published.stream()
        .filter(r -> FormVersionRules.sameScope(r.getBranchId(), r.getAcademicSessionId(), branch, session))
        .findFirst();
  }

  private FormVersionEntity load(String org, String formKey, int version) {
    return repo.findByOrganizationIdAndFormKeyAndVersion(org, formKey, version)
        .orElseThrow(
            () ->
                new FormVersionException(
                    HttpStatus.NOT_FOUND, "VERSION_NOT_FOUND", "No version " + version + " of " + formKey));
  }

  private static boolean isUnscoped(FormVersionEntity row) {
    return row.getBranchId() == null && row.getAcademicSessionId() == null;
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> payloadOf(Map<String, Object> body) {
    Object raw = body == null ? null : body.get("payload");
    return raw instanceof Map<?, ?> map ? (Map<String, Object>) map : null;
  }

  private static Object firstNonNull(Object a, Object b) {
    return a != null ? a : b;
  }

  private static String note(Object raw) {
    String text = FormVersionRules.scope(raw);
    return text == null ? null : text.length() > 500 ? text.substring(0, 500) : text;
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> deepCopy(Map<String, Object> source) {
    return (Map<String, Object>) copy(source);
  }

  private static Object copy(Object value) {
    if (value instanceof Map<?, ?> map) {
      Map<String, Object> out = new LinkedHashMap<>();
      map.forEach((k, v) -> out.put(String.valueOf(k), copy(v)));
      return out;
    }
    if (value instanceof List<?> list) {
      return list.stream().map(FormVersionService::copy).collect(java.util.stream.Collectors.toCollection(java.util.ArrayList::new));
    }
    return value;
  }

  private static Map<String, Object> toView(FormVersionEntity row, boolean includePayload) {
    Map<String, Object> view = new LinkedHashMap<>();
    view.put("formKey", row.getFormKey());
    view.put("version", row.getVersion());
    view.put("status", row.getStatus());
    view.put("layoutMode", row.getLayoutMode());
    view.put("branchId", row.getBranchId());
    view.put("academicSessionId", row.getAcademicSessionId());
    view.put("live", FormVersionRules.PUBLISHED.equals(row.getStatus()) && isUnscoped(row));
    view.put("changeNote", row.getChangeNote());
    view.put("createdBy", row.getCreatedBy());
    view.put("createdAt", row.getCreatedAt());
    view.put("publishedBy", row.getPublishedBy());
    view.put("publishedAt", row.getPublishedAt());
    if (includePayload) {
      view.put("payload", row.getPayload());
    }
    return view;
  }
}
