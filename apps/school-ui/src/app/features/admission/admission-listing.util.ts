import {
  DynamicFormDefinition,
  DynamicFormField,
} from '../../shared/dynamic-form/dynamic-form.models';
import { flattenFields } from '../../shared/dynamic-form/dynamic-form-validators';
import {
  EffectiveListColumn,
  EffectiveListConfig,
} from '../../shared/list-toolbar/list-config.models';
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
  bloodGroup: 'Blood Group',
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
  effective?: EffectiveListConfig | null,
): ListingColumn[] {
  if (!effective?.columns?.length) {
    return resolveListingColumnsFromFormOnly(form);
  }
  return resolveListingColumnsWithEffective(form, effective);
}

/** Legacy path when list-config API is unavailable. */
export function resolveListingColumnsFromFormOnly(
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

/**
 * D4 bridge: form listColumns / showInListing remain the default source of truth for which
 * FORM fields appear. Effective Columns & Views may also surface an enabled form field that
 * is registered (e.g. Blood Group) even when it is not yet in listColumns — so personalize
 * toggles work without a Form Settings round-trip. System ENTITY columns come from registry.
 */
export function resolveListingColumnsWithEffective(
  form: DynamicFormDefinition | null | undefined,
  effective: EffectiveListConfig,
): ListingColumn[] {
  const fields = flattenFields(form?.sections);
  const labelByKey = new Map(fields.map((f) => [f.key, String(f.label || f.key)]));
  const enabledFormNorm = new Map(
    fields
      .filter((f) => f.enabled !== false && f.key)
      .map((f) => [normalizeFieldKey(f.key), f.key] as const),
  );
  const formMetaKeys = resolveMetaListColumnKeys(form);
  const formMetaNorm = new Map(formMetaKeys.map((k) => [normalizeFieldKey(k), k]));

  const ordered = [...(effective.columns || [])].sort(
    (a, b) => (a.sequence ?? 0) - (b.sequence ?? 0),
  );
  const registryNorm = new Set(
    ordered.flatMap((c) => {
      const keys = [c.key, c.formFieldKey || ''].filter(Boolean);
      return keys.map((k) => normalizeFieldKey(String(k)));
    }),
  );

  const out: ListingColumn[] = [];
  const seenNorm = new Set<string>();

  for (const col of ordered) {
    if (!col?.key) continue;
    const source = String(col.source || '').toUpperCase();
    const kind = columnKindFromEffective(col);
    const isForm = source === 'FORM' || kind === 'meta';

    if (isForm) {
      const formKey =
        formMetaNorm.get(normalizeFieldKey(col.key)) ||
        formMetaNorm.get(normalizeFieldKey(col.formFieldKey || '')) ||
        enabledFormNorm.get(normalizeFieldKey(col.key)) ||
        enabledFormNorm.get(normalizeFieldKey(col.formFieldKey || '')) ||
        null;
      if (!formKey) {
        continue;
      }
      if (!col.mandatory && col.visible === false) {
        continue;
      }
      const n = normalizeFieldKey(formKey);
      if (seenNorm.has(n)) continue;
      seenNorm.add(n);
      out.push({
        key: formKey,
        label: String(col.label || columnLabel(formKey, labelByKey.get(formKey))),
        kind: 'meta',
        sortable: col.sortable === true || isSortableMetaKey(formKey),
      });
      continue;
    }

    // ENTITY / system columns
    if (!col.mandatory && col.visible === false) {
      continue;
    }
    const n = normalizeFieldKey(col.key);
    if (seenNorm.has(n)) continue;
    seenNorm.add(n);
    out.push({
      key: col.key,
      label: String(col.label || columnLabel(col.key)),
      kind,
      sortable: col.sortable === true,
    });
  }

  // Forward-compat: form meta keys unknown to the registry still render (form is SoT).
  // Keys present in the registry but hidden by effective config stay hidden (D4 override).
  for (const key of formMetaKeys) {
    const n = normalizeFieldKey(key);
    if (seenNorm.has(n) || registryNorm.has(n)) continue;
    seenNorm.add(n);
    out.push({
      key,
      label: columnLabel(key, labelByKey.get(key)),
      kind: 'meta',
      sortable: isSortableMetaKey(key),
    });
  }

  // Ensure mandatory system columns exist even if registry was trimmed.
  for (const sys of SYSTEM_LIST_COLUMNS) {
    const n = normalizeFieldKey(sys.key);
    if (seenNorm.has(n)) continue;
    seenNorm.add(n);
    out.push({ ...sys });
  }

  return out;
}

function columnKindFromEffective(col: EffectiveListColumn): ListingColumnKind {
  const kind = String(col.kind || '').toLowerCase();
  if (kind === 'status' || kind === 'step' || kind === 'updatedat') {
    return kind === 'updatedat' ? 'updatedAt' : (kind as ListingColumnKind);
  }
  if (col.key === 'status') return 'status';
  if (col.key === 'step') return 'step';
  if (col.key === 'updatedAt') return 'updatedAt';
  return 'meta';
}

export type ListRowActionKey = 'open' | 'edit' | 'print' | 'download';

export type VisibleRowActions = Record<ListRowActionKey, boolean>;

const DEFAULT_ROW_ACTIONS: VisibleRowActions = {
  open: true,
  edit: true,
  print: true,
  download: true,
};

const SENSITIVE_META_KEYS = new Set(['mobile', 'aadhaar', 'aadhar', 'email', 'phone']);

/**
 * Phase 5 — row actions from effective config. Permissions always win: Edit needs manage
 * admissions; missing action entries default to visible.
 */
export function resolveVisibleRowActions(
  effective: EffectiveListConfig | null | undefined,
  opts: { canManageAdmissions: boolean },
): VisibleRowActions {
  const out: VisibleRowActions = { ...DEFAULT_ROW_ACTIONS };
  const actions = effective?.actions;
  if (Array.isArray(actions)) {
    for (const row of actions) {
      const key = String((row as { key?: unknown })?.key || '')
        .trim()
        .toLowerCase() as ListRowActionKey;
      if (!(key in out)) continue;
      const visible = (row as { visible?: unknown }).visible;
      if (visible === false) {
        out[key] = false;
      }
    }
  }
  if (!opts.canManageAdmissions) {
    out.edit = false;
  }
  return out;
}

/** Status toolbar filter — hidden when effective filters mark status visible=false. */
export function resolveStatusFilterVisible(
  effective: EffectiveListConfig | null | undefined,
): boolean {
  const filters = effective?.filters;
  if (!Array.isArray(filters) || !filters.length) {
    return true;
  }
  const status = filters.find(
    (f) => String((f as { key?: unknown })?.key || '').toLowerCase() === 'status',
  );
  if (!status) {
    return true;
  }
  return (status as { visible?: unknown }).visible !== false;
}

/** Optional default status value from effective filters. */
export function resolveStatusFilterDefault(
  effective: EffectiveListConfig | null | undefined,
): string {
  const filters = effective?.filters;
  if (!Array.isArray(filters)) {
    return '';
  }
  const status = filters.find(
    (f) => String((f as { key?: unknown })?.key || '').toLowerCase() === 'status',
  ) as { default?: unknown } | undefined;
  const raw = status?.default;
  return raw == null ? '' : String(raw).trim();
}

/**
 * D7 export ≠ hide: register columns use form listColumns (SoT), not effective UI visibility.
 * Sensitive meta keys are omitted unless {@code includeSensitive}. Labels prefer registry overrides.
 */
export function resolveRegisterColumnDefs(
  form: DynamicFormDefinition | null | undefined,
  effective?: EffectiveListConfig | null,
  opts: { includeSensitive?: boolean } = {},
): Array<{ key: string; label: string }> {
  const fields = flattenFields(form?.sections);
  const labelByKey = new Map(fields.map((f) => [f.key, String(f.label || f.key)]));
  const includeSensitive = opts.includeSensitive !== false;
  const registryLabel = new Map<string, string>();
  for (const col of effective?.columns || []) {
    if (col?.key && col.label) {
      registryLabel.set(normalizeFieldKey(col.key), String(col.label));
      if (col.formFieldKey) {
        registryLabel.set(normalizeFieldKey(col.formFieldKey), String(col.label));
      }
    }
  }

  const meta = resolveMetaListColumnKeys(form)
    .filter((key) => {
      if (includeSensitive) return true;
      const field = fields.find((f) => f.key === key);
      if (field && (field as { sensitive?: boolean }).sensitive === true) {
        return false;
      }
      return !SENSITIVE_META_KEYS.has(normalizeFieldKey(key));
    })
    .map((key) => ({
      key,
      label:
        registryLabel.get(normalizeFieldKey(key)) ||
        columnLabel(key, labelByKey.get(key)),
    }));

  return [
    ...meta,
    { key: 'status', label: 'Status' },
    { key: 'createdAt', label: 'Applied On' },
  ];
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
