/** Helpers for Institution → Terminology & Labels panel (TERM-3). */

export interface TerminologyDetail {
  institutionMode?: string;
  keys?: string[];
  defaults?: Record<string, string>;
  overrides?: Record<string, string>;
  pluralOverrides?: Record<string, string>;
  labels?: Record<string, string>;
  plurals?: Record<string, string>;
}

export interface TerminologyRow {
  key: string;
  singular: string;
  plural: string;
  defaultSingular: string;
}

const FALLBACK_KEYS = [
  'class',
  'section',
  'subject',
  'rollNo',
  'classTeacher',
  'parent',
  'term',
  'reportCard',
  'transferCertificate',
  'academicStructure',
  'staff',
  'exams',
  'student',
  'admissionNo',
];

export function humanizeTerminologyKey(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/No$/, 'No.')
    .trim();
}

export function defaultPlural(singular: string): string {
  const s = String(singular || '').trim();
  if (!s) return '';
  const lower = s.toLowerCase();
  if (
    lower.endsWith('ss') ||
    lower.endsWith('x') ||
    lower.endsWith('z') ||
    lower.endsWith('ch') ||
    lower.endsWith('sh')
  ) {
    return s + 'es';
  }
  if (lower.endsWith('s')) {
    return s;
  }
  if (lower.endsWith('y') && s.length > 1 && !'aeiou'.includes(s.charAt(s.length - 2).toLowerCase())) {
    return s.slice(0, -1) + 'ies';
  }
  if (lower.endsWith('.') || lower.includes('/')) {
    return s;
  }
  return s + 's';
}

export function rowsFromDetail(detail: TerminologyDetail | null | undefined): TerminologyRow[] {
  const keys = Array.isArray(detail?.keys) && detail!.keys!.length ? detail!.keys! : FALLBACK_KEYS;
  const defaults = detail?.defaults || {};
  const labels = detail?.labels || {};
  const plurals = detail?.plurals || {};
  const pluralOverrides = detail?.pluralOverrides || {};
  return keys.map((key) => {
    const defaultSingular = String(defaults[key] || labels[key] || humanizeTerminologyKey(key));
    const singular = String(labels[key] ?? defaults[key] ?? defaultSingular);
    const derivedPlural = defaultPlural(singular || defaultSingular);
    const plural = String(
      pluralOverrides[key] ?? plurals[key] ?? derivedPlural,
    );
    return {
      key,
      singular,
      plural,
      defaultSingular,
    };
  });
}

/** Sparse overrides: only keys that differ from mode defaults / derived plurals. */
export function buildTerminologySaveBody(rows: TerminologyRow[]): {
  overrides: Record<string, string>;
  plurals: Record<string, string>;
} {
  const overrides: Record<string, string> = {};
  const plurals: Record<string, string> = {};
  for (const row of rows) {
    const singular = String(row.singular || '').trim();
    const plural = String(row.plural || '').trim();
    if (singular && singular !== String(row.defaultSingular || '').trim()) {
      overrides[row.key] = singular;
    }
    const effectiveSingular = singular || row.defaultSingular;
    if (plural && plural !== defaultPlural(effectiveSingular)) {
      plurals[row.key] = plural;
    }
  }
  return { overrides, plurals };
}
