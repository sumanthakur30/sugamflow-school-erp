export type CustomFieldType =
  | 'TEXT'
  | 'LONG_TEXT'
  | 'NUMBER'
  | 'DECIMAL'
  | 'DATE'
  | 'PHONE'
  | 'EMAIL'
  | 'DROPDOWN'
  | 'MULTI_SELECT'
  | 'YES_NO'
  | 'AADHAAR'
  | 'PEN'
  | 'APAAR'
  | 'SAMAGRA_ID';

export const CUSTOM_FIELD_TYPES: { type: CustomFieldType; label: string; hint: string }[] = [
  { type: 'TEXT', label: 'Short text', hint: 'Up to 255 characters' },
  { type: 'LONG_TEXT', label: 'Long text', hint: 'Up to 2000 characters' },
  { type: 'NUMBER', label: 'Whole number', hint: 'Optional minimum and maximum' },
  { type: 'DECIMAL', label: 'Decimal number', hint: 'Optional minimum and maximum' },
  { type: 'DATE', label: 'Date', hint: 'yyyy-mm-dd' },
  { type: 'PHONE', label: 'Phone', hint: '7 to 20 digits' },
  { type: 'EMAIL', label: 'Email', hint: 'Valid email address' },
  { type: 'DROPDOWN', label: 'Dropdown', hint: 'Pick one option' },
  { type: 'MULTI_SELECT', label: 'Multi select', hint: 'Pick several options' },
  { type: 'YES_NO', label: 'Yes / No', hint: 'Single choice' },
  { type: 'AADHAAR', label: 'Aadhaar number', hint: '12 digits, masked by default' },
  { type: 'PEN', label: 'PEN', hint: '11 digits, masked by default' },
  { type: 'APAAR', label: 'APAAR ID', hint: '12 digits, masked by default' },
  { type: 'SAMAGRA_ID', label: 'Samagra ID', hint: '8 or 9 digits, masked by default' },
];

export interface CustomFieldDef {
  key: string;
  label: string;
  type: CustomFieldType;
  required?: boolean;
  options?: string[];
  sensitive?: boolean;
  requireConsent?: boolean;
  auditAccess?: boolean;
  viewRoles?: string[];
  editRoles?: string[];
  visibleWhenKey?: string | null;
  visibleWhenValues?: string[];
  minValue?: number | null;
  maxValue?: number | null;
  maxLength?: number | null;
  pattern?: string | null;
  helpText?: string | null;
  sortOrder?: number;
  status?: string;
}

export type CustomFieldValue = string | number | boolean | string[] | null | undefined;

export const ANSWER_PREFIX = 'cf_';
export const MASK = '********';

const GOVERNMENT_IDS: CustomFieldType[] = ['AADHAAR', 'PEN', 'APAAR', 'SAMAGRA_ID'];

export function isGovernmentId(type: CustomFieldType): boolean {
  return GOVERNMENT_IDS.includes(type);
}

export function hasOptions(type: CustomFieldType): boolean {
  return type === 'DROPDOWN' || type === 'MULTI_SELECT';
}

export function isSensitive(def: CustomFieldDef): boolean {
  return def.sensitive ?? isGovernmentId(def.type);
}

export function isMasked(value: unknown): boolean {
  return typeof value === 'string' && value.startsWith(MASK);
}

function comparable(value: unknown): string {
  const s = String(value ?? '').trim().toLowerCase();
  if (s === 'yes') return 'true';
  if (s === 'no') return 'false';
  return s;
}

export function isVisible(def: CustomFieldDef, values: Record<string, CustomFieldValue>): boolean {
  const key = def.visibleWhenKey;
  const wanted = def.visibleWhenValues ?? [];
  if (!key || !wanted.length) return true;
  const current = values[key];
  if (current === null || current === undefined || current === '') return false;
  const actual = (Array.isArray(current) ? current : [current]).map(comparable);
  return wanted.some((v) => actual.includes(comparable(v)));
}

export function isBlank(value: CustomFieldValue): boolean {
  if (value === null || value === undefined) return true;
  if (Array.isArray(value)) return value.length === 0;
  return String(value).trim() === '';
}

function digitsError(label: string, value: string, min: number, max: number, what: string): string {
  const digits = value.replace(/[\s-]/g, '');
  return new RegExp(`^\\d{${min},${max}}$`).test(digits) ? '' : `${label} must be ${what}.`;
}

/** Mirrors the server validator so the form can show errors inline. The server stays the authority. */
export function validateCustomValue(def: CustomFieldDef, value: CustomFieldValue): string {
  if (isBlank(value)) {
    return def.required ? `${def.label} is required.` : '';
  }
  const label = def.label;
  const text = Array.isArray(value) ? '' : String(value).trim();
  switch (def.type) {
    case 'TEXT':
    case 'LONG_TEXT': {
      const max = def.maxLength ?? (def.type === 'TEXT' ? 255 : 2000);
      if (text.length > max) return `${label} must be at most ${max} characters.`;
      if (def.pattern) {
        try {
          if (!new RegExp(`^(?:${def.pattern})$`).test(text)) return `${label} does not match the expected format.`;
        } catch {
          return '';
        }
      }
      return '';
    }
    case 'NUMBER':
    case 'DECIMAL': {
      const n = Number(text);
      if (text === '' || Number.isNaN(n)) return `${label} must be a number.`;
      if (def.type === 'NUMBER' && !Number.isInteger(n)) return `${label} must be a whole number.`;
      if (def.minValue !== null && def.minValue !== undefined && n < def.minValue) {
        return `${label} must be at least ${def.minValue}.`;
      }
      if (def.maxValue !== null && def.maxValue !== undefined && n > def.maxValue) {
        return `${label} must be at most ${def.maxValue}.`;
      }
      return '';
    }
    case 'DATE': {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return `${label} must be a date.`;
      const d = new Date(`${text}T00:00:00Z`);
      return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== text ? `${label} must be a valid date.` : '';
    }
    case 'PHONE':
      return /^[0-9+()\-\s]{7,20}$/.test(text) ? '' : `${label} must be a valid phone number.`;
    case 'EMAIL':
      return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text) ? '' : `${label} must be a valid email address.`;
    case 'DROPDOWN':
      return (def.options ?? []).includes(text) ? '' : `${label} must be one of the listed options.`;
    case 'MULTI_SELECT': {
      if (!Array.isArray(value)) return `${label} must be a list of options.`;
      const options = def.options ?? [];
      return value.every((v) => options.includes(String(v))) ? '' : `${label} has an option that is not listed.`;
    }
    case 'YES_NO':
      return ['true', 'false', 'yes', 'no'].includes(text.toLowerCase()) ? '' : `${label} must be Yes or No.`;
    case 'AADHAAR':
      return isMasked(text) ? '' : digitsError(label, text, 12, 12, 'a 12 digit Aadhaar number');
    case 'PEN':
      return isMasked(text) ? '' : digitsError(label, text, 11, 11, 'an 11 digit PEN');
    case 'APAAR':
      return isMasked(text) ? '' : digitsError(label, text, 12, 12, 'a 12 digit APAAR ID');
    case 'SAMAGRA_ID':
      return isMasked(text) ? '' : digitsError(label, text, 8, 9, 'an 8 or 9 digit Samagra ID');
    default:
      return '';
  }
}

export function validateCustomValues(
  defs: CustomFieldDef[],
  values: Record<string, CustomFieldValue>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const def of defs) {
    if (!isVisible(def, values)) continue;
    const message = validateCustomValue(def, values[def.key]);
    if (message) errors[def.key] = message;
  }
  return errors;
}

/** Values to submit: only visible fields with a value, government IDs reduced to digits. */
export function buildCustomPayload(
  defs: CustomFieldDef[],
  values: Record<string, CustomFieldValue>,
): Record<string, CustomFieldValue> {
  const out: Record<string, CustomFieldValue> = {};
  for (const def of defs) {
    if (!isVisible(def, values)) continue;
    const value = values[def.key];
    if (isBlank(value)) continue;
    if (isGovernmentId(def.type) && typeof value === 'string') {
      out[def.key] = value.replace(/[\s-]/g, '');
    } else if (def.type === 'YES_NO') {
      out[def.key] = ['true', 'yes'].includes(String(value).toLowerCase());
    } else if (typeof value === 'string') {
      out[def.key] = value.trim();
    } else {
      out[def.key] = value;
    }
  }
  return out;
}

/** Display form for read-only screens. */
export function displayValue(def: CustomFieldDef, value: CustomFieldValue): string {
  if (isBlank(value)) return '';
  if (Array.isArray(value)) return value.join(', ');
  if (def.type === 'YES_NO') return value === true || String(value).toLowerCase() === 'true' ? 'Yes' : 'No';
  return String(value);
}

export function defKeyIsValid(key: string): boolean {
  return /^[a-z][a-z0-9_]{1,39}$/.test(key);
}

export function keyFromLabel(label: string): string {
  const base = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return /^[a-z]/.test(base) ? base : `f_${base}`.slice(0, 40);
}

/** Problems with a definition before it is sent. Server re-checks everything. */
export function validateDefinition(def: CustomFieldDef, otherKeys: string[]): string[] {
  const problems: string[] = [];
  if (!defKeyIsValid(def.key)) problems.push('Key must be 2-40 characters: lower-case letters, digits and underscores.');
  if (!def.label?.trim()) problems.push('Label is required.');
  if (hasOptions(def.type) && !(def.options ?? []).length) problems.push('Add at least one option.');
  if (
    def.minValue !== null &&
    def.minValue !== undefined &&
    def.maxValue !== null &&
    def.maxValue !== undefined &&
    def.minValue > def.maxValue
  ) {
    problems.push('Minimum cannot be greater than maximum.');
  }
  if (def.pattern) {
    try {
      new RegExp(def.pattern);
    } catch {
      problems.push('Format rule is not a valid pattern.');
    }
  }
  if (def.visibleWhenKey && (def.visibleWhenValues ?? []).length) {
    if (def.visibleWhenKey === def.key) problems.push('A field cannot depend on itself.');
    else if (!otherKeys.includes(def.visibleWhenKey)) problems.push('Show-when field does not exist.');
  }
  return problems;
}

export function splitList(text: string): string[] {
  return text
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter((s, i, all) => s && all.indexOf(s) === i);
}
