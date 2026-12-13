import { DynamicFormDefinition, DynamicFormField, DynamicFormSection } from '../../shared/dynamic-form';

/** Matches student-service / report-builder CR80 line cap. */
export const MAX_ID_CARD_LINES = 8;

export const STUDENT_MASTER_FORM_KEY = 'student_master';
export const ADMISSION_FORM_KEY = 'admission_form';
export const EMPLOYEE_MASTER_FORM_KEY = 'employee_master';
export const PARENT_MASTER_FORM_KEY = 'parent_master';

/**
 * IC-CFG-6 / D7 — parent_master keys remapped onto non-colliding student ID catalog keys
 * (matches student module guardianFieldMap defaults).
 */
export const PARENT_TO_ID_CARD_KEY: Record<string, string> = {
  fullName: 'guardianFullName',
  name: 'guardianFullName',
  relation: 'guardianRelation',
  mobile: 'guardianMobile',
  mobileNo: 'guardianMobile',
  email: 'guardianEmail',
};

export const ID_CARD_TO_PARENT_KEY: Record<string, string> = {
  guardianFullName: 'fullName',
  guardianRelation: 'relation',
  guardianMobile: 'mobile',
  guardianEmail: 'email',
};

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

/** IC-CFG-4 — employee_master showOnIdCard seed defaults. */
export const DEFAULT_STAFF_SHOW_ON_ID_CARD_KEYS = new Set([
  'fullName',
  'employeeNo',
  'designation',
  'department',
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
  /** Integer print order when set (D4). Null = absorb / section order. */
  idCardOrder: number | null;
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
  guardianFullName?: string;
  guardianRelation?: string;
  guardianMobile?: string;
  guardianEmail?: string;
  [key: string]: string | undefined;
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
  guardianFullName: 'Rohit Sharma',
  guardianRelation: 'Father',
  guardianMobile: '98765 43210',
  guardianEmail: 'rohit.sharma@example.com',
};

export interface IdCardMockStaff {
  fullName: string;
  employeeNo: string;
  designation: string;
  department: string;
  mobile: string;
  email: string;
  employmentType: string;
  joiningDate: string;
  [key: string]: string;
}

export const SAMPLE_ID_CARD_STAFF: IdCardMockStaff = {
  fullName: 'Anita Rao',
  employeeNo: 'EMP-1042',
  designation: 'Teacher',
  department: 'Science',
  mobile: '98765 10042',
  email: 'anita.rao@school.example',
  employmentType: 'Teaching',
  joiningDate: '01/06/2019',
};

function truthy(raw: unknown): boolean {
  return raw === true || String(raw).toLowerCase() === 'true';
}

function text(raw: unknown, fallback = ''): string {
  const value = String(raw ?? '').trim();
  return value || fallback;
}

/** Parse form metadata idCardOrder; invalid / missing → null. */
export function parseIdCardOrder(raw: unknown): number | null {
  if (raw == null || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(n)) return null;
  return Math.trunc(n);
}

/** Prefer the lower defined order when merging forms. */
export function mergeIdCardOrder(a: number | null, b: number | null): number | null {
  if (a == null) return b;
  if (b == null) return a;
  return Math.min(a, b);
}

export function hasAnyIdCardOrder(rows: IdCardFieldRow[]): boolean {
  return rows.some((r) => r.idCardOrder != null);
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
    key === 'studentPhoto' ||
    key === 'staffPhoto' ||
    key === 'employeePhoto'
  );
}

/**
 * Collapse dual-named form keys onto one catalog key (matches IdCardLineOrder.canonicalKey).
 * Prevents Date of Birth / Mobile printing twice when both aliases are showOnIdCard.
 */
export function canonicalIdCardKey(key: string): string {
  const k = String(key ?? '').trim();
  switch (k) {
    case 'dob':
    case 'birthDate':
      return 'dateOfBirth';
    case 'mobileNo':
    case 'contactNo':
    case 'contactNumber':
    case 'phone':
    case 'studentMobile':
      return 'mobile';
    case 'pen':
      return 'penNumber';
    case 'name':
    case 'studentName':
      return 'fullName';
    default:
      return k;
  }
}

function isClassKey(key: string): boolean {
  return key === 'classApplied' || key === 'classSection' || key === 'classGrade';
}

function isSkippedLineKey(key: string): boolean {
  return (
    isChromeKey(key) ||
    key === 'section' ||
    key === 'sectionLetter' ||
    isClassKey(key)
  );
}

/**
 * Keys that never become their own CR80 line (folded into Class chrome or skipped).
 * Counting these in the "selected / first 8" warning overstates the cap and hides Blood Group.
 */
export function isNonPrintingIdCardLineKey(key: string): boolean {
  return key === 'section' || key === 'sectionLetter';
}

/** Rows that can occupy a printable ID-card line slot (at most one class key). */
export function printableIdCardRows(rows: IdCardFieldRow[]): IdCardFieldRow[] {
  const selected = toggleableIdCardRows(rows).filter(
    (r) => r.showOnIdCard && !r.chrome && !isNonPrintingIdCardLineKey(r.key),
  );
  let classSeen = false;
  const out: IdCardFieldRow[] = [];
  for (const row of selected) {
    if (isClassKey(row.key)) {
      if (classSeen) {
        continue;
      }
      classSeen = true;
    }
    out.push(row);
  }
  return out;
}

/**
 * Persist panel list order as idCardOrder so issue/PDF uses the same sequence the admin sees
 * (drag / ↑↓). Call on Save even when the user never dragged.
 */
export function stampIdCardOrders(rows: IdCardFieldRow[]): IdCardFieldRow[] {
  const enabled = toggleableIdCardRows(rows);
  const orderByKey = new Map(enabled.map((r, i) => [r.key, i] as const));
  return sortIdCardRows(
    rows.map((r) => {
      if (!orderByKey.has(r.key)) {
        return { ...r, idCardOrder: null };
      }
      return { ...r, idCardOrder: orderByKey.get(r.key)! };
    }),
  );
}

/** Flatten one form into candidate field rows (enabled / disabled kept). */
export function rowsFromForm(
  form: DynamicFormDefinition | null | undefined,
  formKey: string,
  keyRemap?: Record<string, string>,
): IdCardFieldRow[] {
  const rows: IdCardFieldRow[] = [];
  const sections = Array.isArray(form?.sections) ? form!.sections! : [];
  for (const section of sections) {
    const sectionTitle = text(section?.title, text(section?.id, 'Fields'));
    const fields = Array.isArray(section?.fields) ? section.fields! : [];
    for (const field of fields) {
      const rawKey = text(field?.key);
      if (!rawKey) continue;
      let key = rawKey;
      if (keyRemap) {
        const mapped = keyRemap[rawKey];
        if (!mapped) continue;
        key = mapped;
      }
      key = canonicalIdCardKey(key);
      const type = text(field?.type, 'TEXTBOX');
      if (isFileLike(type)) continue;
      rows.push({
        key,
        label: text(field?.label, key),
        type,
        sectionTitle: keyRemap ? `Parent / ${sectionTitle}` : sectionTitle,
        formKeys: [formKey],
        enabled: field?.enabled !== false,
        showOnIdCard: truthy(field?.showOnIdCard),
        idCardOrder: parseIdCardOrder((field as { idCardOrder?: unknown })?.idCardOrder),
        chrome: isChromeKey(key),
      });
    }
  }
  return rows;
}

/** IC-CFG-6 — parent_master rows remapped for the student ID catalog (never mixed with staff). */
export function rowsFromParentFormForIdCard(
  form: DynamicFormDefinition | null | undefined,
): IdCardFieldRow[] {
  return rowsFromForm(form, PARENT_MASTER_FORM_KEY, PARENT_TO_ID_CARD_KEY);
}

/**
 * Merge student_master + admission_form: OR showOnIdCard, keep enabled if any form enables it.
 * idCardOrder: lower defined wins. Disabled-only keys stay listed but are not suggested.
 */
export function mergeIdCardFieldRows(
  forms: Array<{ formKey: string; form: DynamicFormDefinition | null; keyRemap?: Record<string, string> }>,
): IdCardFieldRow[] {
  const byKey = new Map<string, IdCardFieldRow>();
  for (const { formKey, form, keyRemap } of forms) {
    for (const row of rowsFromForm(form, formKey, keyRemap)) {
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
      existing.idCardOrder = mergeIdCardOrder(existing.idCardOrder, row.idCardOrder);
      if (!existing.label || existing.label === existing.key) {
        existing.label = row.label;
      }
    }
  }
  return sortIdCardRows([...byKey.values()]);
}

/**
 * D4 — when any idCardOrder is set, ignore section absorb order and sort by integer order.
 * Null orders sort after numbered ones (stable by key).
 */
export function sortIdCardRows(rows: IdCardFieldRow[]): IdCardFieldRow[] {
  if (!hasAnyIdCardOrder(rows)) {
    return rows;
  }
  return [...rows].sort((a, b) => {
    const ao = a.idCardOrder;
    const bo = b.idCardOrder;
    if (ao == null && bo == null) return a.key.localeCompare(b.key);
    if (ao == null) return 1;
    if (bo == null) return -1;
    if (ao !== bo) return ao - bo;
    return a.key.localeCompare(b.key);
  });
}

/** Toggleable rows for the Student panel — disabled form fields are excluded (not suggested). */
export function toggleableIdCardRows(rows: IdCardFieldRow[]): IdCardFieldRow[] {
  return sortIdCardRows(rows.filter((r) => r.enabled));
}

export function disabledIdCardRows(rows: IdCardFieldRow[]): IdCardFieldRow[] {
  return rows.filter((r) => !r.enabled);
}

export function enabledOnCardCount(rows: IdCardFieldRow[]): number {
  return printableIdCardRows(rows).length;
}

export function overLineCap(rows: IdCardFieldRow[], cap = MAX_ID_CARD_LINES): boolean {
  return enabledOnCardCount(rows) > cap;
}

/** 1-based print slot among printable selected lines, or null if off / chrome / beyond cap. */
export function printSlotForRow(rows: IdCardFieldRow[], key: string, cap = MAX_ID_CARD_LINES): number | null {
  const selected = printableIdCardRows(rows);
  const idx = selected.findIndex((r) => r.key === key);
  if (idx < 0 || idx >= cap) {
    return null;
  }
  return idx + 1;
}

/** True when the field is on the card but past MAX_ID_CARD_LINES in panel order. */
export function isBeyondPrintCap(rows: IdCardFieldRow[], key: string, cap = MAX_ID_CARD_LINES): boolean {
  const selected = printableIdCardRows(rows);
  const idx = selected.findIndex((r) => r.key === key);
  return idx >= cap;
}

export function setShowOnIdCard(rows: IdCardFieldRow[], key: string, on: boolean): IdCardFieldRow[] {
  return rows.map((r) => (r.key === key ? { ...r, showOnIdCard: on } : r));
}

/**
 * Reorder toggleable rows by moving fromIndex → toIndex, then stamp sequential idCardOrder
 * across the full enabled list (D4). Disabled rows keep prior orders / null.
 */
export function reorderIdCardRows(
  rows: IdCardFieldRow[],
  fromIndex: number,
  toIndex: number,
): IdCardFieldRow[] {
  const enabled = toggleableIdCardRows(rows);
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= enabled.length ||
    toIndex >= enabled.length ||
    fromIndex === toIndex
  ) {
    return rows;
  }
  const nextEnabled = [...enabled];
  const [moved] = nextEnabled.splice(fromIndex, 1);
  nextEnabled.splice(toIndex, 0, moved);
  const orderByKey = new Map(nextEnabled.map((r, i) => [r.key, i] as const));
  return sortIdCardRows(
    rows.map((r) => {
      if (!orderByKey.has(r.key)) {
        return r;
      }
      return { ...r, idCardOrder: orderByKey.get(r.key)! };
    }),
  );
}

/** Move one enabled row up/down (accessibility alternative to drag). */
export function moveIdCardRow(rows: IdCardFieldRow[], key: string, delta: -1 | 1): IdCardFieldRow[] {
  const enabled = toggleableIdCardRows(rows);
  const from = enabled.findIndex((r) => r.key === key);
  if (from < 0) return rows;
  const to = from + delta;
  return reorderIdCardRows(rows, from, to);
}

/** Reset enabled fields to seed showOnIdCard defaults and clear custom order. */
export function resetShowOnIdCardDefaults(
  rows: IdCardFieldRow[],
  defaults: Set<string> = DEFAULT_SHOW_ON_ID_CARD_KEYS,
): IdCardFieldRow[] {
  return rows.map((r) => ({
    ...r,
    showOnIdCard: r.enabled && defaults.has(r.key),
    idCardOrder: null,
  }));
}

/** Stamp showOnIdCard + idCardOrder onto one form payload for keys that exist on that form. */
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
      const row = byKey.get(key) ?? byKey.get(canonicalIdCardKey(key));
      if (!row) {
        return { ...field };
      }
      return {
        ...field,
        showOnIdCard: row.showOnIdCard,
        idCardOrder: row.idCardOrder,
      };
    });
    return { ...section, fields };
  });
  return { ...form, sections };
}

/** Stamp parent_master using catalog (guardian*) keys from the panel. */
export function applyParentShowOnIdCardFlags(
  form: DynamicFormDefinition,
  rows: IdCardFieldRow[],
): DynamicFormDefinition {
  const byCatalog = new Map(
    rows
      .filter((r) => r.formKeys.includes(PARENT_MASTER_FORM_KEY))
      .map((r) => [r.key, r] as const),
  );
  const sections: DynamicFormSection[] = (form.sections ?? []).map((section) => {
    const fields: DynamicFormField[] = (section.fields ?? []).map((field) => {
      const parentKey = text(field.key);
      const catalogKey = PARENT_TO_ID_CARD_KEY[parentKey];
      if (!catalogKey) {
        return { ...field };
      }
      const row = byCatalog.get(catalogKey);
      if (!row) {
        return { ...field };
      }
      return {
        ...field,
        showOnIdCard: row.showOnIdCard,
        idCardOrder: row.idCardOrder,
      };
    });
    return { ...section, fields };
  });
  return { ...form, sections };
}

export function advancedFormBuilderHref(formKey: string): string {
  return `/admin/forms?form=${encodeURIComponent(formKey)}`;
}

/**
 * Client mock preview lines (CFG-1/2). When any idCardOrder is set, honor it and skip the
 * legacy class-first heuristic. Cap at MAX_ID_CARD_LINES.
 */
export function composeMockIdCardLines(
  rows: IdCardFieldRow[],
  sample: Record<string, string | undefined> = SAMPLE_ID_CARD_STUDENT,
): IdCardMockLine[] {
  const shown = toggleableIdCardRows(rows).filter((r) => r.showOnIdCard);
  const ordered = hasAnyIdCardOrder(shown);
  const pushIfPresent = (lines: IdCardMockLine[], line: IdCardMockLine) => {
    const value = String(line.value ?? '').trim();
    if (!value || value === '—') return;
    lines.push({ ...line, value });
  };

  if (ordered) {
    const lines: IdCardMockLine[] = [];
    let classLineEmitted = false;
    for (const field of shown) {
      if (field.chrome) continue;
      if (field.key === 'section' || field.key === 'sectionLetter') continue;
      if (isClassKey(field.key)) {
        if (classLineEmitted) continue;
        const before = lines.length;
        pushIfPresent(lines, {
          key: field.key,
          label: field.label || 'Class',
          value: mockValue(field.key, sample),
        });
        if (lines.length > before) {
          classLineEmitted = true;
        }
        continue;
      }
      pushIfPresent(lines, {
        key: field.key,
        label: field.label || field.key,
        value: mockValue(field.key, sample),
      });
    }
    return lines.slice(0, MAX_ID_CARD_LINES);
  }

  const lines: IdCardMockLine[] = [];
  const classField =
    shown.find((f) => f.key === 'classApplied' || f.key === 'classSection') ??
    shown.find((f) => f.key === 'classGrade');
  if (classField) {
    pushIfPresent(lines, {
      key: classField.key,
      label: classField.label || 'Class',
      value: mockValue(classField.key, sample),
    });
  }
  for (const field of shown) {
    if (isSkippedLineKey(field.key) || field.chrome) continue;
    pushIfPresent(lines, {
      key: field.key,
      label: field.label || field.key,
      value: mockValue(field.key, sample),
    });
  }
  return lines.slice(0, MAX_ID_CARD_LINES);
}

export function mockCardName(
  sample: { fullName?: string } = SAMPLE_ID_CARD_STUDENT,
  fallback = 'Student',
): string {
  return sample.fullName || fallback;
}

function mockValue(key: string, sample: Record<string, string | undefined>): string {
  if (isClassKey(key)) {
    return sample['classApplied'] || '—';
  }
  const canon = canonicalIdCardKey(key);
  const direct = sample[canon] || sample[key];
  if (direct) return direct;
  if (canon === 'dateOfBirth') {
    return sample['dateOfBirth'] || sample['dob'] || '—';
  }
  if (canon === 'mobile') {
    return sample['mobile'] || sample['mobileNo'] || '—';
  }
  if (canon === 'penNumber') {
    return sample['penNumber'] || sample['pen'] || '—';
  }
  return '—';
}
