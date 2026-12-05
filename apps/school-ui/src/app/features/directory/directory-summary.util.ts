/**
 * SPM-9 / D7 — bind directory KPI cards to real `/directory/summary` fields only.
 * Never invent fee / birthday / biometric placeholders when the API omits them.
 */

export interface DirectorySummaryKpis {
  total: number | null;
  active: number | null;
  inactive: number | null;
  tcIssued: number | null;
  newAdmissions: number | null;
  boys: number | null;
  girls: number | null;
  alumni: number | null;
}

const KEYS = [
  'total',
  'active',
  'inactive',
  'tcIssued',
  'newAdmissions',
  'boys',
  'girls',
  'alumni',
] as const;

function asCount(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }
  if (typeof raw === 'string' && raw.trim() !== '' && Number.isFinite(Number(raw))) {
    return Number(raw);
  }
  return null;
}

/** Map an API summary payload to KPI values; missing keys stay null (UI shows "—" / loading). */
export function bindDirectorySummary(payload: unknown): DirectorySummaryKpis {
  const src =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const out: DirectorySummaryKpis = {
    total: null,
    active: null,
    inactive: null,
    tcIssued: null,
    newAdmissions: null,
    boys: null,
    girls: null,
    alumni: null,
  };
  for (const key of KEYS) {
    out[key] = asCount(src[key]);
  }
  return out;
}

/** True when the payload has no invented fee-balance style keys (guardrail for D7). */
export function hasInventedFeeKpis(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') {
    return false;
  }
  const src = payload as Record<string, unknown>;
  return ['feePending', 'feeBalance', 'birthdayToday', 'biometricAlert'].some(
    (k) => k in src && src[k] != null,
  );
}
