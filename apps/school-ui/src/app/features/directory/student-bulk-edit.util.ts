export interface BulkEditColumn {
  /** Key in the directory row and in the student `answers` map. */
  key: string;
  label: string;
  upper?: boolean;
  maxLength?: number;
}

/** Spreadsheet columns, in tab order. Keys match the student answers the update API merges. */
export const BULK_EDIT_COLUMNS: BulkEditColumn[] = [
  { key: 'schoolStudentId', label: 'SR No', maxLength: 40 },
  { key: 'admissionNo', label: 'Admission No', maxLength: 40 },
  { key: 'rollNo', label: 'Roll No', maxLength: 20 },
  { key: 'apaarId', label: 'APAAR ID', upper: true, maxLength: 20 },
  { key: 'penNumber', label: 'PEN', upper: true, maxLength: 20 },
  { key: 'samagraId', label: 'Samagra ID', maxLength: 20 },
  { key: 'transportStop', label: 'Transport Stop', maxLength: 80 },
];

export function normalizeBulkValue(col: BulkEditColumn, value: unknown): string {
  let text = value == null ? '' : String(value).trim();
  if (col.upper) text = text.toUpperCase();
  if (col.maxLength && text.length > col.maxLength) text = text.slice(0, col.maxLength);
  return text;
}

export function isBulkChange(col: BulkEditColumn, original: unknown, next: unknown): boolean {
  return normalizeBulkValue(col, original) !== normalizeBulkValue(col, next);
}

/** Request body for PUT /api/student/students/{id}; the server merges `answers` and audits the change. */
export function buildBulkPatch(col: BulkEditColumn, value: unknown): { answers: Record<string, string>; reason: string } {
  return { answers: { [col.key]: normalizeBulkValue(col, value) }, reason: 'Bulk spreadsheet edit' };
}

export function nextRowIndex(current: number, key: string, count: number): number {
  if (count <= 0) return -1;
  if (key === 'ArrowDown') return Math.min(count - 1, current + 1);
  if (key === 'ArrowUp') return Math.max(0, current - 1);
  return current;
}
