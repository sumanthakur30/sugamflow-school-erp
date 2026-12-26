export type AdmitMode = 'wizard' | 'quick' | 'full';

export const ADMIT_MODES: { mode: AdmitMode; label: string }[] = [
  { mode: 'wizard', label: 'Step by step' },
  { mode: 'quick', label: 'Quick admit' },
  { mode: 'full', label: 'Full form' },
];

/**
 * Fail-soft host stepper labels when form-layout effective config is unavailable.
 * Prefer `resolveAdmitWizardSteps(formLayout)` / engine chrome once layout is loaded (Phase 8).
 */
export const WIZARD_STEPS: { step: number; label: string; hint: string }[] = [
  { step: 1, label: 'Student', hint: 'Personal and class details' },
  { step: 2, label: 'Family & address', hint: 'Parents, guardian and address' },
  { step: 3, label: 'Documents & fees', hint: 'Extras, documents, fees and transport' },
];

export type AdmitSection = 'personal' | 'custom' | 'academic' | 'family' | 'address' | 'additional' | 'fees';

const STEP_SECTIONS: Record<number, AdmitSection[]> = {
  1: ['personal', 'custom', 'academic'],
  2: ['family', 'address'],
  3: ['additional', 'fees'],
};

const ALL_SECTIONS: AdmitSection[] = ['personal', 'custom', 'academic', 'family', 'address', 'additional', 'fees'];

/** @deprecated Prefer `sectionVisibleForAdmitLayout` when effective form-layout is present. */
export function sectionVisible(mode: AdmitMode, step: number, section: AdmitSection): boolean {
  if (mode === 'full') return ALL_SECTIONS.includes(section);
  if (mode === 'quick') return false;
  return (STEP_SECTIONS[step] ?? []).includes(section);
}

const QUICK_KEYS = new Set([
  'firstName',
  'lastName',
  'dateOfBirth',
  'gender',
  'className',
  'section',
  'fatherName',
  'mobile',
]);

/** Which step owns an error key. Custom field errors (cf_*) belong to step 1. */
export function stepOfError(key: string): number {
  if (key.startsWith('cf_')) return 1;
  if (
    [
      'firstName',
      'lastName',
      'dateOfBirth',
      'gender',
      'aadhaar',
      'photo',
      'className',
      'section',
      'admissionDate',
      'sessionId',
      'branchId',
    ].includes(key)
  ) {
    return 1;
  }
  if (['emergencyContactNumber'].includes(key)) return 3;
  return 2;
}

export function errorsForStep(errors: Record<string, string>, step: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, message] of Object.entries(errors)) {
    if (message && stepOfError(key) === step) out[key] = message;
  }
  return out;
}

export function firstStepWithErrors(errors: Record<string, string>): number | null {
  const steps = Object.entries(errors)
    .filter(([, message]) => !!message)
    .map(([key]) => stepOfError(key));
  return steps.length ? Math.min(...steps) : null;
}

/**
 * Host rules use `mobile` / `fatherName` while the form fields are the parent
 * mobiles and names. Copy those messages onto the visible inputs so they highlight.
 */
export function expandAdmitHighlightErrors(errors: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, message] of Object.entries(errors || {})) {
    if (message) out[key] = message;
  }
  if (out['mobile']) {
    out['fatherMobile'] = out['fatherMobile'] || out['mobile'];
    out['motherMobile'] = out['motherMobile'] || out['mobile'];
    out['guardianMobile'] = out['guardianMobile'] || out['mobile'];
  }
  if (out['fatherName']) {
    out['motherName'] = out['motherName'] || out['fatherName'];
    out['guardianName'] = out['guardianName'] || out['fatherName'];
  }
  return out;
}

/** Quick admit only shows a few fields; any other error must be fixed in the full wizard. */
export function quickCoversErrors(errors: Record<string, string>): boolean {
  return Object.entries(errors).every(([key, message]) => !message || QUICK_KEYS.has(key) || key.startsWith('cf_'));
}

/** Fields never written to the browser draft: government ids and health details. */
export const DRAFT_EXCLUDED_KEYS = ['aadhaar', 'fatherAadhaar', 'motherAadhaar', 'medicalInfo', 'allergies'];

export const DRAFT_FIELDS = [
  'firstName',
  'middleName',
  'lastName',
  'dateOfBirth',
  'gender',
  'bloodGroup',
  'nationality',
  'otherNationality',
  'religion',
  'otherReligion',
  'category',
  'otherCategory',
  'motherTongue',
  'otherMotherTongue',
  'admissionDate',
  'sessionId',
  'branchId',
  'className',
  'otherClass',
  'section',
  'otherSection',
  'rollNo',
  'previousSchool',
  'previousClass',
  'previousTcNumber',
  'admissionType',
  'status',
  'fatherName',
  'fatherMobile',
  'fatherWhatsapp',
  'fatherEmail',
  'fatherOccupation',
  'fatherEducation',
  'motherName',
  'motherMobile',
  'motherWhatsapp',
  'motherEmail',
  'motherOccupation',
  'motherEducation',
  'guardianDifferent',
  'guardianName',
  'guardianRelation',
  'guardianMobile',
  'guardianEmail',
  'guardianAddress',
  'primaryContact',
  'permanentAddress',
  'permanentAddressLine2',
  'permanentState',
  'permanentDistrict',
  'permanentCity',
  'permanentPin',
  'sameAddress',
  'address',
  'addressLine2',
  'state',
  'district',
  'city',
  'pinCode',
  'emergencyContactName',
  'emergencyContactNumber',
  'previousRemarks',
  'specialInstructions',
  'feeStructureKey',
  'concessionKey',
  'transportRequired',
  'transportRoute',
  'transportRouteId',
  'transportRouteName',
  'transportStop',
  'pickupPoint',
  'dropPoint',
].filter((key) => !DRAFT_EXCLUDED_KEYS.includes(key));

/** Fields that start with a default; they do not count as "the user typed something". */
const BASELINE_KEYS = new Set([
  'admissionDate',
  'sessionId',
  'branchId',
  'nationality',
  'admissionType',
  'status',
  'primaryContact',
  'sameAddress',
]);

export const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

export interface StudentDraft {
  savedAt: number;
  mode: AdmitMode;
  step: number;
  fields: Record<string, string | boolean>;
  custom: Record<string, unknown>;
}

export function pickDraftFields(source: Record<string, unknown>): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const key of DRAFT_FIELDS) {
    const value = source[key];
    if (typeof value === 'string' || typeof value === 'boolean') out[key] = value;
  }
  return out;
}

export function draftHasContent(fields: Record<string, string | boolean>, custom: Record<string, unknown>): boolean {
  const typed = Object.entries(fields).some(([key, value]) => {
    if (BASELINE_KEYS.has(key)) return false;
    return value === true || (typeof value === 'string' && value.trim() !== '');
  });
  return typed || Object.keys(custom).length > 0;
}

export function serializeDraft(draft: StudentDraft): string {
  return JSON.stringify(draft);
}

export function parseDraft(raw: string | null, now: number, ttlMs = DRAFT_TTL_MS): StudentDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StudentDraft>;
    if (!parsed || typeof parsed.savedAt !== 'number' || typeof parsed.fields !== 'object' || !parsed.fields) {
      return null;
    }
    if (now - parsed.savedAt > ttlMs || parsed.savedAt > now + 60_000) return null;
    const fields: Record<string, string | boolean> = {};
    for (const key of DRAFT_FIELDS) {
      const value = (parsed.fields as Record<string, unknown>)[key];
      if (typeof value === 'string' || typeof value === 'boolean') fields[key] = value;
    }
    const mode: AdmitMode = parsed.mode === 'quick' || parsed.mode === 'full' ? parsed.mode : 'wizard';
    const step = Math.min(3, Math.max(1, Number(parsed.step) || 1));
    const custom =
      parsed.custom && typeof parsed.custom === 'object' && !Array.isArray(parsed.custom)
        ? (parsed.custom as Record<string, unknown>)
        : {};
    return { savedAt: parsed.savedAt, mode, step, fields, custom };
  } catch {
    return null;
  }
}

export function draftKey(organizationId: string, branchId: string): string {
  return `sf.student-draft.${organizationId || 'org'}.${branchId || 'main'}`;
}

export function isAdmitMode(value: unknown): value is AdmitMode {
  return value === 'wizard' || value === 'quick' || value === 'full';
}
