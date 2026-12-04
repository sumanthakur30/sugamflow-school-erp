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
                APPROVE_CHANNELS_DEFAULT, CHANNELS, "Where the approval message goes.")));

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
            SettingField.bool("attendance", "aiAttendanceEnabled", "AI-assisted attendance", "Devices", true,
                "Accept face and camera based attendance."),
            SettingField.bool("attendance", "autoSubmitFromDevice", "Auto-submit from devices", "Devices", true,
                "Mark attendance straight from a device punch."),
            SettingField.number("attendance", "minConfidence", "Minimum match confidence", "Devices", 0.8, 0, 1,
                "A device match below this is held for a teacher to confirm. Between 0 and 1."),
            SettingField.bool("attendance", "notifyOnRosterSubmit", "Alert families on submit", "Alerts", true,
                "Message families when a class roster is submitted."),
            SettingField.list("attendance", "rosterAlertStatuses", "Statuses that trigger an alert", "Alerts",
                List.of("ABSENT", "LATE"), List.of("ABSENT", "LATE", "HALF_DAY", "PRESENT"),
                "Only these statuses send a message.")));

    m.put(
        "fee",
        List.of(
            SettingField.text("fee", "defaultCurrency", "Currency", "Basics", "INR", 3, "[A-Z]{3}",
                "Three-letter code, for example INR."),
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
                "How many students are billed per batch.")));

    m.put(
        "exam",
        List.of(
            SettingField.bool("exam", "notifyOnApprove", "Notify when results are approved", "Results", true,
                "Message families when results are published."),
            SettingField.list("exam", "approveNotificationChannels", "Result message channels", "Results",
                APPROVE_CHANNELS_DEFAULT, CHANNELS, "Where the result message goes.")));

    m.put(
        "staff",
        List.of(
            SettingField.bool("staff", "directoryEnabled", "Staff directory", "Directory", true,
                "Show the staff directory to people who may open it.")));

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

    return java.util.Collections.unmodifiableMap(m);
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
