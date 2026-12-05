import {
  FieldRendererId,
  FieldValueKind,
  FormFieldType,
  FORM_FIELD_TYPES,
  isFormFieldType,
} from './dynamic-form.models';

export interface FieldTypeMeta {
  type: FormFieldType;
  label: string;
  hint: string;
  rendererId: FieldRendererId;
  valueKind: FieldValueKind;
  hasOptions: boolean;
}

/** Pluggable renderer descriptor — AM-1 ships built-ins; later slices can register more. */
export interface FieldRendererPlugin {
  id: string;
  label: string;
  /** Input element hint for accessibility / host styling. */
  inputKind: FieldValueKind;
}

const BUILTIN_RENDERERS: Record<FieldRendererId, FieldRendererPlugin> = {
  textbox: { id: 'textbox', label: 'Text box', inputKind: 'string' },
  textarea: { id: 'textarea', label: 'Text area', inputKind: 'string' },
  dropdown: { id: 'dropdown', label: 'Dropdown', inputKind: 'string' },
  checkbox: { id: 'checkbox', label: 'Checkbox', inputKind: 'boolean' },
  radio: { id: 'radio', label: 'Radio', inputKind: 'string' },
  date: { id: 'date', label: 'Date', inputKind: 'string' },
  time: { id: 'time', label: 'Time', inputKind: 'string' },
  email: { id: 'email', label: 'Email', inputKind: 'string' },
  phone: { id: 'phone', label: 'Phone', inputKind: 'string' },
  number: { id: 'number', label: 'Number', inputKind: 'number' },
  currency: { id: 'currency', label: 'Currency', inputKind: 'number' },
  attachment: { id: 'attachment', label: 'Attachment', inputKind: 'file' },
  image: { id: 'image', label: 'Image', inputKind: 'file' },
  qr: { id: 'qr', label: 'QR code', inputKind: 'string' },
  barcode: { id: 'barcode', label: 'Barcode', inputKind: 'string' },
  signature: { id: 'signature', label: 'Signature', inputKind: 'file' },
  location: { id: 'location', label: 'Location', inputKind: 'string' },
  color: { id: 'color', label: 'Color', inputKind: 'string' },
  multi_select: { id: 'multi_select', label: 'Multi select', inputKind: 'string[]' },
};

const TYPE_META: Record<FormFieldType, FieldTypeMeta> = {
  TEXTBOX: {
    type: 'TEXTBOX',
    label: 'Text box',
    hint: 'Single-line text',
    rendererId: 'textbox',
    valueKind: 'string',
    hasOptions: false,
  },
  TEXTAREA: {
    type: 'TEXTAREA',
    label: 'Text area',
    hint: 'Multi-line text',
    rendererId: 'textarea',
    valueKind: 'string',
    hasOptions: false,
  },
  DROPDOWN: {
    type: 'DROPDOWN',
    label: 'Dropdown',
    hint: 'Pick one option',
    rendererId: 'dropdown',
    valueKind: 'string',
    hasOptions: true,
  },
  CHECKBOX: {
    type: 'CHECKBOX',
    label: 'Checkbox',
    hint: 'Yes / No',
    rendererId: 'checkbox',
    valueKind: 'boolean',
    hasOptions: false,
  },
  RADIO: {
    type: 'RADIO',
    label: 'Radio',
    hint: 'Pick one option',
    rendererId: 'radio',
    valueKind: 'string',
    hasOptions: true,
  },
  DATE: {
    type: 'DATE',
    label: 'Date',
    hint: 'yyyy-mm-dd',
    rendererId: 'date',
    valueKind: 'string',
    hasOptions: false,
  },
  TIME: {
    type: 'TIME',
    label: 'Time',
    hint: 'HH:mm',
    rendererId: 'time',
    valueKind: 'string',
    hasOptions: false,
  },
  EMAIL: {
    type: 'EMAIL',
    label: 'Email',
    hint: 'Valid email address',
    rendererId: 'email',
    valueKind: 'string',
    hasOptions: false,
  },
  PHONE: {
    type: 'PHONE',
    label: 'Phone',
    hint: '7 to 20 digits',
    rendererId: 'phone',
    valueKind: 'string',
    hasOptions: false,
  },
  NUMBER: {
    type: 'NUMBER',
    label: 'Number',
    hint: 'Numeric value',
    rendererId: 'number',
    valueKind: 'number',
    hasOptions: false,
  },
  CURRENCY: {
    type: 'CURRENCY',
    label: 'Currency',
    hint: 'Money amount',
    rendererId: 'currency',
    valueKind: 'number',
    hasOptions: false,
  },
  ATTACHMENT: {
    type: 'ATTACHMENT',
    label: 'Attachment',
    hint: 'File upload',
    rendererId: 'attachment',
    valueKind: 'file',
    hasOptions: false,
  },
  IMAGE: {
    type: 'IMAGE',
    label: 'Image',
    hint: 'Image upload',
    rendererId: 'image',
    valueKind: 'file',
    hasOptions: false,
  },
  QR: {
    type: 'QR',
    label: 'QR code',
    hint: 'QR payload text',
    rendererId: 'qr',
    valueKind: 'string',
    hasOptions: false,
  },
  BARCODE: {
    type: 'BARCODE',
    label: 'Barcode',
    hint: 'Barcode payload text',
    rendererId: 'barcode',
    valueKind: 'string',
    hasOptions: false,
  },
  SIGNATURE: {
    type: 'SIGNATURE',
    label: 'Signature',
    hint: 'Drawn / uploaded signature',
    rendererId: 'signature',
    valueKind: 'file',
    hasOptions: false,
  },
  LOCATION: {
    type: 'LOCATION',
    label: 'Location',
    hint: 'Lat,lng or place text',
    rendererId: 'location',
    valueKind: 'string',
    hasOptions: false,
  },
  COLOR_PICKER: {
    type: 'COLOR_PICKER',
    label: 'Color',
    hint: 'Color picker',
    rendererId: 'color',
    valueKind: 'string',
    hasOptions: false,
  },
  MULTI_SELECT: {
    type: 'MULTI_SELECT',
    label: 'Multi select',
    hint: 'Pick several options',
    rendererId: 'multi_select',
    valueKind: 'string[]',
    hasOptions: true,
  },
};

const customRenderers = new Map<string, FieldRendererPlugin>();
const typeOverrides = new Map<string, FieldRendererId | string>();

/** All FormBuilder FIELD_TYPES in catalog order. */
export function listFieldTypes(): FormFieldType[] {
  return [...FORM_FIELD_TYPES];
}

export function getFieldTypeMeta(type: string): FieldTypeMeta | null {
  const normalized = String(type || '')
    .trim()
    .toUpperCase()
    .replace(/-/g, '_');
  if (!isFormFieldType(normalized)) return null;
  return TYPE_META[normalized];
}

export function listFieldTypeMeta(): FieldTypeMeta[] {
  return FORM_FIELD_TYPES.map((t) => TYPE_META[t]);
}

export function defaultRendererId(type: string): FieldRendererId | string {
  const override = typeOverrides.get(normalizeTypeKey(type));
  if (override) return override;
  return getFieldTypeMeta(type)?.rendererId ?? 'textbox';
}

export function registerFieldRenderer(plugin: FieldRendererPlugin): void {
  if (!plugin?.id) throw new Error('Renderer plugin requires an id');
  customRenderers.set(plugin.id, plugin);
}

export function registerTypeRenderer(type: string, rendererId: string): void {
  typeOverrides.set(normalizeTypeKey(type), rendererId);
}

export function resolveFieldRenderer(typeOrRendererId: string): FieldRendererPlugin {
  const asType = getFieldTypeMeta(typeOrRendererId);
  const rendererId = asType
    ? defaultRendererId(asType.type)
    : typeOrRendererId || 'textbox';
  return (
    customRenderers.get(rendererId) ||
    BUILTIN_RENDERERS[rendererId as FieldRendererId] ||
    BUILTIN_RENDERERS.textbox
  );
}

export function hasOptions(type: string): boolean {
  return !!getFieldTypeMeta(type)?.hasOptions;
}

export function emptyValueForType(type: string): string | number | boolean | string[] | null {
  const kind = getFieldTypeMeta(type)?.valueKind;
  switch (kind) {
    case 'boolean':
      return false;
    case 'string[]':
      return [];
    case 'number':
      return null;
    case 'file':
      return null;
    default:
      return '';
  }
}

/** Test / demo helper: clear plugins registered at runtime. */
export function resetFieldRendererRegistry(): void {
  customRenderers.clear();
  typeOverrides.clear();
}

function normalizeTypeKey(type: string): string {
  return String(type || '')
    .trim()
    .toUpperCase()
    .replace(/-/g, '_');
}
