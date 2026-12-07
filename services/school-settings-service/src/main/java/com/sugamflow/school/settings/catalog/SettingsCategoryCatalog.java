package com.sugamflow.school.settings.catalog;

import com.sugamflow.school.common.security.SchoolPermissions;
import com.sugamflow.school.common.tenant.TenantScope;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/**
 * The Settings Control Centre categories and who may open each one. Opening a category is
 * separate from changing it: edits stay behind {@link SchoolPermissions#canManageInstitutionSettings}.
 */
public final class SettingsCategoryCatalog {

  private static final Set<String> NONE = Set.of();
  private static final Set<String> PRINCIPAL = Set.of("PRINCIPAL");
  private static final Set<String> TEACHER = Set.of("PRINCIPAL", "TEACHER");

  private static final List<SettingsCategory> ALL =
      List.of(
          cat("institution", "Institution", "Institution mode, name, board, contact details, terminology labels and sidebar navigation chrome.",
              "Organisation / campus", List.of("navigation"), PRINCIPAL, NONE),
          cat("branches", "Campuses", "Campus registry, default campus and seat limits.", "Organisation",
              List.of(), PRINCIPAL, NONE),
          cat("academic", "Academic", "Sessions, terms, working days, holidays, timetable and class ladder.",
              "Organisation / campus / session", List.of(), TEACHER, NONE),
          cat("admission", "Admission", "Admission numbering, approval and family messages.",
              "Organisation / campus / session", List.of("admission"), Set.of("PRINCIPAL", "RECEPTION"),
              Set.of(SchoolPermissions.MANAGE_ADMISSIONS)),
          cat("student", "Students", "Government IDs, photos, documents, guardians, promotions and master dropdowns.",
              "Organisation / campus / session", List.of("student", "masters"), Set.of("PRINCIPAL", "RECEPTION"),
              Set.of(SchoolPermissions.MANAGE_STUDENTS)),
          cat("attendance", "Attendance", "Device matching, late/half-day rules, roster alerts and escalation.",
              "Organisation / campus / session", List.of("attendance"), TEACHER,
              Set.of(SchoolPermissions.MARK_ATTENDANCE)),
          cat("exam", "Exams", "Result approval messages, grading bands and marks lock rules.",
              "Organisation / campus / session", List.of("exam"), TEACHER,
              Set.of(SchoolPermissions.ENTER_MARKS, SchoolPermissions.PUBLISH_RESULTS)),
          cat("fee", "Fees", "Currency, GST, late fees, reminders, scholarships and demand bills.",
              "Organisation / campus / session", List.of("fee"), Set.of("PRINCIPAL", "ACCOUNTANT"),
              Set.of(SchoolPermissions.MANAGE_FEE_STRUCTURES, SchoolPermissions.COLLECT_FEE)),
          cat("staff_payroll", "Staff and payroll", "Staff directory and payroll approvals.",
              "Organisation / campus / session", List.of("staff", "payroll"), PRINCIPAL,
              Set.of(SchoolPermissions.MANAGE_STAFF, SchoolPermissions.MANAGE_PAYROLL)),
          cat("communication", "Communication", "Message providers, templates and automatic triggers.",
              "Organisation / campus", List.of("communication", "notification"), PRINCIPAL, NONE),
          cat("library", "Library", "Library masters and approval messages.", "Organisation / campus / session",
              List.of("library"), PRINCIPAL, NONE),
          cat("transport", "Transport", "Transport masters and approval messages.", "Organisation / campus / session",
              List.of("transport"), PRINCIPAL, NONE),
          cat("hostel", "Hostel", "Hostel masters and approval messages.", "Organisation / campus / session",
              List.of("hostel"), PRINCIPAL, NONE),
          cat("inventory", "Inventory", "Item categories, stock thresholds and purchase approvals.",
              "Organisation / campus", List.of("inventory"), PRINCIPAL, NONE),
          cat("campus_security", "Campus security", "Gate pass, visitor and exit rules.", "Organisation / campus",
              List.of("security"), PRINCIPAL, NONE),
          cat("lms", "Learning", "Homework, parent submissions and the external learning provider.",
              "Organisation / campus / session", List.of("lms"), TEACHER, NONE),
          cat("portals", "Portals", "What parents, students and teachers see in their portals.",
              "Organisation / campus / session", List.of("parent_portal", "student_portal", "teacher_portal"),
              PRINCIPAL, NONE),
          cat("forms_fields", "Forms and fields", "Custom fields and the dynamic form builder.",
              "Organisation / campus / session", List.of(), NONE, NONE),
          cat("list_tables", "List & Table Configuration",
              "Column visibility, order, labels, density and page size for registered list pages.",
              "Organisation", List.of(), PRINCIPAL, NONE),
          cat("form_layouts", "Form Layout Configuration",
              "Tab order, labels, visibility and layout mode for registered long forms.",
              "Organisation", List.of(), PRINCIPAL, NONE),
          cat("workflows_rules", "Workflows and rules", "Approval workflows and automation rules.",
              "Organisation / campus", List.of("workflow"), NONE, NONE),
          cat("printing_branding", "Printing and branding", "Theme, document visibility matrix and report templates.",
              "Organisation / campus", List.of("printing"), NONE, NONE),
          cat("localization", "Localization", "Language, currency, date format and time zone.",
              "Organisation / campus", List.of(), NONE, NONE),
          cat("security_audit", "Security and audit", "Roles, access, privacy and configuration history.",
              "Organisation", List.of(), NONE, NONE),
          cat("subscription", "Subscription", "Plan, features and usage against limits.", "Organisation",
              List.of(), NONE, NONE));

  private SettingsCategoryCatalog() {}

  public static List<SettingsCategory> all() {
    return ALL;
  }

  public static List<SettingsCategory> visibleTo(TenantScope scope) {
    List<SettingsCategory> out = new ArrayList<>();
    for (SettingsCategory c : ALL) {
      if (canView(scope, c)) {
        out.add(c);
      }
    }
    return out;
  }

  public static boolean canView(TenantScope scope, SettingsCategory category) {
    if (scope == null) {
      return false;
    }
    if (SchoolPermissions.isConfigAdminRole(scope.roleCode())) {
      return isOwnerOrAdmin(scope.roleCode()) || !OWNER_ADMIN_ONLY.contains(category.key());
    }
    String role = SchoolPermissions.normalizeRole(scope.roleCode());
    if (category.roles().contains(role)) {
      return true;
    }
    for (String permission : category.permissions()) {
      if (scope.hasPermission(permission)) {
        return true;
      }
    }
    return scope.hasPermission(SchoolPermissions.MANAGE_INSTITUTION_SETTINGS)
        && !OWNER_ADMIN_ONLY.contains(category.key());
  }

  /** Categories whose existing screens are already limited to owners and admins. */
  private static final Set<String> OWNER_ADMIN_ONLY =
      Set.of(
          "forms_fields", "workflows_rules", "printing_branding", "localization", "security_audit",
          "subscription");

  private static boolean isOwnerOrAdmin(String roleCode) {
    String role = SchoolPermissions.normalizeRole(roleCode);
    return !"PRINCIPAL".equals(role);
  }

  private static SettingsCategory cat(
      String key,
      String title,
      String description,
      String scope,
      List<String> modules,
      Set<String> roles,
      Set<String> permissions) {
    return new SettingsCategory(key, title, description, scope, modules, roles, permissions);
  }
}
