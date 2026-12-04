import {
  ANSWER_PREFIX,
  CustomFieldDef,
  CustomFieldValue,
  displayValue,
  isBlank,
  isMasked,
  isSensitive,
} from '../custom-fields/custom-field.util';

export interface CustomFieldRow {
  key: string;
  label: string;
  value: string;
  masked: boolean;
  sensitive: boolean;
}

export function isCustomAnswerKey(key: string): boolean {
  return key.startsWith(ANSWER_PREFIX);
}

function fallbackLabel(key: string): string {
  const text = key
    .slice(ANSWER_PREFIX.length)
    .replace(/[_-]+/g, ' ')
    .trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : key;
}

/**
 * Rows for the custom fields on Student 360. Values arrive from the server already masked for the
 * caller; this never unmasks. Fields with a value but no active definition (archived, or the
 * definition list failed to load) still show with a readable label so nothing is hidden.
 */
export function customFieldRows(
  defs: CustomFieldDef[],
  answers: Record<string, unknown> | null | undefined,
): CustomFieldRow[] {
  const source = answers ?? {};
  const rows: CustomFieldRow[] = [];
  const seen = new Set<string>();
  const ordered = [...defs].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  for (const def of ordered) {
    const answerKey = `${ANSWER_PREFIX}${def.key}`;
    seen.add(answerKey);
    const raw = source[answerKey] as CustomFieldValue;
    if (isBlank(raw)) continue;
    rows.push({
      key: def.key,
      label: def.label,
      value: displayValue(def, raw),
      masked: isMasked(raw),
      sensitive: isSensitive(def),
    });
  }

  for (const [answerKey, raw] of Object.entries(source)) {
    if (!isCustomAnswerKey(answerKey) || seen.has(answerKey)) continue;
    if (raw === null || raw === undefined || raw === '') continue;
    if (typeof raw === 'object' && !Array.isArray(raw)) continue;
    const value = Array.isArray(raw) ? raw.join(', ') : typeof raw === 'boolean' ? (raw ? 'Yes' : 'No') : String(raw);
    if (!value.trim()) continue;
    rows.push({
      key: answerKey.slice(ANSWER_PREFIX.length),
      label: fallbackLabel(answerKey),
      value,
      masked: isMasked(raw),
      sensitive: isMasked(raw),
    });
  }
  return rows;
}
