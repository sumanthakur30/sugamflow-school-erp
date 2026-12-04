import { TransportSelection, selectionFromAnswers, toAnswers } from '../transport/transport-link.util';

export interface BulkEditColumn {
  /** Key in the directory row and in the student `answers` map. */
  key: string;
  label: string;
  upper?: boolean;
  maxLength?: number;
  /** "transport" cells hold a route and stop picker instead of a text box. */
  kind?: 'text' | 'transport';
}

/** Spreadsheet columns, in tab order. Keys match the student answers the update API merges. */
export const BULK_EDIT_COLUMNS: BulkEditColumn[] = [
  { key: 'schoolStudentId', label: 'SR No', maxLength: 40 },
  { key: 'admissionNo', label: 'Admission No', maxLength: 40 },
  { key: 'rollNo', label: 'Roll No', maxLength: 20 },
  { key: 'apaarId', label: 'APAAR ID', upper: true, maxLength: 20 },
  { key: 'penNumber', label: 'PEN', upper: true, maxLength: 20 },
  { key: 'samagraId', label: 'Samagra ID', maxLength: 20 },
  { key: 'transportStop', label: 'Transport Stop', maxLength: 191, kind: 'transport' },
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

/** Route and stop shown in a directory row; the row carries the route name, key and id the API returns. */
export function transportSelectionFromRow(row: any): TransportSelection {
  return selectionFromAnswers({
    transportRouteId: row?.transportRouteId,
    transportRoute: row?.transportRouteKey,
    transportRouteName: row?.transportRoute,
    transportStop: row?.transportStop,
  });
}

export function isTransportChange(row: any, next: TransportSelection): boolean {
  const before = transportSelectionFromRow(row);
  return (
    before.routeId !== next.routeId ||
    before.routeKey !== next.routeKey ||
    before.stop !== next.stop
  );
}

export function buildTransportPatch(next: TransportSelection): { answers: Record<string, string>; reason: string } {
  return { answers: toAnswers(next), reason: 'Bulk spreadsheet edit' };
}

export function applyTransportToRow(row: any, next: TransportSelection): void {
  row.transportRouteId = next.routeId;
  row.transportRouteKey = next.routeKey;
  row.transportRoute = next.routeName || next.routeKey;
  row.transportStop = next.stop;
  row.transportLinked = !!next.routeId;
  row.transportStopLegacy = !!next.stop && !next.routeId;
}