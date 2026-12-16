/** Pure view rules for the settings page shell, kept apart from the components so they can be unit tested. */

export interface SaveBarState {
  /** False for read-only people: only History is offered. */
  editable: boolean;
  /** Number of settings that differ from what is stored. */
  unsavedCount: number;
  saving: boolean;
  /** At least one field fails client validation. */
  hasErrors: boolean;
  saveError: string;
  saveMessage: string;
}

export type SaveBarStatusKind = 'error' | 'saved' | 'unsaved' | 'none';

export interface SaveBarView {
  statusKind: SaveBarStatusKind;
  statusText: string;
  saveDisabled: boolean;
  cancelDisabled: boolean;
  resetDisabled: boolean;
  saveLabel: string;
}

export function unsavedText(count: number): string {
  if (count <= 0) {
    return '';
  }
  return count === 1 ? '1 unsaved change' : `${count} unsaved changes`;
}

/**
 * What the sticky save bar shows. A server message wins over everything, then a success message,
 * then the unsaved count. After a failed save the count is unchanged (the values were kept), so
 * Save stays available to try again.
 */
export function saveBarView(state: SaveBarState): SaveBarView {
  const dirty = state.unsavedCount > 0;
  let statusKind: SaveBarStatusKind = 'none';
  let statusText = '';
  if (state.saveError) {
    statusKind = 'error';
    statusText = state.saveError;
  } else if (state.saveMessage) {
    statusKind = 'saved';
    statusText = state.saveMessage;
  } else if (dirty) {
    statusKind = 'unsaved';
    statusText = unsavedText(state.unsavedCount);
  }
  return {
    statusKind,
    statusText,
    saveDisabled: !state.editable || !dirty || state.hasErrors || state.saving,
    cancelDisabled: !dirty || state.saving,
    resetDisabled: state.saving,
    saveLabel: state.saving ? 'Saving…' : 'Save changes',
  };
}

/** Keeps only the sections that have something to show (a section never renders empty). */
export function nonEmptySections<T extends { fields: readonly unknown[] }>(sections: readonly T[]): T[] {
  return sections.filter((s) => s.fields.length > 0);
}

/** "Default: 30" hint, only when a default exists and the current value differs from it. */
export function defaultHint(defaultValue: unknown, current: unknown): string {
  if (defaultValue === undefined || defaultValue === null || defaultValue === '') {
    return '';
  }
  const same = Array.isArray(defaultValue)
    ? Array.isArray(current) && JSON.stringify(defaultValue) === JSON.stringify(current)
    : defaultValue === current;
  if (same) {
    return '';
  }
  if (typeof defaultValue === 'boolean') {
    return `Default: ${defaultValue ? 'on' : 'off'}`;
  }
  const text = Array.isArray(defaultValue) ? defaultValue.join(', ') : String(defaultValue);
  return text ? `Default: ${text}` : '';
}
