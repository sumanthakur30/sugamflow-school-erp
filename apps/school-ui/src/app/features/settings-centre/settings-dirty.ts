import { SettingFieldDef, SettingValues, changedKeys } from './settings-form.util';

export interface DirtyModuleInput {
  fields: SettingFieldDef[];
  /** The stored module document, or undefined before it loads. */
  stored: { settings?: Record<string, unknown>; disableMode?: string } | null | undefined;
  edited: SettingValues;
}

/**
 * How many settings differ from what is stored. A changed typed field counts once; changing a
 * module's "enabled" switch or its "when disabled" mode counts once each. Mirrors the rule the
 * page uses to decide a module is dirty, so the save bar count and the Save button never disagree.
 */
export function countUnsaved(modules: DirtyModuleInput[]): number {
  let count = 0;
  for (const m of modules) {
    count += changedKeys(m.fields, m.stored?.settings, m.edited).length;
    if (m.edited['enabled'] !== undefined && m.edited['enabled'] !== (m.stored?.settings?.['enabled'] ?? true)) {
      count++;
    }
    if (
      m.edited['disableMode'] !== undefined &&
      m.edited['disableMode'] !== (m.stored?.disableMode ?? 'HIDE_NAV_READ_HISTORY')
    ) {
      count++;
    }
  }
  return count;
}

/** How many rows of one group differ from the stored values. */
export function countChangedFields(
  fields: SettingFieldDef[],
  stored: Record<string, unknown> | undefined,
  edited: SettingValues,
): number {
  return changedKeys(fields, stored, edited).length;
}
