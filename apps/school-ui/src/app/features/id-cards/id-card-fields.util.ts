import { DynamicFormDefinition, DynamicFormField, DynamicFormSection } from '../../shared/dynamic-form';

/** Matches student-service / report-builder CR80 line cap. */
export const MAX_ID_CARD_LINES = 8;

export const STUDENT_MASTER_FORM_KEY = 'student_master';
export const ADMISSION_FORM_KEY = 'admission_form';

/**
 * Seed / ensureFieldVisibilityFlags recommended keys (FormDefinitionService).
 * Used by Reset to defaults.
 */
export const DEFAULT_SHOW_ON_ID_CARD_KEYS = new Set([
  'fullName',
  'admissionNo',
  'classApplied',
  'rollNo',
  'penNumber',
  'apaarId',
  'schoolStudentId',
]);

export interface IdCardFieldRow {
  key: string;
  label: string;
  type: string;
  /** Form section title for grouping (first form that owns the key). */
  sectionTitle: string;
  formKeys: string[];
  enabled: boolean;
  showOnIdCard: boolean;
  /** Name / photo live in card chrome — still toggleable on the form. */
  chrome: boolean;
}

export interface IdCardMockLine {
  key: string;
  label: string;
  value: string;
}

export interface IdCardMockStudent {
  fullName: string;
  admissionNo: string;
  classApplied: string;
  rollNo: string;
  penNumber: string;
  apaarId: string;
  schoolStudentId: string;
  dateOfBirth: string;
  bloodGroup: string;
  mobile: string;
  fatherName: string;
  [key: string]: string;
}

export const SAMPLE_ID_CARD_STUDENT: IdCardMockStudent = {
  fullName: 'Aanya Sharma',
  admissionNo: 'ADM-2025-0142',
  classApplied: 'VIII - A',
  rollNo: '18',
  penNumber: 'PEN-88421',
  apaarId: 'APAAR-102938',
  schoolStudentId: 'SF-88421',
  dateOfBirth: '12 Mar 2014',
  bloodGroup: 'B+',
  mobile: '98765 43210',
  fatherName: 'Rohit Sharma',
};

function truthy(raw: unknown): boolean {
  return raw === true || String(raw).toLowerCase() === 'true';
}

function text(raw: unknown, fallback = ''): string {
  const value = String(raw ?? '').trim();
  return value || fallback;
}

function isFileLike(type: string): boolean {
  const t = type.toUpperCase();
  return t === 'IMAGE' || t === 'FILE' || t === 'ATTACHMENT' || t === 'PHOTO';
}

function isChromeKey(key: string): boolean {
  return (
    key === 'fullName' ||
    key === 'name' ||
    key === 'studentName' ||
    key === 'photo' ||
    key === 'studentPhoto'
  );
}

/** Flatten one form into candidate field rows (enabled / disabled kept). */
export function rowsFromForm(
  form: DynamicFormDefinition | null | undefined,
  formKey: string,
): IdCardFieldRow[] {
  const rows: IdCardFieldRow[] = [];
  const sections = Array.isArray(form?.sections) ? form!.sections! : [];
  for (const section of sections) {
    const sectionTitle = text(section?.title, text(section?.id, 'Fields'));
    const fields = Array.isArray(section?.fields) ? section.fields! : [];
    for (const field of fields) {
      const key = text(field?.key);
      if (!key) continue;
      const type = text(field?.type, 'TEXTBOX');
      if (isFileLike(type)) continue;
      rows.push({
        key,
        label: text(field?.label, key),
        type,
        sectionTitle,
        formKeys: [formKey],
        enabled: field?.enabled !== false,
        showOnIdCard: truthy(field?.showOnIdCard),
        chrome: isChromeKey(key),
      });
    }
  }
  return rows;
}

/**
 * Merge student_master + admission_form: OR showOnIdCard, keep enabled if any form enables it.
 * Disabled-only keys stay in the list but are not suggested as enabled for the card.
 */
export function mergeIdCardFieldRows(forms: Array<{ formKey: string; form: DynamicFormDefinition | null }>): IdCardFieldRow[] {
  const byKey = new Map<string, IdCardFieldRow>();
  for (const { formKey, form } of forms) {
    for (const row of rowsFromForm(form, formKey)) {
      const existing = byKey.get(row.key);
      if (!existing) {
        byKey.set(row.key, { ...row, formKeys: [...row.formKeys] });
        continue;
      }
      if (!existing.formKeys.includes(formKey)) {
        existing.formKeys.push(formKey);
      }
      if (row.showOnIdCard) {
        existing.showOnIdCard = true;
      }
      if (row.enabled) {
        existing.enabled = true;
      }
      if (!existing.label || existing.label === existing.key) {
        existing.label = row.label;
      }
    }
  }
  return [...byKey.values()];
}

/** Toggleable rows for the Student panel — disabled form fields are excluded (not suggested). */
export function toggleableIdCardRows(rows: IdCardFieldRow[]): IdCardFieldRow[] {
  return rows.filter((r) => r.enabled);
}

export function disabledIdCardRows(rows: IdCardFieldRow[]): IdCardFieldRow[] {
  return rows.filter((r) => !r.enabled);
}

export function enabledOnCardCount(rows: IdCardFieldRow[]): number {
  return toggleableIdCardRows(rows).filter((r) => r.showOnIdCard && !r.chrome).length;
}

export function overLineCap(rows: IdCardFieldRow[], cap = MAX_ID_CARD_LINES): boolean {
  return enabledOnCardCount(rows) > cap;
}

export function setShowOnIdCard(rows: IdCardFieldRow[], key: string, on: boolean): IdCardFieldRow[] {
  return rows.map((r) => (r.key === key ? { ...r, showOnIdCard: on } : r));
}

/** Reset enabled fields to ensureFieldVisibilityFlags / seed recommended defaults. */
export function resetShowOnIdCardDefaults(rows: IdCardFieldRow[]): IdCardFieldRow[] {
  return rows.map((r) => ({
    ...r,
    showOnIdCard: r.enabled && DEFAULT_SHOW_ON_ID_CARD_KEYS.has(r.key),
  }));
}

/** Stamp showOnIdCard onto one form payload for keys that exist on that form. */
export function applyShowOnIdCardFlags(
  form: DynamicFormDefinition,
  rows: IdCardFieldRow[],
  formKey: string,
): DynamicFormDefinition {
  const byKey = new Map(
    rows.filter((r) => r.formKeys.includes(formKey)).map((r) => [r.key, r] as const),
  );
  const sections: DynamicFormSection[] = (form.sections ?? []).map((section) => {
    const fields: DynamicFormField[] = (section.fields ?? []).map((field) => {
      const key = text(field.key);
      const row = byKey.get(key);
      if (!row) {
        return { ...field };
      }
      return { ...field, showOnIdCard: row.showOnIdCard };
    });
    return { ...section, fields };
  });
  return { ...form, sections };
}

export function advancedFormBuilderHref(formKey: string): string {
  return `/admin/forms?form=${encodeURIComponent(formKey)}`;
}

function mockValue(key: string, student: IdCardMockStudent): string {
  if (key === 'classApplied' || key === 'classSection' || key === 'classGrade') {
    return student.classApplied || '—';
  }
  const direct = student[key];
  if (direct) return direct;
  return '—';
}

/**
 * Client mock preview lines for CFG-1 (full fidelity = CFG-3).
 * Name/photo are chrome; class is first when enabled; cap at MAX_ID_CARD_LINES.
 */
export function composeMockIdCardLines(
  rows: IdCardFieldRow[],
  student: IdCardMockStudent = SAMPLE_ID_CARD_STUDENT,
): IdCardMockLine[] {
  const shown = toggleableIdCardRows(rows).filter((r) => r.showOnIdCard);
  const lines: IdCardMockLine[] = [];
  const classField =
    shown.find((f) => f.key === 'classApplied' || f.key === 'classSection') ??
    shown.find((f) => f.key === 'classGrade');
  if (classField) {
    lines.push({
      key: classField.key,
      label: classField.label || 'Class',
      value: mockValue(classField.key, student),
    });
  }
  for (const field of shown) {
    if (field.chrome) continue;
    if (
      field.key === 'classApplied' ||
      field.key === 'classSection' ||
      field.key === 'classGrade' ||
      field.key === 'sectionLetter' ||
      field.key === 'section'
    ) {
      continue;
    }
    lines.push({
      key: field.key,
      label: field.label || field.key,
      value: mockValue(field.key, student),
    });
  }
  return lines.slice(0, MAX_ID_CARD_LINES);
}

export function mockCardName(student: IdCardMockStudent = SAMPLE_ID_CARD_STUDENT): string {
  return student.fullName || 'Student';
}
