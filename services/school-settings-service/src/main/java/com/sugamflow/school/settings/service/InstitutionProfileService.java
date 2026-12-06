package com.sugamflow.school.settings.service;

import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.settings.persistence.entity.InstitutionProfileEntity;
import com.sugamflow.school.settings.persistence.repo.InstitutionProfileRepository;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class InstitutionProfileService {

  public static final String SCHOOL_K12 = "SCHOOL_K12";
  public static final String COLLEGE_HIGHER_ED = "COLLEGE_HIGHER_ED";
  public static final String COACHING = "COACHING";

  private final InstitutionProfileRepository repo;

  public InstitutionProfileService(InstitutionProfileRepository repo) {
    this.repo = repo;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> get() {
    TenantScope scope = TenantContext.require();
    InstitutionProfileEntity entity = resolve(scope);
    return toMap(entity);
  }

  @Transactional
  public Map<String, Object> save(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    SchoolPermissions.requireInstitutionSettingsWrite(scope);
    InstitutionProfileEntity entity = loadOrCreate(scope);
    if (body != null) {
      if (body.containsKey("institutionMode") || body.containsKey("preset")) {
        entity.setInstitutionMode(
            normalizeMode(firstNonBlank(body.get("institutionMode"), body.get("preset"))));
      }
      if (body.containsKey("gradingMode")) {
        entity.setGradingMode(strOr(body.get("gradingMode"), entity.getGradingMode()));
      }
      if (body.containsKey("termModel")) {
        entity.setTermModel(strOr(body.get("termModel"), entity.getTermModel()));
      }
      Map<String, String> preservedOverrides = TerminologyRegistry.readOverrides(entity.getPayload());
      Map<String, String> preservedPlurals =
          TerminologyRegistry.readPluralOverrides(entity.getPayload());
      if (body.get("payload") instanceof Map<?, ?> payload) {
        @SuppressWarnings("unchecked")
        Map<String, Object> cast = (Map<String, Object>) payload;
        Map<String, Object> next = new LinkedHashMap<>(cast);
        boolean resetTerminology = Boolean.TRUE.equals(asBoolean(body.get("resetTerminology")));
        // Preserve terminology unless the client explicitly replaces it via payload or top-level.
        if (!next.containsKey(TerminologyRegistry.PAYLOAD_KEY)
            && !body.containsKey("terminology")
            && !body.containsKey(TerminologyRegistry.PAYLOAD_KEY)
            && !resetTerminology) {
          TerminologyRegistry.writeOverrides(next, preservedOverrides);
        } else if (next.containsKey(TerminologyRegistry.PAYLOAD_KEY)) {
          Map<String, String> fromPayload =
              TerminologyRegistry.validateOverrides(next.get(TerminologyRegistry.PAYLOAD_KEY));
          TerminologyRegistry.writeOverrides(next, fromPayload);
        }
        if (!next.containsKey(TerminologyRegistry.PLURALS_PAYLOAD_KEY)
            && !body.containsKey("plurals")
            && !body.containsKey("terminologyPlurals")
            && !resetTerminology) {
          TerminologyRegistry.writePluralOverrides(next, preservedPlurals);
        } else if (next.containsKey(TerminologyRegistry.PLURALS_PAYLOAD_KEY)) {
          Map<String, String> fromPayload =
              TerminologyRegistry.validatePlurals(next.get(TerminologyRegistry.PLURALS_PAYLOAD_KEY));
          TerminologyRegistry.writePluralOverrides(next, fromPayload);
        }
        entity.setPayload(next);
      }
      applyTerminologyMutation(entity, body);
      // Keep preset alias in sync for existing InstitutionPresetService clients.
      Map<String, Object> payload =
          entity.getPayload() == null ? new LinkedHashMap<>() : new LinkedHashMap<>(entity.getPayload());
      payload.put("preset", presetAlias(entity.getInstitutionMode()));
      entity.setPayload(payload);
    }
    applyModeDefaults(entity);
    entity.setUpdatedAt(Instant.now());
    return toMap(repo.save(entity));
  }

  /**
   * Effective chrome labels for the current org/branch profile (mode defaults ⊕ tenant overrides).
   * Response shape stays a flat string map for existing callers.
   */
  @Transactional(readOnly = true)
  public Map<String, String> terminology() {
    InstitutionProfileEntity entity = resolve(TenantContext.require());
    return TerminologyRegistry.effective(
        entity.getInstitutionMode(), TerminologyRegistry.readOverrides(entity.getPayload()));
  }

  /** Defaults, overrides, and effective labels — for Settings editors (TERM-3). */
  @Transactional(readOnly = true)
  public Map<String, Object> terminologyDetail() {
    InstitutionProfileEntity entity = resolve(TenantContext.require());
    return TerminologyRegistry.detail(
        entity.getInstitutionMode(),
        TerminologyRegistry.readOverrides(entity.getPayload()),
        TerminologyRegistry.readPluralOverrides(entity.getPayload()));
  }

  /**
   * Replace terminology overrides (or reset to mode defaults). Requires config-admin /
   * {@code MANAGE_INSTITUTION_SETTINGS} (D13).
   */
  @Transactional
  public Map<String, Object> saveTerminology(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    SchoolPermissions.requireInstitutionSettingsWrite(scope);
    InstitutionProfileEntity entity = loadOrCreate(scope);
    applyTerminologyMutation(entity, body == null ? Map.of() : body);
    Map<String, Object> payload =
        entity.getPayload() == null ? new LinkedHashMap<>() : new LinkedHashMap<>(entity.getPayload());
    payload.put("preset", presetAlias(entity.getInstitutionMode()));
    entity.setPayload(payload);
    entity.setUpdatedAt(Instant.now());
    InstitutionProfileEntity saved = repo.save(entity);
    return TerminologyRegistry.detail(
        saved.getInstitutionMode(),
        TerminologyRegistry.readOverrides(saved.getPayload()),
        TerminologyRegistry.readPluralOverrides(saved.getPayload()));
  }

  public static String normalizeMode(Object raw) {
    if (raw == null) {
      return SCHOOL_K12;
    }
    String v = String.valueOf(raw).trim().toUpperCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
    if (v.equals("COLLEGE") || v.equals("HIGHER_ED") || v.equals("COLLEGE_HIGHER_ED")) {
      return COLLEGE_HIGHER_ED;
    }
    if (v.equals("COACHING")) {
      return COACHING;
    }
    if (v.equals("LARGE") || v.equals("SMALL") || v.equals("SCHOOL") || v.equals("SCHOOL_K12") || v.equals("K12")) {
      return SCHOOL_K12;
    }
    return SCHOOL_K12;
  }

  public static String presetAlias(String mode) {
    if (COLLEGE_HIGHER_ED.equals(mode)) {
      return "college";
    }
    if (COACHING.equals(mode)) {
      return "coaching";
    }
    return "small";
  }

  public static Map<String, String> labelsFor(Object modeRaw) {
    String mode = normalizeMode(modeRaw);
    Map<String, String> m = new LinkedHashMap<>();
    if (COLLEGE_HIGHER_ED.equals(mode)) {
      m.put("class", "Program");
      m.put("section", "Semester");
      m.put("subject", "Course");
      m.put("rollNo", "PRN");
      m.put("classTeacher", "Faculty Mentor");
      m.put("parent", "Guardian/Self");
      m.put("term", "Semester");
      m.put("reportCard", "Grade Sheet / Transcript");
      m.put("transferCertificate", "Migration Certificate");
      m.put("academicStructure", "Departments & Programs");
      m.put("staff", "Faculty");
      m.put("exams", "Results");
      m.put("student", "Student");
      m.put("admissionNo", "Admission No.");
    } else {
      m.put("class", "Class");
      m.put("section", "Section");
      m.put("subject", "Subject");
      m.put("rollNo", "Roll No.");
      m.put("classTeacher", "Class Teacher");
      m.put("parent", "Parent/Guardian");
      m.put("term", "Term");
      m.put("reportCard", "Report Card");
      m.put("transferCertificate", "Transfer Certificate");
      m.put("academicStructure", "Academic Structure");
      m.put("staff", "Staff");
      m.put("exams", COACHING.equals(mode) ? "Tests" : "Exams");
      m.put("student", "Student");
      m.put("admissionNo", "Admission No.");
    }
    return m;
  }

  private void applyTerminologyMutation(InstitutionProfileEntity entity, Map<String, Object> body) {
    Map<String, Object> payload =
        entity.getPayload() == null ? new LinkedHashMap<>() : new LinkedHashMap<>(entity.getPayload());
    boolean reset =
        Boolean.TRUE.equals(asBoolean(body.get("reset")))
            || Boolean.TRUE.equals(asBoolean(body.get("resetTerminology")));
    if (reset) {
      TerminologyRegistry.writeOverrides(payload, Map.of());
      TerminologyRegistry.writePluralOverrides(payload, Map.of());
      entity.setPayload(payload);
      return;
    }
    boolean touchedSingular =
        body.containsKey("terminology")
            || body.containsKey("overrides")
            || body.containsKey(TerminologyRegistry.PAYLOAD_KEY);
    boolean touchedPlurals =
        body.containsKey("plurals") || body.containsKey("terminologyPlurals");
    if (!touchedSingular && !touchedPlurals) {
      entity.setPayload(payload);
      return;
    }
    if (touchedSingular) {
      Object raw =
          body.containsKey("terminology")
              ? body.get("terminology")
              : body.containsKey("overrides")
                  ? body.get("overrides")
                  : body.get(TerminologyRegistry.PAYLOAD_KEY);
      TerminologyRegistry.writeOverrides(payload, TerminologyRegistry.validateOverrides(raw));
    }
    if (touchedPlurals) {
      Object raw =
          body.containsKey("plurals")
              ? body.get("plurals")
              : body.get("terminologyPlurals");
      TerminologyRegistry.writePluralOverrides(payload, TerminologyRegistry.validatePlurals(raw));
    }
    entity.setPayload(payload);
  }

  private InstitutionProfileEntity loadOrCreate(TenantScope scope) {
    return repo.findByOrganizationIdAndBranchId(scope.organizationId(), scope.branchId())
        .orElseGet(
            () -> {
              InstitutionProfileEntity created = new InstitutionProfileEntity();
              created.setOrganizationId(scope.organizationId());
              created.setBranchId(scope.branchId());
              created.setInstitutionMode(SCHOOL_K12);
              created.setGradingMode("PERCENTAGE_BANDS");
              created.setTermModel("TWO_TERM");
              created.setPayload(new LinkedHashMap<>(Map.of("preset", "small")));
              return created;
            });
  }

  private InstitutionProfileEntity resolve(TenantScope scope) {
    return repo.findByOrganizationIdAndBranchId(scope.organizationId(), scope.branchId())
        .or(() -> repo.findFirstByOrganizationIdAndBranchIdIsNull(scope.organizationId()))
        .orElseGet(
            () -> {
              InstitutionProfileEntity defaults = new InstitutionProfileEntity();
              defaults.setOrganizationId(scope.organizationId());
              defaults.setBranchId(scope.branchId());
              defaults.setInstitutionMode(SCHOOL_K12);
              defaults.setGradingMode("PERCENTAGE_BANDS");
              defaults.setTermModel("TWO_TERM");
              defaults.setPayload(Map.of("preset", "small"));
              return defaults;
            });
  }

  private void applyModeDefaults(InstitutionProfileEntity entity) {
    if (COLLEGE_HIGHER_ED.equals(entity.getInstitutionMode())) {
      if (entity.getGradingMode() == null
          || "PERCENTAGE_BANDS".equals(entity.getGradingMode())) {
        entity.setGradingMode("GRADE_POINTS_10");
      }
      if (entity.getTermModel() == null || "TWO_TERM".equals(entity.getTermModel())) {
        entity.setTermModel("SEMESTER");
      }
    }
  }

  private Map<String, Object> toMap(InstitutionProfileEntity entity) {
    Map<String, String> overrides = TerminologyRegistry.readOverrides(entity.getPayload());
    Map<String, String> pluralOverrides =
        TerminologyRegistry.readPluralOverrides(entity.getPayload());
    Map<String, String> labels =
        TerminologyRegistry.effective(entity.getInstitutionMode(), overrides);
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("organizationId", entity.getOrganizationId());
    m.put("branchId", entity.getBranchId());
    m.put("institutionMode", normalizeMode(entity.getInstitutionMode()));
    m.put("gradingMode", entity.getGradingMode());
    m.put("termModel", entity.getTermModel());
    m.put("preset", presetAlias(normalizeMode(entity.getInstitutionMode())));
    m.put("labels", labels);
    m.put("plurals", TerminologyRegistry.effectivePlurals(labels, pluralOverrides));
    m.put("terminologyOverrides", overrides);
    m.put("terminologyPluralOverrides", pluralOverrides);
    m.put("payload", entity.getPayload() == null ? Map.of() : entity.getPayload());
    m.put("updatedAt", entity.getUpdatedAt() == null ? null : entity.getUpdatedAt().toString());
    return m;
  }

  private static Boolean asBoolean(Object raw) {
    if (raw instanceof Boolean b) {
      return b;
    }
    if (raw == null) {
      return null;
    }
    String s = String.valueOf(raw).trim();
    if (s.equalsIgnoreCase("true")) {
      return true;
    }
    if (s.equalsIgnoreCase("false")) {
      return false;
    }
    return null;
  }

  private static Object firstNonBlank(Object a, Object b) {
    String sa = str(a);
    if (sa != null) {
      return sa;
    }
    return b;
  }

  private static String str(Object raw) {
    if (raw == null) {
      return null;
    }
    String s = String.valueOf(raw).trim();
    return s.isEmpty() ? null : s;
  }

  private static String strOr(Object raw, String fallback) {
    String s = str(raw);
    return s == null ? fallback : s;
  }
}
