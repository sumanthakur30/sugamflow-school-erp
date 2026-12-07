package com.sugamflow.school.settings.catalog;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;

/**
 * Typed fields for the module settings the Settings Control Centre edits as forms. Defaults here
 * mirror the values {@code SettingsConfigService} seeds, so "using defaults" can be told apart from
 * "configured" without writing anything.
 */
public final class SettingFieldCatalog {

  private static final List<String> CHANNELS = List.of("EMAIL", "SMS", "IN_APP", "WHATSAPP");
  private static final List<String> APPROVE_CHANNELS_DEFAULT = List.of("EMAIL", "IN_APP");
  private static final List<String> PRINTING_DOCUMENTS =
      List.of("idCard", "admitCard", "marksheet", "transferCertificate", "receipt");
  private static final String TIME_HH_MM = "([01][0-9]|2[0-3]):[0-5][0-9]";
  /** Clock time or blank (disabled / not selected yet). */
  private static final String TIME_HH_MM_OR_EMPTY = "(|([01][0-9]|2[0-3]):[0-5][0-9])";
  private static final List<String> ATTENDANCE_CHANNELS_DEFAULT = List.of("SMS", "IN_APP");
  private static final Map<String, List<SettingField>> BY_MODULE = build();

  private SettingFieldCatalog() {}

  public static List<SettingField> fieldsFor(String moduleKey) {
    return BY_MODULE.getOrDefault(moduleKey, List.of());
  }

  public static Map<String, List<SettingField>> all() {
    return BY_MODULE;
  }

  /** Human-readable problems for typed keys present in {@code settings}; empty means valid. */
  public static List<String> validate(String moduleKey, Map<String, Object> settings) {
    List<String> errors = new ArrayList<>();
    if (settings == null) {
      return errors;
    }
    for (SettingField field : fieldsFor(moduleKey)) {
      if (!settings.containsKey(field.key())) {
        continue;
      }
      String problem = check(field, settings.get(field.key()));
      if (problem != null) {
        errors.add(field.label() + ": " + problem);
      }
    }
    return errors;
  }

  /** True when every typed key already holds its default (or is absent). */
  public static boolean isAtDefaults(String moduleKey, Map<String, Object> settings) {
    if (settings == null) {
      return true;
    }
    for (SettingField field : fieldsFor(moduleKey)) {
      if (settings.containsKey(field.key()) && !sameValue(field.defaultValue(), settings.get(field.key()))) {
        return false;
      }
    }
    return true;
  }

  static boolean sameValue(Object a, Object b) {
    if (a instanceof Number x && b instanceof Number y) {
      return Double.compare(x.doubleValue(), y.doubleValue()) == 0;
    }
    if (a instanceof List<?> x && b instanceof List<?> y) {
      return x.size() == y.size() && x.containsAll(y) && y.containsAll(x);
    }
    return Objects.equals(a, b);
  }

  private static String check(SettingField f, Object value) {
    if (value == null) {
      return "a value is required";
    }
    return switch (f.type()) {
      case BOOLEAN -> value instanceof Boolean ? null : "must be on or off";
      case NUMBER -> checkNumber(f, value);
      case TEXT -> checkText(f, value);
      case CHOICE ->
          value instanceof String s && f.options().contains(s)
              ? null
              : "must be one of " + String.join(", ", f.options());
      case LIST -> checkList(value);
    };
  }

  private static String checkNumber(SettingField f, Object value) {
    if (!(value instanceof Number n) || Double.isNaN(n.doubleValue()) || Double.isInfinite(n.doubleValue())) {
      return "must be a number";
    }
    double v = n.doubleValue();
    if (f.options() != null) {
      boolean whole = v == Math.rint(v);
      return whole && f.options().contains(String.valueOf((long) v))
          ? null
          : "must be one of " + String.join(", ", f.options());
    }
    if (f.min() != null && v < f.min()) {
      return "must be at least " + trim(f.min());
    }
    if (f.max() != null && v > f.max()) {
      return "must be at most " + trim(f.max());
    }
    return null;
  }

  private static String checkText(SettingField f, Object value) {
    if (!(value instanceof String s)) {
      return "must be text";
    }
    if (f.maxLength() != null && s.length() > f.maxLength()) {
      return "must be at most " + f.maxLength() + " characters";
    }
    if (f.pattern() != null && !Pattern.matches(f.pattern(), s)) {
      return "has an invalid format";
    }
    return null;
  }

  private static String checkList(Object value) {
    if (!(value instanceof List<?> list)) {
      return "must be a list";
    }
    for (Object item : list) {
      if (!(item instanceof String)) {
        return "must be a list of text values";
      }
    }
    return null;
  }

  private static String trim(double v) {
    return v == Math.rint(v) ? String.valueOf((long) v) : String.valueOf(v);
  }

  private static Map<String, List<SettingField>> build() {
    Map<String, List<SettingField>> m = new LinkedHashMap<>();

    m.put(
        "admission",
        List.of(
            SettingField.bool("admission", "generateAdmissionNo", "Generate admission numbers", "Numbering", true,
                "Create the next admission number automatically when a student is enrolled."),
            SettingField.text("admission", "admissionNoPrefix", "Prefix", "Numbering", "ADM", 12, "[A-Za-z0-9]*",
                "Letters or digits at the start of every admission number."),
            SettingField.text("admission", "admissionNoSeparator", "Separator", "Numbering", "-", 3, "[^\\s]{1,3}",
                "One to three characters between the parts of the number, for example - or /."),
            SettingField.numberChoice("admission", "admissionNoYearDigits", "Year digits", "Numbering", 4, List.of(0, 2, 4),
                "0 leaves the year out, 2 gives 26, 4 gives 2026."),
            SettingField.bool("admission", "admissionNoIncludeBranch", "Include campus code", "Numbering", true,
                "Add the campus code so two campuses never share a number."),
            SettingField.number("admission", "admissionNoWidth", "Digits in the running number", "Numbering", 4, 1, 8,
                "Zero-padded width, for example 4 gives 0042."),
            SettingField.bool("admission", "enrollOnApprove", "Enroll on approval", "Approval", true,
                "Approving an application creates the student record."),
            SettingField.bool("admission", "notifyOnApprove", "Notify on approval", "Approval", true,
                "Send a message to the family when an application is approved."),
            SettingField.list("admission", "approveNotificationChannels", "Approval message channels", "Approval",
                APPROVE_CHANNELS_DEFAULT, CHANNELS, "Where the approval message goes."),
            SettingField.bool("admission", "generateEnquiryNo", "Generate enquiry numbers", "Enquiry numbering", true,
                "Create the next enquiry number automatically when an enquiry is saved."),
            SettingField.text("admission", "enquiryNoPrefix", "Enquiry prefix", "Enquiry numbering", "ENQ", 12,
                "[A-Za-z0-9]*", "Letters or digits at the start of every enquiry number."),
            SettingField.text("admission", "enquiryNoSeparator", "Enquiry separator", "Enquiry numbering", "-", 3,
                "[^\\s]{1,3}", "Between the parts of the enquiry number."),
            SettingField.numberChoice("admission", "enquiryNoYearDigits", "Enquiry year digits", "Enquiry numbering", 4,
                List.of(0, 2, 4), "0 leaves the year out, 2 gives 26, 4 gives 2026."),
            SettingField.bool("admission", "enquiryNoIncludeBranch", "Enquiry includes campus code", "Enquiry numbering",
                true, "Add the campus code so two campuses never share an enquiry number."),
            SettingField.number("admission", "enquiryNoWidth", "Enquiry running number width", "Enquiry numbering", 4, 1,
                8, "Zero-padded width, for example 4 gives 0042."),
            SettingField.bool("admission", "generateRegistrationNo", "Generate registration numbers", "Registration numbering",
                true, "Create the next registration number when a registration is confirmed."),
            SettingField.text("admission", "registrationNoPrefix", "Registration prefix", "Registration numbering", "REG",
                12, "[A-Za-z0-9]*", "Letters or digits at the start of every registration number."),
            SettingField.text("admission", "registrationNoSeparator", "Registration separator", "Registration numbering",
                "-", 3, "[^\\s]{1,3}", "Between the parts of the registration number."),
            SettingField.numberChoice("admission", "registrationNoYearDigits", "Registration year digits",
                "Registration numbering", 4, List.of(0, 2, 4), "0 leaves the year out, 2 gives 26, 4 gives 2026."),
            SettingField.bool("admission", "registrationNoIncludeBranch", "Registration includes campus code",
                "Registration numbering", true, "Add the campus code so two campuses never share a registration number."),
            SettingField.number("admission", "registrationNoWidth", "Registration running number width",
                "Registration numbering", 4, 1, 8, "Zero-padded width, for example 4 gives 0042.")));

    m.put(
        "student",
        List.of(
            SettingField.bool("student", "enableAadhaar", "Collect Aadhaar", "Government IDs", true,
                "Show the Aadhaar field on student forms."),
            SettingField.bool("student", "maskAadhaar", "Mask Aadhaar in lists", "Government IDs", true,
                "Show only the last digits outside the student profile."),
            SettingField.bool("student", "aadhaarMandatory", "Aadhaar is required", "Government IDs", false,
                "Block saving a student without Aadhaar."),
            SettingField.bool("student", "enablePen", "Collect PEN", "Government IDs", true,
                "Show the Permanent Education Number field."),
            SettingField.bool("student", "penMandatory", "PEN is required", "Government IDs", false,
                "Block saving a student without a PEN."),
            SettingField.bool("student", "enableApaar", "Collect APAAR", "Government IDs", true,
                "Show the APAAR ID field."),
            SettingField.bool("student", "enableSamagra", "Collect Samagra ID", "Government IDs", false,
                "Show the Samagra ID field."),
            SettingField.bool("student", "enableSchoolStudentId", "Collect school student ID", "Government IDs", true,
                "Show the school's own student ID field."),
            SettingField.bool("student", "enableStudentPhoto", "Student photos", "Photos and documents", true,
                "Allow a photo on the student record."),
            SettingField.bool("student", "enableGuardianPhoto", "Guardian photos", "Photos and documents", true,
                "Allow a photo on each guardian."),
            SettingField.bool("student", "enableDocumentVault", "Document vault", "Photos and documents", true,
                "Allow uploading documents on the student record."),
            SettingField.number("student", "maxPhotoKb", "Largest photo (KB)", "Photos and documents", 512, 16, 10240,
                "Bigger photos are rejected."),
            SettingField.number("student", "maxDocumentKb", "Largest document (KB)", "Photos and documents", 2048, 64,
                20480, "Bigger documents are rejected."),
            SettingField.bool("student", "captureGuardiansOnEnroll", "Capture guardians at enrollment", "Family", true,
                "Create guardian records when a student is enrolled."),
            SettingField.number("student", "maxGuardians", "Guardians per student", "Family", 4, 1, 10,
                "The most guardians one student can have."),
            SettingField.bool("student", "lifecycleEnabled", "Promotions and transfers", "Lifecycle", true,
                "Turn on promotion, detention, and transfer certificate flows.")));

    m.put(
        "attendance",
        List.of(
            SettingField.bool("attendance", "enableAttendanceRules", "Enable attendance rules", "School day", true,
                "When on, punch, late, half-day and auto-absent rules below apply (wired in AS-2)."),
            SettingField.text("attendance", "punchInTime", "Punch in time", "School day", "08:00", 5, TIME_HH_MM,
                "School-day punch-in / start time (24-hour HH:mm). Source of truth for biometric school_start (D1)."),
            SettingField.text("attendance", "punchOutTime", "Punch out time", "School day", "15:00", 5, TIME_HH_MM,
                "School-day punch-out / end time (24-hour HH:mm). Source of truth for biometric school_end (D1)."),
            SettingField.number("attendance", "punchOutMinGapMinutes", "Punch-out minimum gap (minutes)", "School day",
                5, 0, 240,
                "When someone punches again, it is marked as punch-out only after this many minutes."),
            SettingField.bool("attendance", "aiAttendanceEnabled", "AI-assisted attendance", "Devices", true,
                "Accept face and camera based attendance."),
            SettingField.bool("attendance", "autoSubmitFromDevice", "Auto-submit from devices", "Devices", true,
                "Mark attendance straight from a device punch."),
            SettingField.number("attendance", "minConfidence", "Minimum match confidence", "Devices", 0.8, 0, 1,
                "A device match below this is held for a teacher to confirm. Between 0 and 1."),
            SettingField.text("attendance", "lateTitle", "Late title", "Late and half day", "Late mark", 40, null,
                "Label shown when a mark is late."),
            SettingField.text("attendance", "markLateAfter", "Mark late after", "Late and half day", "08:00", 5,
                TIME_HH_MM,
                "Clock time after which presence counts as late (24-hour HH:mm). Alias of lateCutoffTime (D3)."),
            SettingField.text("attendance", "lateCutoffTime", "Late cutoff time", "Late and half day", "08:00", 5,
                TIME_HH_MM,
                "Alias of markLateAfter. Kept for pending-escalation consumers; keep both in sync on save."),
            SettingField.text("attendance", "halfDayTitle", "Half day title", "Late and half day", "Half Day", 40, null,
                "Label shown when a mark is half day."),
            SettingField.text("attendance", "markHalfDayAfter", "Mark half day after", "Late and half day", "11:00", 5,
                TIME_HH_MM, "Clock time after which an incomplete day may count as half day (24-hour HH:mm)."),
            SettingField.number("attendance", "halfDayThresholdMinutes", "Half-day threshold (minutes)", "Late and half day",
                240, 1, 720,
                "Biometric working-minutes threshold; synced to biometric_rule.half_day_minutes (D1/D2)."),
            SettingField.text("attendance", "autoAbsentStudentAfter", "Mark student absent after", "Auto absent",
                "10:00", 5, TIME_HH_MM,
                "After this clock time, unmarked students may be auto-marked absent (AS-2 job)."),
            SettingField.text("attendance", "autoAbsentStaffAfter", "Mark staff absent after", "Auto absent", "", 5,
                TIME_HH_MM_OR_EMPTY,
                "Optional. Blank means staff auto-absent is off until an hour is selected."),
            SettingField.number("attendance", "lockWindowMinutes", "Edit lock window (minutes)", "Roster rules", 120, 0,
                1440,
                "After a roster is submitted, edits are blocked once this many minutes pass (0 = no further edits). Manual LOCK still applies immediately."),
            SettingField.number("attendance", "escalationMinutes", "Escalation delay (minutes)", "Roster rules", 30, 0,
                480, "Wait this long before escalating unresolved unmarked sections."),
            SettingField.bool("attendance", "notifyOnRosterSubmit", "Alert families on submit", "Alerts", true,
                "Message families when a class roster is submitted."),
            SettingField.list("attendance", "rosterAlertStatuses", "Statuses that trigger an alert", "Alerts",
                List.of("ABSENT", "LATE"), List.of("ABSENT", "LATE", "HALF_DAY", "PRESENT"),
                "Only these statuses send a message."),
            SettingField.list("attendance", "rosterNotificationChannels", "Attendance message channels", "Alerts",
                ATTENDANCE_CHANNELS_DEFAULT, CHANNELS,
                "Channels used when family/staff attendance alerts fire. WhatsApp off by default."),
            SettingField.bool("attendance", "notifyStudentEnabled", "Notify students", "Alerts", false,
                "Send attendance alerts to the student audience when channels allow."),
            SettingField.bool("attendance", "notifyParentEnabled", "Notify parents / guardians", "Alerts", true,
                "Send attendance alerts to parents or guardians when channels allow."),
            SettingField.bool("attendance", "notifyStaffEnabled", "Notify staff", "Alerts", false,
                "Send attendance alerts to staff when channels allow."),
            SettingField.bool("attendance", "absentAutoAlert", "Auto-alert on absent", "Alerts", true,
                "Send alerts automatically when a student is marked absent.")));

    m.put(
        "fee",
        List.of(
            SettingField.text("fee", "defaultCurrency", "Currency", "Basics", "INR", 3, "[A-Z]{3}",
                "Three-letter code, for example INR."),
            SettingField.number("fee", "sessionStartMonth", "Session start month", "Basics", 4, 1, 12,
                "First month of the academic fee year (1=Jan … 12=Dec). Kept in sync with School Profile."),
            SettingField.bool("fee", "gstEnabled", "Charge GST", "Basics", true, "Add GST to fee heads that carry it."),
            SettingField.number("fee", "defaultGstRate", "Default GST rate (%)", "Basics", 0, 0, 28,
                "Used when a fee head has no rate of its own."),
            SettingField.bool("fee", "requireCollectionApproval", "Approve collections", "Collection", false,
                "A second person approves each collection before it is final."),
            SettingField.bool("fee", "notifyOnApprove", "Notify on approval", "Collection", true,
                "Send the receipt message when a collection is approved."),
            SettingField.bool("fee", "lateFeeEnabled", "Late fee", "Dues", true, "Add a late fee after the due date."),
            SettingField.bool("fee", "autoApplyScholarship", "Apply scholarships automatically", "Dues", true,
                "Apply a student's scholarship when dues are generated."),
            SettingField.bool("fee", "notifyOnDue", "Due reminders", "Dues", true, "Remind families about unpaid fees."),
            SettingField.number("fee", "dueReminderMinPendingDays", "Remind after (days)", "Dues", 1, 0, 365,
                "Days a fee must be overdue before a reminder goes out."),
            SettingField.list("fee", "dueReminderChannels", "Reminder channels", "Dues",
                List.of("IN_APP", "EMAIL", "SMS"), CHANNELS, "Where reminders go."),
            SettingField.bool("fee", "includeHostelInDemand", "Include hostel in demand bills", "Demand bills", true,
                "Add the hostel fee to a student's demand bill."),
            SettingField.bool("fee", "includeTransportInDemand", "Include transport in demand bills", "Demand bills",
                true, "Add the transport fare to a student's demand bill."),
            SettingField.number("fee", "defaultHostelMonthlyFee", "Default hostel fee (monthly)", "Demand bills", 4500,
                0, 10_000_000, "Used when a student has no hostel fee set."),
            SettingField.number("fee", "defaultTransportFare", "Default transport fare (monthly)", "Demand bills",
                1200, 0, 10_000_000, "Used when a student has no fare set."),
            SettingField.number("fee", "bulkDemandBatchSize", "Bulk demand batch size", "Demand bills", 200, 10, 1000,
                "How many students are billed per batch."),
            SettingField.text("fee", "receiptPreset", "Default receipt preset", "Receipts", "A4", 20, null,
                "A4, THERMAL_2, THERMAL_3, or THERMAL_4."),
            SettingField.bool("fee", "receiptQrEnabled", "Show QR on receipts", "Receipts", true,
                "Print a payment / verification QR on fee receipts."),
            SettingField.bool("fee", "gatewaySurchargeEnabled", "Gateway surcharge", "Payments", false,
                "Allow payment providers to add a surcharge."),
            SettingField.bool("fee", "passSurchargeToPayer", "Pass surcharge to payer", "Payments", false,
                "Add the gateway surcharge on top of the fee amount."),
            SettingField.number("fee", "gatewaySurchargePercent", "Surcharge percent", "Payments", 0, 0, 10,
                "Percent fee charged by the gateway when pass-through is on."),
            SettingField.number("fee", "gatewaySurchargeFlat", "Surcharge flat (₹)", "Payments", 0, 0, 500,
                "Flat fee charged by the gateway when pass-through is on.")));

    m.put(
        "exam",
        List.of(
            SettingField.bool("exam", "notifyOnApprove", "Notify when results are approved", "Results", true,
                "Message families when results are published."),
            SettingField.list("exam", "approveNotificationChannels", "Result message channels", "Results",
                APPROVE_CHANNELS_DEFAULT, CHANNELS, "Where the result message goes."),
            SettingField.number("exam", "defaultMaxMarks", "Default maximum marks", "Marks", 100, 1, 1000,
                "Pre-fill the max marks column in new exam structures."),
            SettingField.number("exam", "defaultPassingMarks", "Default passing marks", "Marks", 33, 0, 1000,
                "Pre-fill the pass marks column in new exam structures."),
            SettingField.bool("exam", "deleteLockAfterMarksEntry", "Lock delete after marks entry", "Marks", true,
                "Prevent deleting exam records once marks have been entered."),
            SettingField.bool("exam", "copyMarksheetFromPreviousSession", "Copy marksheet layout from last session",
                "Marks", true, "Carry forward the marksheet template from the previous academic session.")));

    m.put(
        "staff",
        List.of(
            SettingField.bool("staff", "directoryEnabled", "Staff directory", "Directory", true,
                "Show the staff directory to people who may open it."),
            SettingField.bool(
                "staff",
                "applyTeacherDefaultsOnInvite",
                "Apply default teacher permissions on invite",
                "Teacher defaults",
                true,
                "New TEACHER logins receive the baseline permission set below (per-teacher overrides still work)."),
            SettingField.list(
                "staff",
                "defaultTeacherPermissions",
                "Default teacher permissions",
                "Teacher defaults",
                List.of("MANAGE_CUSTOMERS", "MANAGE_ORDERS"),
                List.of(
                    "MANAGE_STAFF",
                    "MANAGE_CUSTOMERS",
                    "MANAGE_ORDERS",
                    "MANAGE_FINANCE",
                    "MANAGE_GST",
                    "PROCUREMENT_VIEW",
                    "PROCUREMENT_FINANCE"),
                "Baseline Read/Write scope applied to new teachers."),
            SettingField.bool(
                "staff",
                "teacherCanMarkAttendance",
                "Teachers can mark attendance",
                "Teacher defaults",
                true,
                "Include attendance marking in the teacher baseline."),
            SettingField.bool(
                "staff",
                "teacherCanEnterMarks",
                "Teachers can enter marks",
                "Teacher defaults",
                true,
                "Include marks entry in the teacher baseline.")));

    m.put("payroll", notifyAndMasters("payroll", "payroll"));
    m.put("library", notifyAndMasters("library", "library"));
    m.put("transport", notifyAndMasters("transport", "transport"));
    m.put("hostel", notifyAndMasters("hostel", "hostel"));

    m.put(
        "lms",
        List.of(
            SettingField.bool("lms", "homeworkEnabled", "Homework", "Learning", true,
                "Teachers can set homework and students can see it."),
            SettingField.bool("lms", "parentSubmissionEnabled", "Parents can submit", "Learning", true,
                "A parent may submit homework on behalf of a younger student."),
            SettingField.bool("lms", "ssoEnabled", "Single sign-on to the external provider", "Provider", false,
                "Sign users in to the external learning provider automatically."),
            SettingField.text("lms", "externalBaseUrl", "External provider address", "Provider", "", 255,
                "|https?://\\S+", "Leave empty to use the built-in homework tool."),
            SettingField.list("lms", "assignmentNotifyChannels", "Assignment alert channels", "Learning",
                List.of("IN_APP", "EMAIL"), CHANNELS, "Where new assignment alerts go.")));

    m.put("printing", printingFields());
    m.put("masters", mastersFields());
    m.put("security", securityFields());
    m.put("communication", messagingFields("communication"));
    m.put("notification", messagingFields("notification"));
    m.put("inventory", inventoryFields());
    m.put("workflow", workflowFields());
    m.put("parent_portal", List.of(portalEnabled("parent_portal")));
    m.put("teacher_portal", List.of(portalEnabled("teacher_portal")));
    m.put("student_portal", List.of(portalEnabled("student_portal")));
    m.put("offline", offlineFields());
    m.put("ai", aiFields());
    m.put("dashboard", List.of());
    m.put(
        "navigation",
        List.of(
            SettingField.bool(
                "navigation",
                "showRecentlyVisited",
                "Show Recently Visited",
                "Sidebar",
                true,
                "When off, the Recently visited block is hidden from the admin sidebar for this school.")));

    return java.util.Collections.unmodifiableMap(m);
  }

  private static SettingField portalEnabled(String module) {
    return SettingField.bool(module, "enabled", "Portal enabled", "Access", true,
        "Turn the portal on or off for this organisation.");
  }

  private static List<SettingField> messagingFields(String module) {
    return List.of(
        SettingField.list(module, "defaultChannels", "Default channels", "Delivery",
            List.of("IN_APP", "EMAIL"), CHANNELS, "Channels used when a message does not specify one."),
        SettingField.bool(module, "whatsappEnabled", "WhatsApp", "Providers", false,
            "Allow sending messages through WhatsApp."),
        SettingField.bool(module, "smsEnabled", "SMS", "Providers", true, "Allow sending text messages."));
  }

  private static List<SettingField> inventoryFields() {
    return List.of(
        SettingField.number("inventory", "lowStockThreshold", "Low stock threshold", "Stock", 5, 0, 1_000_000,
            "Warn when on-hand quantity falls to this level or below."),
        SettingField.bool("inventory", "requirePurchaseApproval", "Approve purchases", "Purchasing", true,
            "A second person approves each purchase order before it is placed."));
  }

  private static List<SettingField> workflowFields() {
    return List.of(
        SettingField.number("workflow", "slaHours", "Default SLA (hours)", "Escalation", 48, 1, 8760,
            "Target hours to complete a workflow step before it is overdue."),
        SettingField.bool("workflow", "escalationEnabled", "Escalation enabled", "Escalation", true,
            "Notify managers when a workflow step exceeds its SLA."));
  }

  private static List<SettingField> securityFields() {
    return List.of(
        SettingField.bool("security", "gatePassOtpRequired", "Gate pass OTP required", "Gate pass", true,
            "Parents and visitors must verify an OTP to collect a student."),
        SettingField.bool("security", "visitorPhotoRequired", "Visitor photo required", "Visitors", false,
            "Require a photo when registering a campus visitor."),
        SettingField.bool("security", "exitLogEnabled", "Exit log enabled", "Visitors", true,
            "Record when visitors and students leave the campus."));
  }

  private static List<SettingField> offlineFields() {
    return List.of(
        SettingField.bool("offline", "enabled", "Offline mode", "Sync", true,
            "Allow staff apps to queue work while disconnected."),
        SettingField.number("offline", "maxQueueSize", "Maximum queue size", "Sync", 200, 10, 10_000,
            "Most pending mutations kept on the device."),
        SettingField.number("offline", "syncBatchSize", "Sync batch size", "Sync", 25, 1, 500,
            "How many queued items are sent per sync request."),
        SettingField.bool("offline", "autoSyncOnReconnect", "Auto-sync on reconnect", "Sync", true,
            "Push queued changes as soon as the device is online again."),
        SettingField.number("offline", "cacheTtlMinutes", "Cache lifetime (minutes)", "Cache", 1440, 5, 43_200,
            "How long downloaded reference data stays valid offline."));
  }

  private static List<SettingField> aiFields() {
    return List.of(
        SettingField.bool("ai", "aiAttendance", "AI attendance", "Features", true,
            "Use AI-assisted face and camera matching for attendance."),
        SettingField.bool("ai", "aiDeviceAdapters", "AI device adapters", "Features", true,
            "Allow AI camera adapters on attendance devices."),
        SettingField.bool("ai", "aiReportCard", "AI report card drafts", "Features", false,
            "Suggest report-card comments from marks and attendance."),
        SettingField.bool("ai", "aiHomework", "AI homework hints", "Features", false,
            "Offer AI hints on homework assignments."),
        SettingField.bool("ai", "aiLessonPlan", "AI lesson plans", "Features", false,
            "Draft lesson plans from syllabus topics."),
        SettingField.bool("ai", "aiTimetable", "AI timetable suggestions", "Features", false,
            "Propose timetable adjustments."),
        SettingField.bool("ai", "aiParentSummary", "AI parent summaries", "Features", false,
            "Summarise a child's week for parents."),
        SettingField.bool("ai", "aiTeacherAssistant", "AI teacher assistant", "Features", false,
            "In-app assistant for teachers on class work."),
        SettingField.bool("ai", "aiFeePrediction", "AI fee predictions", "Features", false,
            "Forecast fee collection and defaulters."),
        SettingField.bool("ai", "aiChatbot", "AI chatbot", "Features", false, "Campus help chatbot for staff."));
  }

  private static List<SettingField> mastersFields() {
    List<String> genders = List.of("Male", "Female", "Other");
    List<String> bloodGroups = List.of("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-");
    List<String> categories = List.of("General", "OBC", "SC", "ST", "EWS", "Other");
    List<String> houses = List.of("Red", "Blue", "Green", "Yellow");
    List<String> paymentModes =
        List.of("CASH", "UPI", "CARD", "CHEQUE", "BANK", "NEFT", "RTGS", "ONLINE");
    List<String> feeFrequencies =
        List.of("ONE_TIME", "MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY");
    return List.of(
        SettingField.list("masters", "genders", "Genders", "Student masters", genders, genders,
            "Gender values offered on student forms."),
        SettingField.list("masters", "bloodGroups", "Blood groups", "Student masters", bloodGroups, bloodGroups,
            "Blood group values offered on student forms."),
        SettingField.list("masters", "categories", "Categories", "Student masters", categories, categories,
            "Reservation / category values offered on student forms."),
        SettingField.list("masters", "houses", "Houses", "Student masters", houses, houses,
            "House names used for sports and activities."),
        SettingField.list("masters", "paymentModes", "Payment modes", "Finance masters", paymentModes, paymentModes,
            "Modes staff may select when recording a payment."),
        SettingField.list("masters", "feeFrequencies", "Fee frequencies", "Finance masters", feeFrequencies,
            feeFrequencies, "Billing frequencies offered on fee structures."));
  }

  private static List<SettingField> printingFields() {
    List<SettingField> fields = new ArrayList<>();
    Map<String, String> labels =
        Map.of(
          "idCard", "ID card",
          "admitCard", "Admit card",
          "marksheet", "Marksheet",
          "transferCertificate", "Transfer certificate",
          "receipt", "Receipt");
    for (String doc : PRINTING_DOCUMENTS) {
      String group = labels.get(doc);
      fields.add(
          SettingField.bool("printing", doc + "ShowLogo", "Show logo", group, true,
              "Print the school logo on the " + group.toLowerCase() + "."));
      fields.add(
          SettingField.bool("printing", doc + "ShowAddress", "Show address", group, true,
              "Print the school address on the " + group.toLowerCase() + "."));
      fields.add(
          SettingField.bool("printing", doc + "ShowAffiliation", "Show affiliation", group, true,
              "Print board affiliation on the " + group.toLowerCase() + "."));
      fields.add(
          SettingField.bool("printing", doc + "ShowWatermark", "Show watermark", group, false,
              "Print a watermark on the " + group.toLowerCase() + "."));
    }
    // AM-8 — admission form print header (ShowName peer instead of Affiliation).
    String admissionGroup = "Admission form";
    fields.add(
        SettingField.bool(
            "printing",
            "admissionFormShowLogo",
            "Show logo",
            admissionGroup,
            true,
            "Print the school logo on the admission form."));
    fields.add(
        SettingField.bool(
            "printing",
            "admissionFormShowAddress",
            "Show address",
            admissionGroup,
            true,
            "Print the school address on the admission form."));
    fields.add(
        SettingField.bool(
            "printing",
            "admissionFormShowName",
            "Show school name",
            admissionGroup,
            true,
            "Print the school name on the admission form."));
    fields.add(
        SettingField.bool(
            "printing",
            "admissionFormShowWatermark",
            "Show watermark",
            admissionGroup,
            false,
            "Print a watermark on the admission form."));
    return List.copyOf(fields);
  }

  private static List<SettingField> notifyAndMasters(String module, String noun) {
    return List.of(
        SettingField.bool(module, "mastersEnabled", "Master lists", "Basics", true,
            "Keep the " + noun + " master lists (types, policies, defaults) editable."),
        SettingField.bool(module, "notifyOnApprove", "Notify on approval", "Approval", true,
            "Send a message when a " + noun + " request is approved."),
        SettingField.list(module, "approveNotificationChannels", "Approval message channels", "Approval",
            APPROVE_CHANNELS_DEFAULT, CHANNELS, "Where the approval message goes."));
  }
}
