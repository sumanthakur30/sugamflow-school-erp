/**
 * Shared outstanding / defaulter list formatters (D4 / FF-3).
 * Used by Fee dues (ops queue) and Finance › Collections (analytics).
 */

const DASH = '—';

/** INR with Indian grouping; blank/invalid → em dash. */
export function formatOutstandingAmount(raw: unknown): string {
  if (raw == null || raw === '') return DASH;
  const n = Number(raw);
  if (!Number.isFinite(n)) return String(raw);
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

/** Class from top-level or answers.classSection / classApplied. */
export function classSectionOf(row: {
  classSection?: unknown;
  answers?: Record<string, unknown> | null;
} | null | undefined): string {
  const answers = row?.answers || {};
  const value =
    firstText(row?.classSection) ||
    firstText(answers['classSection']) ||
    firstText(answers['classApplied']);
  return value || DASH;
}

/** Calendar due date for clerks (Asia/Kolkata-friendly local parse). */
export function formatDueDate(raw: unknown): string {
  if (raw == null || raw === '') return DASH;
  const text = String(raw).trim();
  if (!text) return DASH;
  const isoDay = text.length >= 10 ? text.slice(0, 10) : text;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(isoDay)
    ? new Date(`${isoDay}T12:00:00`)
    : new Date(text);
  if (Number.isNaN(d.getTime())) return text;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const FEE_STATUS_LABELS: Record<string, string> = {
  IN_PROGRESS: 'In progress',
  INFO_REQUESTED: 'Info requested',
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CREATED: 'Created',
  CAPTURED: 'Captured',
  SUCCESS: 'Paid',
  PAID: 'Paid',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
  OPEN: 'Open',
  CLOSED: 'Closed',
  SNOOZED: 'Snoozed',
};

/** Raw collection / follow-up enums → clerk-readable label. */
export function humanizeFeeStatus(raw: unknown): string {
  if (raw == null || raw === '') return DASH;
  const key = String(raw).trim().toUpperCase().replace(/\s+/g, '_');
  if (FEE_STATUS_LABELS[key]) return FEE_STATUS_LABELS[key];
  return String(raw)
    .trim()
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function firstText(...values: unknown[]): string {
  for (const v of values) {
    if (v == null) continue;
    const s = String(v).trim();
    if (s) return s;
  }
  return '';
}
