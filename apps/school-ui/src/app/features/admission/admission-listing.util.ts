import {
  DynamicFormDefinition,
  DynamicFormField,
} from '../../shared/dynamic-form/dynamic-form.models';
import { flattenFields } from '../../shared/dynamic-form/dynamic-form-validators';
import { isClassAppliedKey, isClassPartKey, normalizeFieldKey } from './admission-dynamic-form.util';

/** Operational columns always shown after metadata columns (workflow desk). */
export const SYSTEM_LIST_COLUMNS = [
  { key: 'status', label: 'Status', kind: 'status' as const, sortable: true },
  { key: 'step', label: 'Step', kind: 'step' as const, sortable: false },
  { key: 'updatedAt', label: 'Updated', kind: 'updatedAt' as const, sortable: true },
] as const;

/**
 * Vedmarg-shaped defaults when a published form has no listColumns yet
 * (Admission No / Roll / Name / Father / Class / Section / Mobile).
 */
export const DEFAULT_META_LIST_KEYS = [
  'admissionNo',
  'rollNo',
  'fullName',
  'fatherName',
  'classApplied',
  'sectionLetter',
  'mobile',
] as const;

const LABEL_OVERRIDES: Record<string, string> = {
  fullName: 'Student Name',
  admissionNo: 'Admission No.',
  rollNo: 'Roll No.',
  fatherName: 'Father Name',
  classApplied: 'Class',
  classGrade: 'Class',
  sectionLetter: 'Section',
  mobile: 'Mobile',
  email: 'Email',
};

export type ListingColumnKind = 'meta' | 'status' | 'step' | 'updatedAt';

export interface ListingColumn {
  key: string;
  label: string;
  kind: ListingColumnKind;
  sortable: boolean;
}

/** Keys from published form listColumns, else showInListing flags, else D5 defaults. */
export function resolveMetaListColumnKeys(
  form: DynamicFormDefinition | null | undefined,
): string[] {
  const fields = flattenFields(form?.sections);
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const enabled = (key: string): boolean => byKey.get(key)?.enabled !== false;

  const fromPayload = Array.isArray(form?.listColumns)
    ? form!.listColumns!.map((k) => String(k || '').trim()).filter(Boolean)
    : [];

  let raw: string[];
  if (fromPayload.length) {
    raw = fromPayload.filter(enabled);
  } else {
    const flagged = fields
      .filter((f) => f.enabled !== false && f.showInListing === true)
      .map((f) => f.key)
      .filter(Boolean);
    raw = flagged.length
      ? flagged
      : DEFAULT_META_LIST_KEYS.filter((k) => !byKey.size || (byKey.has(k) && enabled(k)));
  }

  return collapseClassColumns(raw);
}

/** Meta columns + Status / Step / Updated for the Applications table. */
export function resolveListingColumns(
  form: DynamicFormDefinition | null | undefined,
): ListingColumn[] {
  const fields = flattenFields(form?.sections);
  const labelByKey = new Map(fields.map((f) => [f.key, String(f.label || f.key)]));
  const meta = resolveMetaListColumnKeys(form).map((key) => ({
    key,
    label: columnLabel(key, labelByKey.get(key)),
    kind: 'meta' as const,
    sortable: isSortableMetaKey(key),
  }));
  return [...meta, ...SYSTEM_LIST_COLUMNS.map((c) => ({ ...c }))];
}

/** Register export columns — metadata only (status/applied-on appended by caller if desired). */
export function resolveRegisterColumnDefs(
  form: DynamicFormDefinition | null | undefined,
): Array<{ key: string; label: string }> {
  const fields = flattenFields(form?.sections);
  const labelByKey = new Map(fields.map((f) => [f.key, String(f.label || f.key)]));
  return resolveMetaListColumnKeys(form).map((key) => ({
    key,
    label: columnLabel(key, labelByKey.get(key)),
  }));
}

export function listingColSpan(columns: ListingColumn[]): number {
  return Math.max(1, columns.length + 1); // + Actions
}

export function columnLabel(key: string, formLabel?: string | null): string {
  if (LABEL_OVERRIDES[key]) return LABEL_OVERRIDES[key];
  const trimmed = String(formLabel || '').trim();
  return trimmed || key;
}

function isSortableMetaKey(key: string): boolean {
  const n = normalizeFieldKey(key);
  return n === 'fullname' || n === 'studentname' || n === 'applicant' || n === 'applicantname';
}

/**
 * Prefer a single Class column: keep classApplied (or first class-ish key),
 * drop redundant classGrade when classApplied is present; keep sectionLetter.
 */
function collapseClassColumns(keys: string[]): string[] {
  const hasClassApplied = keys.some((k) => isClassAppliedKey(k));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const key of keys) {
    const n = normalizeFieldKey(key);
    if (seen.has(n)) continue;
    if (hasClassApplied && (n === 'classgrade' || n === 'grade')) {
      continue;
    }
    // Hide orphan section name aliases that duplicate sectionLetter.
    if (n === 'section' || n === 'sectionname') {
      if (keys.some((k) => normalizeFieldKey(k) === 'sectionletter')) continue;
    }
    if (isClassPartKey(key) && n !== 'sectionletter' && hasClassApplied) {
      continue;
    }
    seen.add(n);
    out.push(key);
  }
  return out;
}

/** True when the meta key should render via the Class formatter. */
export function isClassListingKey(key: string): boolean {
  return isClassAppliedKey(key) || normalizeFieldKey(key) === 'classgrade';
}

export function isSectionListingKey(key: string): boolean {
  const n = normalizeFieldKey(key);
  return n === 'sectionletter' || n === 'section' || n === 'sectionname';
}

export function isAdmissionNoListingKey(key: string): boolean {
  return normalizeFieldKey(key) === 'admissionno';
}

export function isMobileListingKey(key: string): boolean {
  return normalizeFieldKey(key) === 'mobile';
}

export function isNameListingKey(key: string): boolean {
  const n = normalizeFieldKey(key);
  return n === 'fullname' || n === 'studentname';
}

/** Field lookup helper for tests / export alignment. */
export function fieldMap(
  form: DynamicFormDefinition | null | undefined,
): Map<string, DynamicFormField> {
  return new Map(flattenFields(form?.sections).map((f) => [f.key, f]));
}
