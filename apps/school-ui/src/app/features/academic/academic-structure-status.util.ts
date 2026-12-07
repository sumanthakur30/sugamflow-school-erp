/** Soft-activate / deactivate helpers for Class & Section Management desk (CSM-1 / CSM-5). */

export type AcademicRowStatus = 'ACTIVE' | 'INACTIVE';

export function nextAcademicStatus(current: string | null | undefined): AcademicRowStatus {
  return current === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE';
}

export function classStatusFeedback(name: string, next: AcademicRowStatus): string {
  return next === 'INACTIVE' ? `${name} hidden from admission.` : `${name} is active.`;
}

export function sectionStatusFeedback(label: string, next: AcademicRowStatus): string {
  return next === 'INACTIVE'
    ? `${label} hidden from admission and pickers.`
    : `${label} is active.`;
}

export function sectionDisplayLabel(row: {
  studentLabel?: string | null;
  name?: string | null;
} | null | undefined): string {
  return row?.studentLabel || row?.name || 'Section';
}
