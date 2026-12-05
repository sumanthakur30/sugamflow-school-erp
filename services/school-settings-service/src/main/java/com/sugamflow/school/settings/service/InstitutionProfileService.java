package com.sugamflow.school.settings.service;

import com.sugamflow.school.common.security.PersonaRoles;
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
    PersonaRoles.requireStaffWrite(scope);
    InstitutionProfileEntity entity =
        repo.findByOrganizationIdAndBranchId(scope.organizationId(), scope.branchId())
            .orElseGet(
                () -> {
                  InstitutionProfileEntity created = new InstitutionProfileEntity();
                  created.setOrganizationId(scope.organizationId());
                  created.setBranchId(scope.branchId());
                  return created;
                });
    if (body != null) {
      if (body.containsKey("institutionMode") || body.containsKey("preset")) {
        entity.setInstitutionMode(
            normalizeMode(
                firstNonBlank(body.get("institutionMode"), body.get("preset"))));
      }
      if (body.containsKey("gradingMode")) {
        entity.setGradingMode(strOr(body.get("gradingMode"), entity.getGradingMode()));
      }
      if (body.containsKey("termModel")) {
        entity.setTermModel(strOr(body.get("termModel"), entity.getTermModel()));
      }
      if (body.get("payload") instanceof Map<?, ?> payload) {
        @SuppressWarnings("unchecked")
        Map<String, Object> cast = (Map<String, Object>) payload;
        entity.setPayload(new LinkedHashMap<>(cast));
      }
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

  @Transactional(readOnly = true)
  public Map<String, String> terminology() {
    return labelsFor(normalizeMode(get().get("institutionMode")));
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
    }
    return m;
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
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("organizationId", entity.getOrganizationId());
    m.put("branchId", entity.getBranchId());
    m.put("institutionMode", normalizeMode(entity.getInstitutionMode()));
    m.put("gradingMode", entity.getGradingMode());
    m.put("termModel", entity.getTermModel());
    m.put("preset", presetAlias(normalizeMode(entity.getInstitutionMode())));
    m.put("labels", labelsFor(entity.getInstitutionMode()));
    m.put("payload", entity.getPayload() == null ? Map.of() : entity.getPayload());
    m.put("updatedAt", entity.getUpdatedAt() == null ? null : entity.getUpdatedAt().toString());
    return m;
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
