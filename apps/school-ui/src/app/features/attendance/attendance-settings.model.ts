/** Keys edited on the dedicated Attendance Settings screen (AS-3 / AS-4). */
export const ATTENDANCE_SETTINGS_KEYS = [
  'enableAttendanceRules',
  'punchInTime',
  'punchOutTime',
  'punchOutMinGapMinutes',
  'lateTitle',
  'markLateAfter',
  'halfDayTitle',
  'markHalfDayAfter',
  'autoAbsentStudentAfter',
  'autoAbsentStaffAfter',
  'rosterNotificationChannels',
  'notifyStudentEnabled',
  'notifyParentEnabled',
  'notifyStaffEnabled',
  'absentAutoAlert',
  'notifyOnRosterSubmit',
] as const;

export type AttendanceSettingsKey = (typeof ATTENDANCE_SETTINGS_KEYS)[number];

export const ATTENDANCE_CHANNEL_OPTIONS = ['SMS', 'EMAIL', 'IN_APP', 'WHATSAPP'] as const;
export type AttendanceChannel = (typeof ATTENDANCE_CHANNEL_OPTIONS)[number];

export type AttendanceSettingsForm = {
  enableAttendanceRules: boolean;
  punchInTime: string;
  punchOutTime: string;
  punchOutMinGapMinutes: number | null;
  lateTitle: string;
  markLateAfter: string;
  halfDayTitle: string;
  markHalfDayAfter: string;
  autoAbsentStudentAfter: string;
  autoAbsentStaffAfter: string;
  rosterNotificationChannels: AttendanceChannel[];
  notifyStudentEnabled: boolean;
  notifyParentEnabled: boolean;
  notifyStaffEnabled: boolean;
  absentAutoAlert: boolean;
  notifyOnRosterSubmit: boolean;
};

export const ATTENDANCE_SETTINGS_DEFAULTS: AttendanceSettingsForm = {
  enableAttendanceRules: true,
  punchInTime: '08:00',
  punchOutTime: '15:00',
  punchOutMinGapMinutes: 5,
  lateTitle: 'Late mark',
  markLateAfter: '08:00',
  halfDayTitle: 'Half Day',
  markHalfDayAfter: '11:00',
  autoAbsentStudentAfter: '10:00',
  autoAbsentStaffAfter: '',
  rosterNotificationChannels: ['SMS', 'IN_APP'],
  notifyStudentEnabled: false,
  notifyParentEnabled: true,
  notifyStaffEnabled: false,
  absentAutoAlert: true,
  notifyOnRosterSubmit: true,
};

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;
const CHANNEL_SET = new Set<string>(ATTENDANCE_CHANNEL_OPTIONS);

/** Clock hours for auto-absent staff select (blank = off). */
export function attendanceHourOptions(): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [{ value: '', label: 'Select Hour' }];
  for (let h = 0; h < 24; h++) {
    const value = `${String(h).padStart(2, '0')}:00`;
    const ampm = h === 0 ? '12:00 AM' : h < 12 ? `${h}:00 AM` : h === 12 ? '12:00 PM' : `${h - 12}:00 PM`;
    out.push({ value, label: ampm });
  }
  return out;
}

export function blankAttendanceSettings(): AttendanceSettingsForm {
  return {
    ...ATTENDANCE_SETTINGS_DEFAULTS,
    rosterNotificationChannels: [...ATTENDANCE_SETTINGS_DEFAULTS.rosterNotificationChannels],
  };
}

export function normalizeAttendanceChannels(value: unknown): AttendanceChannel[] {
  if (!Array.isArray(value)) {
    return [...ATTENDANCE_SETTINGS_DEFAULTS.rosterNotificationChannels];
  }
  const out: AttendanceChannel[] = [];
  for (const item of value) {
    const upper = String(item ?? '')
      .trim()
      .toUpperCase();
    if (CHANNEL_SET.has(upper) && !out.includes(upper as AttendanceChannel)) {
      out.push(upper as AttendanceChannel);
    }
  }
  return out;
}

export function formFromModuleSettings(settings: Record<string, unknown> | null | undefined): AttendanceSettingsForm {
  const s = settings ?? {};
  const gap = s['punchOutMinGapMinutes'];
  return {
    enableAttendanceRules: s['enableAttendanceRules'] !== false,
    punchInTime: textOr(s['punchInTime'], ATTENDANCE_SETTINGS_DEFAULTS.punchInTime),
    punchOutTime: textOr(s['punchOutTime'], ATTENDANCE_SETTINGS_DEFAULTS.punchOutTime),
    punchOutMinGapMinutes:
      gap === null || gap === undefined || gap === ''
        ? ATTENDANCE_SETTINGS_DEFAULTS.punchOutMinGapMinutes
        : Number(gap),
    lateTitle: textOr(s['lateTitle'], ATTENDANCE_SETTINGS_DEFAULTS.lateTitle),
    markLateAfter: textOr(
      s['markLateAfter'] ?? s['lateCutoffTime'],
      ATTENDANCE_SETTINGS_DEFAULTS.markLateAfter,
    ),
    halfDayTitle: textOr(s['halfDayTitle'], ATTENDANCE_SETTINGS_DEFAULTS.halfDayTitle),
    markHalfDayAfter: textOr(s['markHalfDayAfter'], ATTENDANCE_SETTINGS_DEFAULTS.markHalfDayAfter),
    autoAbsentStudentAfter: textOr(
      s['autoAbsentStudentAfter'],
      ATTENDANCE_SETTINGS_DEFAULTS.autoAbsentStudentAfter,
    ),
    autoAbsentStaffAfter: textOr(s['autoAbsentStaffAfter'], ''),
    rosterNotificationChannels: normalizeAttendanceChannels(s['rosterNotificationChannels']),
    notifyStudentEnabled: s['notifyStudentEnabled'] === true,
    notifyParentEnabled: s['notifyParentEnabled'] !== false,
    notifyStaffEnabled: s['notifyStaffEnabled'] === true,
    absentAutoAlert: s['absentAutoAlert'] !== false,
    notifyOnRosterSubmit: s['notifyOnRosterSubmit'] !== false,
  };
}

/** Merge form values into existing module settings; keep D3 lateCutoffTime in sync. */
export function mergeAttendanceSettings(
  existing: Record<string, unknown> | null | undefined,
  form: AttendanceSettingsForm,
): Record<string, unknown> {
  const next = { ...(existing ?? {}) };
  next['enableAttendanceRules'] = !!form.enableAttendanceRules;
  next['punchInTime'] = form.punchInTime.trim();
  next['punchOutTime'] = form.punchOutTime.trim();
  next['punchOutMinGapMinutes'] =
    form.punchOutMinGapMinutes === null || Number.isNaN(Number(form.punchOutMinGapMinutes))
      ? 5
      : Number(form.punchOutMinGapMinutes);
  next['lateTitle'] = form.lateTitle.trim() || ATTENDANCE_SETTINGS_DEFAULTS.lateTitle;
  const late = form.markLateAfter.trim();
  next['markLateAfter'] = late;
  next['lateCutoffTime'] = late;
  next['halfDayTitle'] = form.halfDayTitle.trim() || ATTENDANCE_SETTINGS_DEFAULTS.halfDayTitle;
  next['markHalfDayAfter'] = form.markHalfDayAfter.trim();
  next['autoAbsentStudentAfter'] = form.autoAbsentStudentAfter.trim();
  next['autoAbsentStaffAfter'] = form.autoAbsentStaffAfter.trim();
  next['rosterNotificationChannels'] = normalizeAttendanceChannels(form.rosterNotificationChannels);
  next['notifyStudentEnabled'] = !!form.notifyStudentEnabled;
  next['notifyParentEnabled'] = !!form.notifyParentEnabled;
  next['notifyStaffEnabled'] = !!form.notifyStaffEnabled;
  next['absentAutoAlert'] = !!form.absentAutoAlert;
  next['notifyOnRosterSubmit'] = !!form.notifyOnRosterSubmit;
  return next;
}

export type AttendanceSettingsErrors = Partial<Record<AttendanceSettingsKey, string>>;

export function validateAttendanceSettings(form: AttendanceSettingsForm): AttendanceSettingsErrors {
  const errors: AttendanceSettingsErrors = {};
  const requireTime = (key: AttendanceSettingsKey, value: string, label: string) => {
    if (!value.trim()) {
      errors[key] = `${label} is required.`;
    } else if (!HH_MM.test(value.trim())) {
      errors[key] = `${label} must be HH:mm (24-hour).`;
    }
  };
  requireTime('punchInTime', form.punchInTime, 'Punch in time');
  requireTime('punchOutTime', form.punchOutTime, 'Punch out time');
  requireTime('markLateAfter', form.markLateAfter, 'Mark late after');
  requireTime('markHalfDayAfter', form.markHalfDayAfter, 'Mark half day after');
  requireTime('autoAbsentStudentAfter', form.autoAbsentStudentAfter, 'Mark student absent after');
  if (form.autoAbsentStaffAfter.trim() && !HH_MM.test(form.autoAbsentStaffAfter.trim())) {
    errors.autoAbsentStaffAfter = 'Mark staff absent after must be HH:mm or empty.';
  }
  const gap = form.punchOutMinGapMinutes;
  if (gap === null || gap === undefined || Number.isNaN(Number(gap))) {
    errors.punchOutMinGapMinutes = 'Enter a gap in minutes.';
  } else if (Number(gap) < 0 || Number(gap) > 240) {
    errors.punchOutMinGapMinutes = 'Gap must be between 0 and 240 minutes.';
  }
  if (!form.lateTitle.trim()) {
    errors.lateTitle = 'Late title is required.';
  }
  if (!form.halfDayTitle.trim()) {
    errors.halfDayTitle = 'Half day title is required.';
  }
  if (form.notifyOnRosterSubmit && normalizeAttendanceChannels(form.rosterNotificationChannels).length === 0) {
    errors.rosterNotificationChannels = 'Pick at least one channel, or turn off roster alerts.';
  }
  return errors;
}

function textOr(value: unknown, fallback: string): string {
  if (value === null || value === undefined) {
    return fallback;
  }
  return String(value);
}
