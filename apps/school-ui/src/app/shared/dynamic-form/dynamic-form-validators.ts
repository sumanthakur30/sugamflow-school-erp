import {
  ConditionalVisibilityRule,
  DynamicFormField,
  DynamicFormValue,
  fieldIsEnabled,
  fieldIsMandatory,
} from './dynamic-form.models';
import { getFieldTypeMeta } from './field-type-registry';
import { isFieldVisible } from './dynamic-form-visibility';

/** Mirrors school-common CustomFieldValidator phone / email patterns. */
const PHONE = /^[0-9+()\-\s]{7,20}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const COLOR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function isBlank(value: DynamicFormValue): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'boolean') return false;
  if (Array.isArray(value)) return value.length === 0;
  return String(value).trim() === '';
}

/**
 * FE validator parity for FormBuilder FIELD_TYPES.
 * Returns an empty string when valid; otherwise a human-readable message.
 */
export function validateFieldValue(field: DynamicFormField, value: DynamicFormValue): string {
  if (!fieldIsEnabled(field)) return '';

  const label = field.label || field.key || 'Field';
  const type = String(field.type || 'TEXTBOX')
    .trim()
    .toUpperCase()
    .replace(/-/g, '_');
  const mandatory = fieldIsMandatory(field);

  if (type === 'CHECKBOX') {
    if (mandatory && !value) return `${label} is required`;
    return '';
  }

  if (type === 'IMAGE' || type === 'SIGNATURE') {
    const preview = value == null ? '' : String(value).trim();
    if (mandatory && !preview.startsWith('data:image/') && !preview) {
      return `${label} is required`;
    }
    return '';
  }

  if (type === 'ATTACHMENT') {
    if (mandatory && isBlank(value)) return `${label} is required`;
    return '';
  }

  if (type === 'MULTI_SELECT') {
    if (isBlank(value)) return mandatory ? `${label} is required` : '';
    if (!Array.isArray(value)) return `${label} must be a list of options`;
    const options = field.options ?? [];
    if (options.length) {
      for (const item of value) {
        if (!options.includes(String(item))) {
          return `${label} has an option that is not listed`;
        }
      }
    }
    return '';
  }

  if (isBlank(value)) {
    return mandatory ? `${label} is required` : '';
  }

  const text = Array.isArray(value) ? '' : String(value).trim();

  switch (type) {
    case 'EMAIL':
      return EMAIL.test(text) ? '' : 'Enter a valid email address';
    case 'PHONE': {
      if (!PHONE.test(text)) return `${label} must be a valid phone number`;
      // Admission desk historically required ≥10 digits for mobile-ish keys.
      if (looksLikeMobileKey(field.key)) {
        const digits = text.replace(/\D/g, '');
        if (digits.length < 10) return 'Enter a valid 10-digit mobile number';
      }
      return '';
    }
    case 'NUMBER':
    case 'CURRENCY': {
      const n = typeof value === 'number' ? value : Number(text);
      if (text === '' || Number.isNaN(n)) return `${label} must be a number`;
      if (field.minValue != null && n < field.minValue) {
        return `${label} must be at least ${field.minValue}`;
      }
      if (field.maxValue != null && n > field.maxValue) {
        return `${label} must be at most ${field.maxValue}`;
      }
      return '';
    }
    case 'DATE': {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return `${label} must be a date (yyyy-MM-dd)`;
      const d = new Date(`${text}T00:00:00Z`);
      if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== text) {
        return `${label} must be a valid date`;
      }
      return '';
    }
    case 'TIME':
      return TIME.test(text) ? '' : `${label} must be a time (HH:mm)`;
    case 'DROPDOWN':
    case 'RADIO': {
      const options = field.options ?? [];
      if (options.length && !options.includes(text)) {
        return `${label} must be one of the listed options`;
      }
      return '';
    }
    case 'COLOR_PICKER':
      return COLOR.test(text) ? '' : `${label} must be a color (#RGB or #RRGGBB)`;
    case 'TEXTBOX':
    case 'TEXTAREA':
    case 'QR':
    case 'BARCODE':
    case 'LOCATION': {
      const max = field.maxLength;
      if (max != null && text.length > max) {
        return `${label} must be at most ${max} characters`;
      }
      if (field.pattern) {
        try {
          if (!new RegExp(`^(?:${field.pattern})$`).test(text)) {
            return `${label} does not match the expected format`;
          }
        } catch {
          return '';
        }
      }
      // Government ID heuristics used on admission desk (stable keys).
      if (field.key === 'aadhaar' || field.key === 'aadhaarNumber') {
        const digits = text.replace(/\D/g, '');
        if (digits && digits.length !== 12) return 'Aadhaar must be exactly 12 digits';
      }
      return '';
    }
    default: {
      // Unknown / future types: mandatory-only.
      return '';
    }
  }
}

export interface ValidateAnswersOptions {
  /** Form-level conditionalVisibility rules (AM-3). */
  formRules?: ConditionalVisibilityRule[] | null;
  /** When true (default), skip fields hidden by show-when / enabled flags. */
  respectVisibility?: boolean;
}

export function validateAnswers(
  fields: DynamicFormField[],
  answers: Record<string, DynamicFormValue>,
  options: ValidateAnswersOptions = {},
): Record<string, string> {
  const respectVisibility = options.respectVisibility !== false;
  const formRules = options.formRules ?? [];
  const errors: Record<string, string> = {};
  for (const field of fields) {
    if (!field?.key) continue;
    if (respectVisibility) {
      if (!isFieldVisible(field, answers, formRules)) continue;
    } else if (!fieldIsEnabled(field)) {
      continue;
    }
    const message = validateFieldValue(field, answers[field.key]);
    if (message) errors[field.key] = message;
  }
  return errors;
}

export function answersAreValid(
  fields: DynamicFormField[],
  answers: Record<string, DynamicFormValue>,
  options?: ValidateAnswersOptions,
): boolean {
  return Object.keys(validateAnswers(fields, answers, options)).length === 0;
}

export function looksLikeMobileKey(key: string | null | undefined): boolean {
  const k = String(key || '').toLowerCase();
  return k === 'mobile' || k === 'guardianmobile' || k.includes('mobile') || k.includes('phone');
}

/** Flatten enabled fields from a form definition's sections. */
export function flattenFields(
  sections: { fields?: DynamicFormField[] }[] | null | undefined,
): DynamicFormField[] {
  if (!sections?.length) return [];
  const out: DynamicFormField[] = [];
  for (const section of sections) {
    for (const field of section.fields ?? []) {
      if (field?.key) out.push(field);
    }
  }
  return out;
}

export function knownFieldType(type: string): boolean {
  return !!getFieldTypeMeta(type);
}
