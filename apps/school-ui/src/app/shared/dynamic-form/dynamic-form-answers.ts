import {
  DynamicAnswers,
  DynamicFormDefinition,
  DynamicFormField,
  DynamicFormValue,
  fieldIsEnabled,
} from './dynamic-form.models';
import { emptyValueForType } from './field-type-registry';
import { flattenFields, isBlank } from './dynamic-form-validators';

/** Build a blank answer bag for the given fields (enabled only). */
export function blankAnswers(fields: DynamicFormField[]): DynamicAnswers {
  const answers: DynamicAnswers = {};
  for (const field of fields) {
    if (!field?.key || !fieldIsEnabled(field)) continue;
    answers[field.key] = emptyValueForType(field.type);
  }
  return answers;
}

export function blankAnswersFromDefinition(def: DynamicFormDefinition | null | undefined): DynamicAnswers {
  return blankAnswers(flattenFields(def?.sections));
}

/** Merge stored answers onto defaults without dropping unknown keys already present. */
export function mergeAnswers(
  fields: DynamicFormField[],
  stored: Record<string, unknown> | null | undefined,
): DynamicAnswers {
  const base = blankAnswers(fields);
  if (!stored) return base;
  for (const [key, raw] of Object.entries(stored)) {
    base[key] = coerceAnswer(raw);
  }
  return base;
}

export function coerceAnswer(raw: unknown): DynamicFormValue {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'boolean' || typeof raw === 'number') return raw;
  if (Array.isArray(raw)) return raw.map((v) => String(v));
  return String(raw);
}

/** Strip blank / disabled values before submit (hybrid answers JSONB). */
export function compactAnswers(
  fields: DynamicFormField[],
  answers: DynamicAnswers,
): Record<string, DynamicFormValue> {
  const enabled = new Set(fields.filter((f) => f?.key && fieldIsEnabled(f)).map((f) => f.key));
  const out: Record<string, DynamicFormValue> = {};
  for (const [key, value] of Object.entries(answers)) {
    if (enabled.size && !enabled.has(key)) continue;
    if (typeof value === 'boolean') {
      out[key] = value;
      continue;
    }
    if (isBlank(value)) continue;
    out[key] = value;
  }
  return out;
}

export function readAnswer(answers: DynamicAnswers, key: string): DynamicFormValue {
  return answers[key];
}

export function writeAnswer(answers: DynamicAnswers, key: string, value: DynamicFormValue): DynamicAnswers {
  return { ...answers, [key]: value };
}
