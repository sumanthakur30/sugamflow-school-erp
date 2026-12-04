export type SettingFieldType = 'BOOLEAN' | 'NUMBER' | 'TEXT' | 'CHOICE' | 'LIST';

export interface SettingFieldDef {
  moduleKey: string;
  key: string;
  label: string;
  type: SettingFieldType;
  description?: string;
  group?: string;
  defaultValue?: unknown;
  min?: number;
  max?: number;
  maxLength?: number;
  pattern?: string;
  options?: string[];
}

export type SettingValues = Record<string, unknown>;

export function currentValue(field: SettingFieldDef, stored: SettingValues | null | undefined): unknown {
  const v = stored?.[field.key];
  return v === undefined || v === null ? field.defaultValue : v;
}

/** Same rules as the server, so people see the problem before saving. Empty string means valid. */
export function validateField(field: SettingFieldDef, value: unknown): string {
  if (value === null || value === undefined) {
    return 'A value is required';
  }
  switch (field.type) {
    case 'BOOLEAN':
      return typeof value === 'boolean' ? '' : 'Must be on or off';
    case 'NUMBER': {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        return 'Must be a number';
      }
      if (field.options) {
        return Number.isInteger(value) && field.options.includes(String(value))
          ? ''
          : `Must be one of ${field.options.join(', ')}`;
      }
      if (field.min !== undefined && value < field.min) {
        return `Must be at least ${field.min}`;
      }
      if (field.max !== undefined && value > field.max) {
        return `Must be at most ${field.max}`;
      }
      return '';
    }
    case 'TEXT': {
      if (typeof value !== 'string') {
        return 'Must be text';
      }
      if (field.maxLength !== undefined && value.length > field.maxLength) {
        return `Must be at most ${field.maxLength} characters`;
      }
      if (field.pattern && !new RegExp(`^(?:${field.pattern})$`).test(value)) {
        return 'Has an invalid format';
      }
      return '';
    }
    case 'CHOICE':
      return typeof value === 'string' && !!field.options?.includes(value)
        ? ''
        : `Must be one of ${(field.options ?? []).join(', ')}`;
    case 'LIST':
      return Array.isArray(value) && value.every((v) => typeof v === 'string')
        ? ''
        : 'Must be a list of text values';
    default:
      return '';
  }
}

export function validateAll(fields: SettingFieldDef[], values: SettingValues): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    if (!(field.key in values)) {
      continue;
    }
    const message = validateField(field, values[field.key]);
    if (message) {
      errors[field.key] = message;
    }
  }
  return errors;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((x) => b.includes(x)) && b.every((x) => a.includes(x));
  }
  return a === b;
}

/** Typed keys whose edited value differs from what was stored (or from the default when nothing was stored). */
export function changedKeys(
  fields: SettingFieldDef[],
  stored: SettingValues | null | undefined,
  edited: SettingValues,
): string[] {
  return fields
    .filter((f) => f.key in edited && !sameValue(edited[f.key], currentValue(f, stored)))
    .map((f) => f.key);
}

/**
 * Full document to save: every stored key stays as it was (form keys, templates, anything the form
 * does not know), and only the edited typed keys are overwritten.
 */
export function buildSettingsPayload(
  fields: SettingFieldDef[],
  stored: SettingValues | null | undefined,
  edited: SettingValues,
): SettingValues {
  const out: SettingValues = { ...(stored ?? {}) };
  for (const key of changedKeys(fields, stored, edited)) {
    out[key] = edited[key];
  }
  return out;
}

export function resetToDefaults(fields: SettingFieldDef[]): SettingValues {
  const out: SettingValues = {};
  for (const f of fields) {
    if (f.defaultValue !== undefined) {
      out[f.key] = Array.isArray(f.defaultValue) ? [...f.defaultValue] : f.defaultValue;
    }
  }
  return out;
}

export function groupFields(fields: SettingFieldDef[]): { group: string; fields: SettingFieldDef[] }[] {
  const order: string[] = [];
  const map = new Map<string, SettingFieldDef[]>();
  for (const f of fields) {
    const g = f.group || 'General';
    if (!map.has(g)) {
      map.set(g, []);
      order.push(g);
    }
    map.get(g)!.push(f);
  }
  return order.map((group) => ({ group, fields: map.get(group)! }));
}

export function listToText(value: unknown): string {
  return Array.isArray(value) ? value.join(', ') : '';
}

export function textToList(text: string): string[] {
  return text
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Human wording for a stored value, used by the summary and history views. */
export function describeValue(field: SettingFieldDef, value: unknown): string {
  if (value === undefined || value === null || value === '') {
    return 'Not set';
  }
  if (field.type === 'BOOLEAN') {
    return value ? 'On' : 'Off';
  }
  if (field.type === 'LIST') {
    return Array.isArray(value) && value.length ? value.join(', ') : 'None';
  }
  return String(value);
}

export interface FieldDiff {
  key: string;
  label: string;
  before: string;
  after: string;
}

/** Field-by-field difference between two stored documents, for the history drawer. */
export function diffSettings(
  fields: SettingFieldDef[],
  before: SettingValues | null | undefined,
  after: SettingValues | null | undefined,
): FieldDiff[] {
  const out: FieldDiff[] = [];
  for (const f of fields) {
    const b = before?.[f.key];
    const a = after?.[f.key];
    if (!sameValue(a, b)) {
      out.push({ key: f.key, label: f.label, before: describeValue(f, b), after: describeValue(f, a) });
    }
  }
  return out;
}

/** Audit timestamps are shown in Indian Standard Time, whatever the browser's zone. */
export function formatIst(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    return String(value);
  }
  const text = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
  return `${text} IST`;
}
