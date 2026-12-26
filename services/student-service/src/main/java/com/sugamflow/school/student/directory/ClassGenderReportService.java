package com.sugamflow.school.student.directory;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.web.StudentException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Class-wise boys and girls counts from student records. Each student id is counted once. Campus and
 * session come from the request scope unless the caller passes the same filters the directory uses.
 */
@Service
public class ClassGenderReportService {

  public static final String TEMPLATE_KEY = "class_gender_count";

  private final StudentRecordRepository repository;
  private final ConfigEngineClient engines;
  private final SensitiveExportAuditService exportAudit;

  public ClassGenderReportService(
      StudentRecordRepository repository,
      ConfigEngineClient engines,
      SensitiveExportAuditService exportAudit) {
    this.repository = repository;
    this.engines = engines;
    this.exportAudit = exportAudit;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> report(Map<String, String> params) {
    TenantScope scope = TenantContext.require();
    requireFeature(scope);
    ReportQuery query = ReportQuery.from(params, scope);
    List<Object[]> raw =
        repository.countGenderByClassLabel(
            scope.organizationId(),
            query.branch(),
            query.branchBlank(),
            query.session(),
            query.sessionBlank(),
            query.status(),
            query.statusBlank());

    Map<String, MutableRow> byClass = new LinkedHashMap<>();
    Map<String, MutableRow> classChoices = new LinkedHashMap<>();
    for (Object[] row : raw) {
      String label = row[0] == null ? "" : String.valueOf(row[0]).trim();
      String gender = row[1] == null ? "" : String.valueOf(row[1]);
      long count = row[2] instanceof Number n ? n.longValue() : 0L;
      String className = className(label);
      classChoices.computeIfAbsent(className, MutableRow::new);
      if (!query.classBlank() && !matchesClass(className, label, query.className())) {
        continue;
      }
      MutableRow bucket = byClass.computeIfAbsent(className, MutableRow::new);
      bucket.add(gender, count);
    }

    List<Map<String, Object>> rows = new ArrayList<>();
    long total = 0;
    long boys = 0;
    long girls = 0;
    long unspecified = 0;
    List<MutableRow> ordered = orderRows(byClass);
    for (MutableRow bucket : ordered) {
      rows.add(bucket.freeze());
      total += bucket.total;
      boys += bucket.boys;
      girls += bucket.girls;
      unspecified += bucket.unspecified;
    }

    Map<String, Object> totals = new LinkedHashMap<>();
    totals.put("className", "Total");
    totals.put("total", total);
    totals.put("boys", boys);
    totals.put("girls", girls);
    totals.put("unspecified", unspecified);

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("rows", rows);
    out.put("totals", totals);
    out.put(
        "classes",
        orderRows(classChoices).stream().map(row -> row.className).toList());
    out.put(
        "filters",
        Map.of(
            "branchId", query.branch(),
            "academicSessionId", query.session(),
            "status", query.statusBlank() ? "" : query.status(),
            "className", query.classBlank() ? "" : query.className()));
    out.put(
        "scope",
        Map.of(
            "organizationId", scope.organizationId(),
            "branchId", scope.branchId() == null ? "" : scope.branchId(),
            "academicSessionId",
                scope.academicSessionId() == null ? "" : scope.academicSessionId()));
    return out;
  }

  @Transactional(readOnly = true)
  public byte[] exportCsv(Map<String, String> params) {
    Map<String, Object> report = report(params);
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> rows = (List<Map<String, Object>>) report.get("rows");
    @SuppressWarnings("unchecked")
    Map<String, Object> totals = (Map<String, Object>) report.get("totals");
    StringBuilder csv = new StringBuilder("Class,Total Students,Boys,Girls,Unspecified\n");
    for (Map<String, Object> row : rows) {
      appendCsvRow(csv, row);
    }
    appendCsvRow(csv, totals);
    exportAudit.record("CLASS_GENDER_CSV", false, rows.size());
    return csv.toString().getBytes(StandardCharsets.UTF_8);
  }

  @Transactional(readOnly = true)
  public Map<String, Object> exportWorkbook(Map<String, String> params, String format) {
    TenantScope scope = TenantContext.require();
    Map<String, Object> report = report(params);
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> rows = new ArrayList<>((List<Map<String, Object>>) report.get("rows"));
    @SuppressWarnings("unchecked")
    Map<String, Object> totals = (Map<String, Object>) report.get("totals");
    rows.add(totals);

    List<Map<String, Object>> columns = new ArrayList<>();
    columns.add(Map.of("key", "className", "label", "Class"));
    columns.add(Map.of("key", "total", "label", "Total Students"));
    columns.add(Map.of("key", "boys", "label", "Boys"));
    columns.add(Map.of("key", "girls", "label", "Girls"));
    columns.add(Map.of("key", "unspecified", "label", "Unspecified"));

    Map<String, Object> data = new LinkedHashMap<>();
    data.put("title", "Class-wise Boys and Girls");
    data.put(
        "subtitle",
        scope.organizationId()
            + " · "
            + blankTo(scope.branchId(), "all campuses")
            + " · "
            + blankTo(scope.academicSessionId(), "all sessions"));
    data.put("columns", columns);
    data.put("rows", rows);
    String fmt = format == null || format.isBlank() ? "EXCEL" : format.trim().toUpperCase(Locale.ROOT);
    Map<String, Object> rendered = engines.renderReport(scope, TEMPLATE_KEY, data, fmt);
    if (rendered == null || rendered.get("contentBase64") == null) {
      throw new StudentException("RENDER_FAILED", "Class gender report render returned no content");
    }
    exportAudit.record("CLASS_GENDER_" + fmt, false, rows.size());
    return rendered;
  }

  static String className(String label) {
    if (label == null || label.isBlank()) {
      return "Unassigned";
    }
    String className = ClassLabelGroups.className(label);
    return className.isBlank() ? label.trim() : className;
  }

  static boolean isBoy(String gender) {
    String value = normalizeGender(gender);
    return value.startsWith("m") || "boy".equals(value);
  }

  static boolean isGirl(String gender) {
    String value = normalizeGender(gender);
    return value.startsWith("f") || "girl".equals(value);
  }

  private static boolean matchesClass(String className, String label, String wanted) {
    String needle = wanted == null ? "" : wanted.trim();
    if (needle.isEmpty()) {
      return true;
    }
    return className.equalsIgnoreCase(needle) || label.equalsIgnoreCase(needle);
  }

  private static List<MutableRow> orderRows(Map<String, MutableRow> byClass) {
    List<String> names = new ArrayList<>();
    MutableRow unassigned = null;
    for (MutableRow row : byClass.values()) {
      if ("Unassigned".equals(row.className)) {
        unassigned = row;
      } else {
        names.add(row.className);
      }
    }
    List<MutableRow> ordered = new ArrayList<>();
    for (ClassLabelGroups.ClassGroup group : ClassLabelGroups.group(names)) {
      MutableRow row = byClass.get(group.name());
      if (row != null) {
        ordered.add(row);
      }
    }
    for (MutableRow row : byClass.values()) {
      if (!"Unassigned".equals(row.className)
          && ordered.stream().noneMatch(seen -> seen.className.equals(row.className))) {
        ordered.add(row);
      }
    }
    if (unassigned != null) {
      ordered.add(unassigned);
    }
    return ordered;
  }

  private static String normalizeGender(String gender) {
    return gender == null ? "" : gender.trim().toLowerCase(Locale.ROOT);
  }

  private static void appendCsvRow(StringBuilder csv, Map<String, Object> row) {
    csv.append(csvCell(row.get("className")))
        .append(',')
        .append(csvCell(row.get("total")))
        .append(',')
        .append(csvCell(row.get("boys")))
        .append(',')
        .append(csvCell(row.get("girls")))
        .append(',')
        .append(csvCell(row.get("unspecified")))
        .append('\n');
  }

  private static String csvCell(Object value) {
    String text = value == null ? "" : String.valueOf(value);
    if (text.contains(",") || text.contains("\"") || text.contains("\n")) {
      return "\"" + text.replace("\"", "\"\"") + "\"";
    }
    return text;
  }

  private static String blankTo(String value, String fallback) {
    return value == null || value.isBlank() ? fallback : value;
  }

  private void requireFeature(TenantScope scope) {
    if (!engines.isFeatureEnabled(scope, StudentDirectoryService.FEATURE_STUDENT_MASTER)) {
      throw new StudentException("FEATURE_OFF", "FEATURE_STUDENT_MASTER is off for this plan");
    }
  }

  private static final class MutableRow {
    private final String className;
    private long total;
    private long boys;
    private long girls;
    private long unspecified;

    private MutableRow(String className) {
      this.className = className;
    }

    private void add(String gender, long count) {
      total += count;
      if (isBoy(gender)) {
        boys += count;
      } else if (isGirl(gender)) {
        girls += count;
      } else {
        unspecified += count;
      }
    }

    private Map<String, Object> freeze() {
      Map<String, Object> row = new LinkedHashMap<>();
      row.put("className", className);
      row.put("total", total);
      row.put("boys", boys);
      row.put("girls", girls);
      row.put("unspecified", unspecified);
      return row;
    }
  }

  record ReportQuery(
      String branch,
      boolean branchBlank,
      String session,
      boolean sessionBlank,
      String status,
      boolean statusBlank,
      String className,
      boolean classBlank) {

    static ReportQuery from(Map<String, String> params, TenantScope scope) {
      Map<String, String> p = params != null ? params : Map.of();
      String branch = first(p.get("branchId"), scope.branchId());
      String session = first(p.get("academicSessionId"), scope.academicSessionId());
      String status = emptyToNull(p.get("status"));
      String className = emptyToNull(first(p.get("className"), p.get("class")));
      return new ReportQuery(
          branch == null ? "" : branch,
          branch == null || branch.isBlank(),
          session == null ? "" : session,
          session == null || session.isBlank(),
          status == null ? "" : status,
          status == null,
          className == null ? "" : className,
          className == null);
    }

    private static String first(String preferred, String fallback) {
      if (preferred != null && !preferred.isBlank()) {
        return preferred.trim();
      }
      return fallback;
    }

    private static String emptyToNull(String value) {
      return value == null || value.isBlank() ? null : value.trim();
    }
  }
}
