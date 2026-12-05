/**
 * Fee desk Follow-ups helpers (D5 / FF-5).
 * Lists OPEN fee_followup_task rows via FeeFollowUpService APIs.
 * Contact marks the queue without auto-SMS/WA unless a recipient is supplied.
 */

export const FOLLOW_UPS_OPEN_PATH = '/api/fee/finance/follow-ups?status=OPEN';

export const FOLLOW_UP_EMPTY_COPY =
  'No open follow-up tasks. Generate a demand batch with “Enqueue follow-ups”, or wait until dues create queue rows.';

export type FollowUpAction = 'CONTACT' | 'SNOOZE' | 'CLOSE' | 'REOPEN' | 'ASSIGN' | 'REMIND' | 'DONE';

export interface FeeFollowUpRow {
  id: string;
  studentRef?: string | null;
  admissionNo?: string | null;
  studentName?: string | null;
  classSection?: string | null;
  periodKey?: string | null;
  amount?: number | string | null;
  channel?: string | null;
  status?: string | null;
  dueAt?: string | null;
  snoozeUntil?: string | null;
  assignedTo?: string | null;
  notes?: string | null;
  [key: string]: unknown;
}

/** Normalize API list payload to rows with string ids (drop blanks). */
export function normalizeFollowUpRows(raw: unknown): FeeFollowUpRow[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: FeeFollowUpRow[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const row = item as Record<string, unknown>;
    const id = row['id'] == null ? '' : String(row['id']).trim();
    if (!id) {
      continue;
    }
    out.push({ ...(row as FeeFollowUpRow), id });
  }
  return out;
}

export function followUpActionPath(id: string): string {
  return `/api/fee/finance/follow-ups/${encodeURIComponent(id)}/actions`;
}

/**
 * Build action body for POST …/follow-ups/{id}/actions.
 * CONTACT/REMIND never queues SMS/WA unless `recipient` is set and `dryRun` is false.
 */
export function buildFollowUpActionBody(
  action: FollowUpAction | string,
  opts?: {
    days?: number;
    recipient?: string | null;
    message?: string | null;
    notes?: string | null;
    assignedTo?: string | null;
    /** Force no delivery even if recipient present (tests / CI). */
    dryRun?: boolean;
  },
): Record<string, unknown> {
  const normalized = String(action || '')
    .trim()
    .toUpperCase();
  const body: Record<string, unknown> = { action: normalized };

  if (normalized === 'SNOOZE') {
    body['days'] = Math.max(1, opts?.days ?? 2);
  }

  if (normalized === 'CONTACT' || normalized === 'REMIND') {
    const recipient = opts?.recipient?.trim();
    if (recipient) {
      body['recipient'] = recipient;
    }
    if (opts?.message) {
      body['message'] = opts.message;
    }
    // Desk Contact marks progress without auto-SMS/WA; delivery needs an explicit recipient.
    // Always dry-run when no recipient so CI / accidental clicks never fan out.
    body['dryRun'] = opts?.dryRun === true || !recipient;
  }

  if (opts?.notes != null && String(opts.notes).trim()) {
    body['notes'] = String(opts.notes).trim();
  }
  if (normalized === 'ASSIGN' && opts?.assignedTo) {
    body['assignedTo'] = opts.assignedTo;
  }

  return body;
}

export function followUpActionStatusMessage(action: string): string {
  const key = String(action || '')
    .trim()
    .toUpperCase();
  switch (key) {
    case 'CONTACT':
    case 'REMIND':
      return 'Follow-up marked contacted (no SMS/WhatsApp sent)';
    case 'SNOOZE':
      return 'Follow-up snoozed';
    case 'CLOSE':
    case 'DONE':
      return 'Follow-up closed';
    case 'REOPEN':
      return 'Follow-up reopened';
    default:
      return `Follow-up ${key.toLowerCase() || 'action'} recorded`;
  }
}
