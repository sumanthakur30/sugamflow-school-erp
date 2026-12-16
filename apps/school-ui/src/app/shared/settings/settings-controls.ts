/** Which control a typed setting gets, and the small value rules the controls share. Pure, so it is unit tested. */

/** The parts of a catalog field the control choice depends on. */
export interface ControlField {
  type: 'BOOLEAN' | 'NUMBER' | 'TEXT' | 'CHOICE' | 'LIST';
  options?: string[];
  pattern?: string;
  maxLength?: number;
}

export type ControlKind =
  | 'toggle'
  | 'number'
  | 'number-select'
  | 'text'
  | 'textarea'
  | 'time'
  | 'select'
  | 'segmented'
  | 'multi-select'
  | 'tags';

/** The two clock-time patterns the settings catalog uses (24-hour HH:mm, with or without "blank allowed"). */
const TIME_PATTERN = '([01][0-9]|2[0-3]):[0-5][0-9]';
const TIME_OR_EMPTY_PATTERN = '(|([01][0-9]|2[0-3]):[0-5][0-9])';
const TIME_VALUE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

/** Longest segmented control: more choices than this read better as a dropdown. */
export const MAX_SEGMENTED_OPTIONS = 4;
/** Free text this long (and not format-checked) gets a multi-line box. */
export const TEXTAREA_MIN_LENGTH = 200;

export function isTimePattern(pattern: string | undefined): boolean {
  return pattern === TIME_PATTERN || pattern === TIME_OR_EMPTY_PATTERN;
}

/**
 * A time picker only when it can show the stored value faithfully: a valid HH:mm, or empty where
 * the pattern allows blank. Anything else stays a text box so no value is rewritten by display.
 */
export function canUseTimePicker(field: ControlField, value: unknown): boolean {
  if (!isTimePattern(field.pattern)) {
    return false;
  }
  const text = value === undefined || value === null ? '' : String(value);
  if (text === '') {
    return field.pattern === TIME_OR_EMPTY_PATTERN;
  }
  return TIME_VALUE.test(text);
}

export function controlKind(field: ControlField, value: unknown): ControlKind {
  switch (field.type) {
    case 'BOOLEAN':
      return 'toggle';
    case 'NUMBER':
      return field.options?.length ? 'number-select' : 'number';
    case 'CHOICE':
      return (field.options?.length ?? 0) > 0 && field.options!.length <= MAX_SEGMENTED_OPTIONS ? 'segmented' : 'select';
    case 'LIST':
      return field.options?.length ? 'multi-select' : 'tags';
    default:
      if (canUseTimePicker(field, value)) {
        return 'time';
      }
      return !field.pattern && (field.maxLength ?? 0) >= TEXTAREA_MIN_LENGTH ? 'textarea' : 'text';
  }
}

/** Same rule the classic page uses: an empty box means "no value", anything else is read as a number. */
export function parseNumberInput(raw: string): number | null {
  return raw.trim() === '' ? null : Number(raw);
}

/** Adds or removes one option from a multi-select list, keeping the order values were ticked in. */
export function toggleOption(current: readonly string[] | undefined, option: string, on: boolean): string[] {
  const list = current ?? [];
  return on ? [...new Set([...list, option])] : list.filter((v) => v !== option);
}

/** Adds typed values to a tag list. Commas and new lines split values; blanks and repeats are dropped. */
export function addTags(current: readonly string[] | undefined, raw: string): string[] {
  const list = [...(current ?? [])];
  for (const part of raw.split(/[,\n]/)) {
    const tag = part.trim();
    if (tag && !list.includes(tag)) {
      list.push(tag);
    }
  }
  return list;
}

export function removeTag(current: readonly string[] | undefined, tag: string): string[] {
  return (current ?? []).filter((v) => v !== tag);
}

/** Options to offer for a multi-select: the catalog's, plus any stored value the catalog does not list. */
export function optionsWithStored(options: readonly string[] | undefined, stored: unknown): string[] {
  const extra = Array.isArray(stored) ? stored.filter((v): v is string => typeof v === 'string') : [];
  return [...new Set([...(options ?? []), ...extra])];
}
