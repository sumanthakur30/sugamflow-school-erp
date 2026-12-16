import { changedFormKeys } from '../settings-centre/settings-screen';

export type SchoolSetupForm = {
  schoolName: string;
  prefix: string;
  separator: string;
  yearDigits: number;
  includeBranch: boolean;
  width: number;
};

export type SetupChanges = { name: boolean; admissionKeys: string[] };

/** Which of the two stored documents (theme, admission module) the screen has edits for. */
export function setupChanges(stored: SchoolSetupForm, current: SchoolSetupForm): SetupChanges {
  const keys = changedFormKeys(stored, current);
  return { name: keys.includes('schoolName'), admissionKeys: keys.filter((k) => k !== 'schoolName') };
}

export function setupChangeCount(changes: SetupChanges): number {
  return (changes.name ? 1 : 0) + changes.admissionKeys.length;
}

export type SetupSaveResult = { part: 'name' | 'admission'; ok: boolean; message: string };

/** One status line for the save bar: what saved, then what did not. */
export function summariseSetupSave(results: SetupSaveResult[]): { message: string; error: string } {
  const ok = results.filter((r) => r.ok).map((r) => r.message);
  const failed = results.filter((r) => !r.ok).map((r) => r.message);
  return { message: ok.join(' '), error: failed.length ? [...ok, ...failed].join(' ') : '' };
}
