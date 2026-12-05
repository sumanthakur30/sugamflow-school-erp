package com.sugamflow.school.exam.service;

import com.sugamflow.school.common.security.PersonaRoles;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.exam.persistence.entity.GradingSchemeEntity;
import com.sugamflow.school.exam.persistence.repo.GradingSchemeRepository;
import com.sugamflow.school.exam.web.ExamException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class GradingSchemeService {

  private final GradingSchemeRepository schemes;
  private final GradingSupport grading;

  public GradingSchemeService(GradingSchemeRepository schemes, GradingSupport grading) {
    this.schemes = schemes;
    this.grading = grading;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> list(String academicSessionId) {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaff(scope);
    List<GradingSchemeEntity> rows =
        schemes.findByOrganizationIdAndActiveTrueOrderByUpdatedAtDesc(scope.organizationId());
    String sessionFilter = trim(academicSessionId);
    List<Map<String, Object>> out = new ArrayList<>();
    for (GradingSchemeEntity row : rows) {
      if (sessionFilter != null && !sessionFilter.equals(row.getAcademicSessionId())) {
        continue;
      }
      out.add(toMap(row));
    }
    return out;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> activeBands() {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaff(scope);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("academicSessionId", scope.academicSessionId());
    out.put("bands", grading.bandsFor(scope));
    return out;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> defaults() {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaff(scope);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("maxMarks", 100);
    out.put("passingMarks", 33);
    out.put("bands", GradingSupport.defaultBands());
    return out;
  }

  @Transactional
  public Map<String, Object> createOrUpdate(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaffWrite(scope);
    UUID existingId = parseUuid(body.get("id"));
    if (existingId != null) {
      return update(existingId, body);
    }
    return create(scope, body);
  }

  @Transactional
  public Map<String, Object> update(UUID id, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaffWrite(scope);
    GradingSchemeEntity row = requireScheme(scope, id);
    applyFields(row, body);
    row.setUpdatedAt(Instant.now());
    return toMap(schemes.save(row));
  }

  @Transactional
  public Map<String, Object> copyToSession(UUID id, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    PersonaRoles.requireStaffWrite(scope);
    GradingSchemeEntity source = requireScheme(scope, id);
    String targetSession = trim(asString(body.get("academicSessionId")));
    if (targetSession == null) {
      throw new ExamException("VALIDATION", "academicSessionId is required");
    }
    GradingSchemeEntity copy = new GradingSchemeEntity();
    copy.setId(UUID.randomUUID());
    copy.setOrganizationId(scope.organizationId());
    copy.setAcademicSessionId(targetSession);
    copy.setClassId(source.getClassId());
    copy.setName(source.getName());
    copy.setScaleType(source.getScaleType() == null ? "PERCENTAGE_BANDS" : source.getScaleType());
    copy.setBands(copyBands(source.getBands()));
    Object active = body.get("active");
    copy.setActive(active == null || Boolean.TRUE.equals(active) || "true".equalsIgnoreCase(String.valueOf(active)));
    Instant now = Instant.now();
    copy.setCreatedAt(now);
    copy.setUpdatedAt(now);
    return toMap(schemes.save(copy));
  }

  private Map<String, Object> create(TenantScope scope, Map<String, Object> body) {
    String name = trim(asString(body.get("name")));
    if (name == null) {
      throw new ExamException("VALIDATION", "name is required");
    }
    List<Map<String, Object>> bands = readBands(body.get("bands"));
    if (bands.isEmpty()) {
      throw new ExamException("VALIDATION", "bands are required");
    }
    GradingSchemeEntity row = new GradingSchemeEntity();
    row.setId(UUID.randomUUID());
    row.setOrganizationId(scope.organizationId());
    row.setAcademicSessionId(trim(asString(body.get("academicSessionId"))));
    row.setClassId(parseUuid(body.get("classId")));
    row.setName(name);
    row.setScaleType(trim(asString(body.get("scaleType"))) == null ? "PERCENTAGE_BANDS" : trim(asString(body.get("scaleType"))));
    row.setBands(bands);
    Object active = body.get("active");
    row.setActive(active == null ? true : Boolean.TRUE.equals(active) || "true".equalsIgnoreCase(String.valueOf(active)));
    Instant now = Instant.now();
    row.setCreatedAt(now);
    row.setUpdatedAt(now);
    return toMap(schemes.save(row));
  }

  private void applyFields(GradingSchemeEntity row, Map<String, Object> body) {
    String name = trim(asString(body.get("name")));
    if (name != null) {
      row.setName(name);
    }
    if (body.containsKey("academicSessionId")) {
      row.setAcademicSessionId(trim(asString(body.get("academicSessionId"))));
    }
    if (body.containsKey("classId")) {
      row.setClassId(parseUuid(body.get("classId")));
    }
    if (body.containsKey("scaleType")) {
      String scale = trim(asString(body.get("scaleType")));
      row.setScaleType(scale == null ? "PERCENTAGE_BANDS" : scale);
    }
    if (body.containsKey("bands")) {
      List<Map<String, Object>> bands = readBands(body.get("bands"));
      if (bands.isEmpty()) {
        throw new ExamException("VALIDATION", "bands cannot be empty");
      }
      row.setBands(bands);
    }
    if (body.containsKey("active")) {
      Object active = body.get("active");
      row.setActive(Boolean.TRUE.equals(active) || "true".equalsIgnoreCase(String.valueOf(active)));
    }
  }

  private GradingSchemeEntity requireScheme(TenantScope scope, UUID id) {
    return schemes
        .findByIdAndOrganizationId(id, scope.organizationId())
        .orElseThrow(() -> new ExamException("NOT_FOUND", "Grading scheme not found"));
  }

  private static Map<String, Object> toMap(GradingSchemeEntity e) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", e.getId().toString());
    m.put("name", e.getName());
    m.put("scaleType", e.getScaleType() == null ? "PERCENTAGE_BANDS" : e.getScaleType());
    m.put("academicSessionId", e.getAcademicSessionId());
    m.put("classId", e.getClassId() == null ? null : e.getClassId().toString());
    m.put("bands", e.getBands() == null ? List.of() : e.getBands());
    m.put("active", e.isActive());
    m.put("createdAt", e.getCreatedAt() == null ? null : e.getCreatedAt().toString());
    m.put("updatedAt", e.getUpdatedAt() == null ? null : e.getUpdatedAt().toString());
    return m;
  }

  @SuppressWarnings("unchecked")
  private static List<Map<String, Object>> readBands(Object raw) {
    if (!(raw instanceof List<?> list)) {
      return List.of();
    }
    List<Map<String, Object>> out = new ArrayList<>();
    for (Object item : list) {
      if (item instanceof Map<?, ?> map) {
        out.add(new LinkedHashMap<>((Map<String, Object>) map));
      }
    }
    return out;
  }

  private static List<Map<String, Object>> copyBands(List<Map<String, Object>> source) {
    if (source == null || source.isEmpty()) {
      return new ArrayList<>(GradingSupport.defaultBands());
    }
    List<Map<String, Object>> out = new ArrayList<>();
    for (Map<String, Object> band : source) {
      out.add(new LinkedHashMap<>(band));
    }
    return out;
  }

  private static UUID parseUuid(Object raw) {
    String s = trim(asString(raw));
    if (s == null) {
      return null;
    }
    try {
      return UUID.fromString(s);
    } catch (IllegalArgumentException ex) {
      throw new ExamException("VALIDATION", "Invalid id");
    }
  }

  private static String asString(Object raw) {
    if (raw == null) {
      return null;
    }
    String s = String.valueOf(raw).trim();
    return s.isEmpty() ? null : s;
  }

  private static String trim(String s) {
    if (s == null || s.isBlank()) {
      return null;
    }
    return s.trim();
  }
}