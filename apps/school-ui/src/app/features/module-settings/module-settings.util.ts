import { SettingFieldDef, validateField } from '../settings-centre/settings-form.util';

export type SettingKind = 'boolean' | 'number' | 'string' | 'string[]' | 'json';

export const SETTING_KINDS: SettingKind[] = ['boolean', 'number', 'string', 'string[]', 'json'];

export interface SettingRow {
  key: string;
  kind: SettingKind;
  /** boolean, number (null while the box is empty) or the list for `string[]`. */
  value: any;
  /** Text of the box for `string` and `json` rows. */
  text?: string;
  /** Added in this session and not yet saved. */
  isNew?: boolean;
}

export function kindOf(value: unknown): SettingKind {
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return 'number';
  if (Array.isArray(value) && value.every((v) => typeof v === 'string')) return 'string[]';
  if (typeof value === 'string') return 'string';
  return 'json';
}

export function toRows(settings: Record<string, unknown>): SettingRow[] {
  return Object.keys(settings).map((key) => {
    const value = settings[key];
    switch (kindOf(value)) {
      case 'boolean':
        return { key, kind: 'boolean', value };
      case 'number':
        return { key, kind: 'number', value };
      case 'string[]':
        return { key, kind: 'string[]', value };
      case 'string':
        return { key, kind: 'string', value, text: value as string };
      default:
        return { key, kind: 'json', value, text: JSON.stringify(value, null, 2) };
    }
  });
}

export type RowResult = { ok: true; value: unknown } | { ok: false; error: string };

/** The value a row would save, or the reason it cannot be saved. Never throws. */
export function rowResult(row: SettingRow): RowResult {
  switch (row.kind) {
    case 'boolean':
      return { ok: true, value: !!row.value };
    case 'number': {
      if (row.value === null || row.value === undefined || row.value === '') {
        return { ok: false, error: 'Enter a number' };
      }
      const n = Number(row.value);
      return Number.isFinite(n) ? { ok: true, value: n } : { ok: false, error: 'Must be a number' };
    }
    case 'string':
      return { ok: true, value: row.text ?? row.value ?? '' };
    case 'string[]':
      return { ok: true, value: Array.isArray(row.value) ? row.value : [] };
    case 'json':
      try {
        return { ok: true, value: JSON.parse(String(row.text || 'null')) };
      } catch (e: any) {
        return { ok: false, error: `Not valid JSON: ${e?.message || e}` };
      }
  }
}

/** Problems that stop a save, by key: unreadable values, and the catalog rules for typed keys. */
export function rowProblems(
  rows: readonly SettingRow[],
  fields: readonly SettingFieldDef[],
): Record<string, string> {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const out: Record<string, string> = {};
  for (const row of rows) {
    const result = rowResult(row);
    if (!result.ok) {
      out[row.key] = result.error;
      continue;
    }
    const field = byKey.get(row.key);
    if (field) {
      const message = validateField(field, result.value);
      if (message) {
        out[row.key] = message;
      }
    }
  }
  return out;
}

/** The `settings` object to send. Every row is written back, so keys the editor does not know survive. */
export function buildSettings(rows: readonly SettingRow[]): Record<string, unknown> | null {
  const settings: Record<string, unknown> = {};
  for (const row of rows) {
    const result = rowResult(row);
    if (!result.ok) {
      return null;
    }
    settings[row.key] = result.value;
  }
  return settings;
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'undefined';
}

export interface RowDiff {
  changed: string[];
  added: string[];
  removed: string[];
}

/** What saving would change compared with what is stored. A row that cannot be read counts as changed. */
export function diffRows(stored: Record<string, unknown> | null | undefined, rows: readonly SettingRow[]): RowDiff {
  const before = stored ?? {};
  const diff: RowDiff = { changed: [], added: [], removed: [] };
  const seen = new Set<string>();
  for (const row of rows) {
    seen.add(row.key);
    if (!(row.key in before)) {
      diff.added.push(row.key);
      continue;
    }
    const result = rowResult(row);
    if (!result.ok || canonical(result.value) !== canonical(before[row.key])) {
      diff.changed.push(row.key);
    }
  }
  for (const key of Object.keys(before)) {
    if (!seen.has(key)) {
      diff.removed.push(key);
    }
  }
  return diff;
}

export function diffCount(diff: RowDiff): number {
  return diff.changed.length + diff.added.length + diff.removed.length;
}

/** Keys the platform itself keeps in every module document (availability and bookkeeping). */
export const PLATFORM_KEYS: readonly string[] = ['enabled', 'disableMode', 'moduleKey', 'schemaVersion', 'notes'];

export type KeyOrigin = 'typed' | 'platform' | 'custom';

export function keyOrigin(key: string, typedKeys: ReadonlySet<string>): KeyOrigin {
  if (typedKeys.has(key)) return 'typed';
  return PLATFORM_KEYS.includes(key) ? 'platform' : 'custom';
}

export type RowFilter = 'all' | 'typed' | 'custom' | 'changed';

export interface RowFilterInput {
  query: string;
  show: RowFilter;
  fields: readonly SettingFieldDef[];
  /** Keys that differ from what is stored (changed or added). */
  changed: ReadonlySet<string>;
}

function valueText(row: SettingRow): string {
  if (row.kind === 'string[]') return Array.isArray(row.value) ? row.value.join(' ') : '';
  if (row.kind === 'string' || row.kind === 'json') return row.text ?? '';
  return String(row.value ?? '');
}

/** Rows to show: matches key name, catalog label or value text, then the Typed/Custom/Changed filter. */
export function filterRows(rows: readonly SettingRow[], input: RowFilterInput): SettingRow[] {
  const typedKeys = new Set(input.fields.map((f) => f.key));
  const labels = new Map(input.fields.map((f) => [f.key, f.label.toLowerCase()]));
  const q = input.query.trim().toLowerCase();
  return rows.filter((row) => {
    const origin = keyOrigin(row.key, typedKeys);
    if (input.show === 'typed' && origin !== 'typed') return false;
    if (input.show === 'custom' && origin !== 'custom') return false;
    if (input.show === 'changed' && !input.changed.has(row.key)) return false;
    if (!q) return true;
    return (
      row.key.toLowerCase().includes(q) ||
      (labels.get(row.key) ?? '').includes(q) ||
      valueText(row).toLowerCase().includes(q)
    );
  });
}

export function keyCounts(
  rows: readonly SettingRow[],
  fields: readonly SettingFieldDef[],
): { typed: number; platform: number; custom: number } {
  const typedKeys = new Set(fields.map((f) => f.key));
  const counts = { typed: 0, platform: 0, custom: 0 };
  for (const r of rows) {
    counts[keyOrigin(r.key, typedKeys)]++;
  }
  return counts;
}

/** The server words a problem as "<label>: <problem>"; this ties each one back to its key. */
export function mapServerProblems(problems: unknown, fields: readonly SettingFieldDef[]): Record<string, string> {
  const out: Record<string, string> = {};
  if (!Array.isArray(problems)) {
    return out;
  }
  for (const p of problems) {
    const text = String(p);
    const field = fields.find((f) => text.startsWith(`${f.label}: `));
    if (field) {
      out[field.key] = text.slice(field.label.length + 2);
    }
  }
  return out;
}

/** A short, safe-to-show version of a value for the remove confirmation. */
export function describeValue(row: SettingRow): string {
  const result = rowResult(row);
  const value = result.ok ? result.value : row.text;
  const text = typeof value === 'string' ? JSON.stringify(value) : (JSON.stringify(value) ?? String(value));
  return text.length > 120 ? `${text.slice(0, 117)}...` : text;
}

/** A fresh row for a key the person adds. Empty, so nothing is saved until they fill it in. */
export function newRow(key: string, kind: SettingKind = 'string'): SettingRow {
  switch (kind) {
    case 'boolean':
      return { key, kind, value: false, isNew: true };
    case 'number':
      return { key, kind, value: null, isNew: true };
    case 'string[]':
      return { key, kind, value: [], isNew: true };
    case 'json':
      return { key, kind, value: null, text: 'null', isNew: true };
    default:
      return { key, kind: 'string', value: '', text: '', isNew: true };
  }
}

/** Change the type of a row that was added in this session. Saved keys keep the type they have. */
export function retypeRow(row: SettingRow, kind: SettingKind): SettingRow {
  return { ...newRow(row.key, kind), isNew: true };
}

export interface ModuleDeepLink {
  module: string;
  key: string;
}

export function deepLinkOf(params: { get(name: string): string | null }): ModuleDeepLink {
  return { module: (params.get('module') ?? '').trim(), key: (params.get('key') ?? '').trim() };
}

/** The route to the editor for one module (and key), for links from search and area pages. */
export function moduleEditorLink(module: string, key = ''): { path: string; queryParams: Record<string, string> } {
  return { path: '/admin/modules', queryParams: key ? { module, key } : { module } };
}
