/**
 * Client-side conditional visibility for the Dynamic Form Engine (AM-3).
 * Aligns with custom-field visibleWhenKey / visibleWhenValues.
 * Pure evaluation — never calls rule-engine-service.
 */

import {
  ConditionalVisibilityRule,
  DynamicAnswers,
  DynamicFormDefinition,
  DynamicFormField,
  DynamicFormSection,
  DynamicFormValue,
  fieldIsEnabled,
} from './dynamic-form.models';

/** Normalize comparable values the same way custom-field FE/BE do. */
export function comparableVisibilityValue(value: unknown): string {
  const s = String(value ?? '')
    .trim()
    .toLowerCase();
  if (s === 'yes') return 'true';
  if (s === 'no') return 'false';
  return s;
}

export function normalizeVisibilityValues(raw: unknown): string[] {
  if (raw == null) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((v) => String(v ?? '').trim())
      .filter((v) => v.length > 0);
  }
  return String(raw)
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v.length > 0);
}

/** Parse one form-level conditionalVisibility entry (additive aliases supported). */
export function parseConditionalVisibilityRule(raw: unknown): ConditionalVisibilityRule | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const fieldKey = String(row['fieldKey'] ?? row['targetKey'] ?? row['key'] ?? '').trim();
  const visibleWhenKey = String(
    row['visibleWhenKey'] ?? row['whenKey'] ?? row['dependsOn'] ?? '',
  ).trim();
  const visibleWhenValues = normalizeVisibilityValues(
    row['visibleWhenValues'] ?? row['whenValues'] ?? row['values'],
  );
  if (!fieldKey || !visibleWhenKey || !visibleWhenValues.length) return null;
  return { fieldKey, visibleWhenKey, visibleWhenValues };
}

export function parseConditionalVisibilityRules(raw: unknown): ConditionalVisibilityRule[] {
  if (!Array.isArray(raw)) return [];
  const out: ConditionalVisibilityRule[] = [];
  for (const item of raw) {
    const rule = parseConditionalVisibilityRule(item);
    if (rule) out.push(rule);
  }
  return out;
}

/**
 * Whether answers satisfy a show-when predicate.
 * Empty whenKey or whenValues → always true (no condition).
 */
export function conditionMatches(
  visibleWhenKey: string | null | undefined,
  visibleWhenValues: string[] | null | undefined,
  answers: DynamicAnswers | Record<string, DynamicFormValue> | null | undefined,
): boolean {
  const key = String(visibleWhenKey || '').trim();
  const wanted = visibleWhenValues ?? [];
  if (!key || !wanted.length) return true;

  const current = answers?.[key];
  if (current === null || current === undefined || current === '') return false;

  const actual = (Array.isArray(current) ? current : [current]).map(comparableVisibilityValue);
  return wanted.some((v) => actual.includes(comparableVisibilityValue(v)));
}

/** Resolve effective show-when for a field: per-field wins; else form-level rule for that key. */
export function resolveFieldVisibilityRule(
  field: DynamicFormField,
  formRules: ConditionalVisibilityRule[] | null | undefined = [],
): { visibleWhenKey: string | null; visibleWhenValues: string[] } {
  const fieldKey = String(field?.key || '').trim();
  const fromFieldKey = String(field?.visibleWhenKey || '').trim();
  const fromFieldValues = normalizeVisibilityValues(field?.visibleWhenValues);
  if (fromFieldKey && fromFieldValues.length) {
    return { visibleWhenKey: fromFieldKey, visibleWhenValues: fromFieldValues };
  }

  const match = (formRules ?? []).find((r) => r.fieldKey === fieldKey);
  if (match) {
    return {
      visibleWhenKey: match.visibleWhenKey,
      visibleWhenValues: [...match.visibleWhenValues],
    };
  }
  return { visibleWhenKey: null, visibleWhenValues: [] };
}

/**
 * Field is visible when enabled AND its show-when condition (if any) matches.
 * Disabled (enabled === false) fields are never visible.
 */
export function isFieldVisible(
  field: DynamicFormField,
  answers: DynamicAnswers | Record<string, DynamicFormValue> | null | undefined,
  formRules: ConditionalVisibilityRule[] | null | undefined = [],
): boolean {
  if (!field?.key || !fieldIsEnabled(field)) return false;
  const rule = resolveFieldVisibilityRule(field, formRules);
  return conditionMatches(rule.visibleWhenKey, rule.visibleWhenValues, answers);
}

export function visibleFieldsInSection(
  section: DynamicFormSection | null | undefined,
  answers: DynamicAnswers | Record<string, DynamicFormValue> | null | undefined,
  formRules: ConditionalVisibilityRule[] | null | undefined = [],
): DynamicFormField[] {
  return (section?.fields ?? []).filter((f) => isFieldVisible(f, answers, formRules));
}

/** Sections that still have at least one visible field after conditionals. */
export function visibleSections(
  sections: DynamicFormSection[] | null | undefined,
  answers: DynamicAnswers | Record<string, DynamicFormValue> | null | undefined,
  formRules: ConditionalVisibilityRule[] | null | undefined = [],
): DynamicFormSection[] {
  return (sections ?? []).filter((s) => visibleFieldsInSection(s, answers, formRules).length > 0);
}

export function formVisibilityRules(
  definition: DynamicFormDefinition | null | undefined,
): ConditionalVisibilityRule[] {
  return parseConditionalVisibilityRules(definition?.conditionalVisibility);
}

/** Flatten keys of sibling fields for show-when editors (exclude self). */
export function otherFieldKeys(
  sections: DynamicFormSection[] | null | undefined,
  selfKey?: string | null,
): string[] {
  const self = String(selfKey || '').trim();
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const section of sections ?? []) {
    for (const field of section.fields ?? []) {
      const key = String(field?.key || '').trim();
      if (!key || key === self || seen.has(key)) continue;
      seen.add(key);
      keys.push(key);
    }
  }
  return keys;
}
