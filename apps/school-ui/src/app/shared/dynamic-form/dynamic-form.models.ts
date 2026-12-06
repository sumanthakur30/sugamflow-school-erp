/**
 * Shared Dynamic Form Engine models (AM-1).
 * Aligns with form-builder FIELD_TYPES and form_definition sections[].fields[].
 */

export const FORM_FIELD_TYPES = [
  'TEXTBOX',
  'TEXTAREA',
  'DROPDOWN',
  'CHECKBOX',
  'RADIO',
  'DATE',
  'TIME',
  'EMAIL',
  'PHONE',
  'NUMBER',
  'CURRENCY',
  'ATTACHMENT',
  'IMAGE',
  'QR',
  'BARCODE',
  'SIGNATURE',
  'LOCATION',
  'COLOR_PICKER',
  'MULTI_SELECT',
] as const;

export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

/** Built-in renderer plugin ids used by the registry. */
export type FieldRendererId =
  | 'textbox'
  | 'textarea'
  | 'dropdown'
  | 'checkbox'
  | 'radio'
  | 'date'
  | 'time'
  | 'email'
  | 'phone'
  | 'number'
  | 'currency'
  | 'attachment'
  | 'image'
  | 'qr'
  | 'barcode'
  | 'signature'
  | 'location'
  | 'color'
  | 'multi_select';

export type FieldValueKind = 'string' | 'number' | 'boolean' | 'string[]' | 'file';

export type DynamicFormValue = string | number | boolean | string[] | null | undefined;

export interface DynamicFormField {
  key: string;
  label: string;
  type: string;
  mandatory?: boolean;
  required?: boolean;
  options?: string[];
  helpText?: string | null;
  placeholder?: string | null;
  enabled?: boolean;
  showInListing?: boolean;
  showOnPrint?: boolean;
  showInReports?: boolean;
  showOnIdCard?: boolean;
  /** Print order on Identity cards when set (IC-CFG-2 / D4). */
  idCardOrder?: number | null;
  /** Catalog key when the form field references a core catalog entry (D10). */
  catalogKey?: string | null;
  minValue?: number | null;
  maxValue?: number | null;
  maxLength?: number | null;
  pattern?: string | null;
  /** Optional renderer override; defaults to registry mapping for `type`. */
  rendererId?: string | null;
  /**
   * Show-when predicate (AM-3), same semantics as custom-field visibleWhen*.
   * Empty / missing → always visible (when enabled).
   */
  visibleWhenKey?: string | null;
  visibleWhenValues?: string[] | null;
}

export interface DynamicFormSection {
  id?: string;
  title?: string;
  repeatable?: boolean;
  fields?: DynamicFormField[];
}

/** Form-level show-when rule; applied when the target field has no per-field visibleWhen*. */
export interface ConditionalVisibilityRule {
  fieldKey: string;
  visibleWhenKey: string;
  visibleWhenValues: string[];
}

export type FormLayoutMode = 'SINGLE' | 'TABS' | 'WIZARD_STEPS';

export interface DynamicFormDefinition {
  formKey?: string;
  title?: string;
  layoutMode?: FormLayoutMode | string;
  sections?: DynamicFormSection[];
  validationRules?: unknown[];
  /** Form-level show-when rules evaluated client-side (AM-3). */
  conditionalVisibility?: ConditionalVisibilityRule[] | unknown[];
  listColumns?: string[];
  formVersion?: number | string | null;
}

/** Core field catalog entry from GET /api/forms/field-catalog (D10). */
export interface CoreFieldDef {
  key: string;
  label: string;
  type: FormFieldType | string;
  group: string;
  rendererId: FieldRendererId | string;
  defaultEnabled: boolean;
  defaultMandatory: boolean;
  showInListing: boolean;
  showOnPrint?: boolean;
  helpText?: string | null;
  options?: string[];
}

export type DynamicAnswers = Record<string, DynamicFormValue>;

export function isFormFieldType(raw: unknown): raw is FormFieldType {
  return typeof raw === 'string' && (FORM_FIELD_TYPES as readonly string[]).includes(raw);
}

export function fieldIsMandatory(field: DynamicFormField): boolean {
  return !!(field.mandatory ?? field.required);
}

export function fieldIsEnabled(field: DynamicFormField): boolean {
  return field.enabled !== false;
}
