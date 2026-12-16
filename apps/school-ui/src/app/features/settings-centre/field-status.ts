/**
 * What actually reads each typed setting today. Generated from the runtime-consumer audit
 * ("evidence C", taken at main 80d9f5a4) of every key in `SettingFieldCatalog`: 173 keys,
 * 109 verified, 3 UI-only, 61 not yet in use. It is a snapshot: when a service starts reading a key,
 * change its entry here (the spec fails if a catalog key has no entry, or an entry has no key).
 *
 * - `verified`: a service or runtime screen reads the key and behaviour changes.
 * - `ui-only`: only a settings screen reads it back; nothing acts on it.
 * - `not-yet-used`: nothing reads it. It saves, but changes no behaviour yet.
 */
export type FieldStatus = 'verified' | 'ui-only' | 'not-yet-used';

export const FIELD_STATUS_AUDIT_REF = 'main 80d9f5a4';

export const FIELD_STATUS: Record<string, Record<string, FieldStatus>> = {
  admission: {
    generateAdmissionNo: 'verified',
    admissionNoPrefix: 'verified',
    admissionNoSeparator: 'verified',
    admissionNoYearDigits: 'verified',
    admissionNoIncludeBranch: 'verified',
    admissionNoWidth: 'verified',
    enrollOnApprove: 'verified',
    notifyOnApprove: 'verified',
    approveNotificationChannels: 'verified',
    generateEnquiryNo: 'not-yet-used',
    enquiryNoPrefix: 'not-yet-used',
    enquiryNoSeparator: 'not-yet-used',
    enquiryNoYearDigits: 'not-yet-used',
    enquiryNoIncludeBranch: 'not-yet-used',
    enquiryNoWidth: 'not-yet-used',
    generateRegistrationNo: 'not-yet-used',
    registrationNoPrefix: 'not-yet-used',
    registrationNoSeparator: 'not-yet-used',
    registrationNoYearDigits: 'not-yet-used',
    registrationNoIncludeBranch: 'not-yet-used',
    registrationNoWidth: 'not-yet-used',
  },
  student: {
    enableAadhaar: 'not-yet-used',
    maskAadhaar: 'not-yet-used',
    aadhaarMandatory: 'not-yet-used',
    enablePen: 'not-yet-used',
    penMandatory: 'not-yet-used',
    enableApaar: 'not-yet-used',
    enableSamagra: 'not-yet-used',
    enableSchoolStudentId: 'not-yet-used',
    enableStudentPhoto: 'verified',
    enableGuardianPhoto: 'verified',
    enableDocumentVault: 'verified',
    maxPhotoKb: 'verified',
    maxDocumentKb: 'verified',
    captureGuardiansOnEnroll: 'verified',
    maxGuardians: 'verified',
    lifecycleEnabled: 'not-yet-used',
  },
  attendance: {
    enableAttendanceRules: 'verified',
    punchInTime: 'verified',
    punchOutTime: 'verified',
    punchOutMinGapMinutes: 'ui-only',
    aiAttendanceEnabled: 'verified',
    autoSubmitFromDevice: 'verified',
    minConfidence: 'verified',
    lateTitle: 'verified',
    markLateAfter: 'verified',
    lateCutoffTime: 'verified',
    halfDayTitle: 'verified',
    markHalfDayAfter: 'verified',
    halfDayThresholdMinutes: 'verified',
    autoAbsentStudentAfter: 'verified',
    autoAbsentStaffAfter: 'verified',
    lockWindowMinutes: 'verified',
    escalationMinutes: 'verified',
    notifyOnRosterSubmit: 'verified',
    rosterAlertStatuses: 'verified',
    rosterNotificationChannels: 'verified',
    notifyStudentEnabled: 'verified',
    notifyParentEnabled: 'verified',
    notifyStaffEnabled: 'verified',
    absentAutoAlert: 'verified',
  },
  fee: {
    defaultCurrency: 'verified',
    sessionStartMonth: 'verified',
    gstEnabled: 'verified',
    defaultGstRate: 'verified',
    requireCollectionApproval: 'verified',
    notifyOnApprove: 'verified',
    lateFeeEnabled: 'verified',
    autoApplyScholarship: 'verified',
    notifyOnDue: 'verified',
    dueReminderMinPendingDays: 'verified',
    dueReminderChannels: 'verified',
    includeHostelInDemand: 'verified',
    includeTransportInDemand: 'verified',
    defaultHostelMonthlyFee: 'verified',
    defaultTransportFare: 'verified',
    bulkDemandBatchSize: 'verified',
    receiptPreset: 'verified',
    receiptQrEnabled: 'verified',
    gatewaySurchargeEnabled: 'verified',
    passSurchargeToPayer: 'verified',
    gatewaySurchargePercent: 'verified',
    gatewaySurchargeFlat: 'verified',
  },
  exam: {
    notifyOnApprove: 'verified',
    approveNotificationChannels: 'verified',
    defaultMaxMarks: 'verified',
    defaultPassingMarks: 'verified',
    deleteLockAfterMarksEntry: 'not-yet-used',
    copyMarksheetFromPreviousSession: 'not-yet-used',
  },
  staff: {
    directoryEnabled: 'ui-only',
    applyTeacherDefaultsOnInvite: 'ui-only',
    defaultTeacherPermissions: 'verified',
    teacherCanMarkAttendance: 'not-yet-used',
    teacherCanEnterMarks: 'not-yet-used',
  },
  payroll: {
    mastersEnabled: 'not-yet-used',
    notifyOnApprove: 'verified',
    approveNotificationChannels: 'verified',
  },
  library: {
    mastersEnabled: 'not-yet-used',
    notifyOnApprove: 'verified',
    approveNotificationChannels: 'verified',
  },
  transport: {
    mastersEnabled: 'not-yet-used',
    notifyOnApprove: 'verified',
    approveNotificationChannels: 'verified',
  },
  hostel: {
    mastersEnabled: 'not-yet-used',
    notifyOnApprove: 'verified',
    approveNotificationChannels: 'verified',
  },
  lms: {
    homeworkEnabled: 'verified',
    parentSubmissionEnabled: 'verified',
    ssoEnabled: 'not-yet-used',
    externalBaseUrl: 'not-yet-used',
    assignmentNotifyChannels: 'not-yet-used',
  },
  printing: {
    idCardShowLogo: 'verified',
    idCardShowAddress: 'verified',
    idCardShowAffiliation: 'verified',
    idCardShowWatermark: 'verified',
    admitCardShowLogo: 'verified',
    admitCardShowAddress: 'verified',
    admitCardShowAffiliation: 'verified',
    admitCardShowWatermark: 'verified',
    marksheetShowLogo: 'verified',
    marksheetShowAddress: 'verified',
    marksheetShowAffiliation: 'verified',
    marksheetShowWatermark: 'verified',
    transferCertificateShowLogo: 'verified',
    transferCertificateShowAddress: 'verified',
    transferCertificateShowAffiliation: 'verified',
    transferCertificateShowWatermark: 'verified',
    receiptShowLogo: 'verified',
    receiptShowAddress: 'verified',
    receiptShowAffiliation: 'verified',
    receiptShowWatermark: 'verified',
    admissionFormShowLogo: 'verified',
    admissionFormShowAddress: 'verified',
    admissionFormShowName: 'verified',
    admissionFormShowWatermark: 'verified',
  },
  masters: {
    genders: 'verified',
    bloodGroups: 'verified',
    categories: 'verified',
    houses: 'not-yet-used',
    paymentModes: 'verified',
    feeFrequencies: 'not-yet-used',
  },
  security: {
    gatePassOtpRequired: 'verified',
    visitorPhotoRequired: 'not-yet-used',
    exitLogEnabled: 'not-yet-used',
  },
  communication: {
    defaultChannels: 'not-yet-used',
    whatsappEnabled: 'not-yet-used',
    smsEnabled: 'not-yet-used',
  },
  notification: {
    defaultChannels: 'not-yet-used',
    whatsappEnabled: 'not-yet-used',
    smsEnabled: 'not-yet-used',
  },
  inventory: {
    lowStockThreshold: 'not-yet-used',
    requirePurchaseApproval: 'not-yet-used',
  },
  workflow: {
    slaHours: 'not-yet-used',
    escalationEnabled: 'not-yet-used',
  },
  parent_portal: {
    enabled: 'not-yet-used',
  },
  teacher_portal: {
    enabled: 'not-yet-used',
  },
  student_portal: {
    enabled: 'not-yet-used',
  },
  offline: {
    enabled: 'not-yet-used',
    maxQueueSize: 'verified',
    syncBatchSize: 'verified',
    autoSyncOnReconnect: 'verified',
    cacheTtlMinutes: 'not-yet-used',
  },
  ai: {
    aiAttendance: 'not-yet-used',
    aiDeviceAdapters: 'not-yet-used',
    aiReportCard: 'not-yet-used',
    aiHomework: 'not-yet-used',
    aiLessonPlan: 'not-yet-used',
    aiTimetable: 'not-yet-used',
    aiParentSummary: 'not-yet-used',
    aiTeacherAssistant: 'not-yet-used',
    aiFeePrediction: 'not-yet-used',
    aiChatbot: 'not-yet-used',
  },
  navigation: {
    showRecentlyVisited: 'verified',
  },
};

export function fieldStatus(moduleKey: string, key: string): FieldStatus | undefined {
  return FIELD_STATUS[moduleKey]?.[key];
}

/** True for keys the audit found no consumer for (or only a settings screen). Unknown keys show no badge. */
export function isNotYetInUse(moduleKey: string, key: string): boolean {
  const s = fieldStatus(moduleKey, key);
  return s === 'not-yet-used' || s === 'ui-only';
}

export const NOT_IN_USE_LABEL = 'Not yet in use';

/** One plain sentence for the help text next to the badge. Never claims the setting is broken. */
export function notInUseExplanation(moduleKey: string, key: string): string {
  const s = fieldStatus(moduleKey, key);
  if (s === 'ui-only') {
    return 'This value is saved and shown on its own settings screen, but nothing else in the system uses it yet.';
  }
  if (s === 'not-yet-used') {
    return 'This value is saved, but nothing in the system uses it yet. Changing it will not change how the school runs.';
  }
  return '';
}

