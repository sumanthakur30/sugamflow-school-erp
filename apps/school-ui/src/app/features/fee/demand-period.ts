/** Parse "2025-26" / "2025-2026" → start calendar year, or null. */
export function sessionStartYearFromId(sessionId: string | null | undefined): number | null {
  const raw = String(sessionId || '').trim();
  if (!raw) {
    return null;
  }
  const match = raw.match(/^(\d{4})\s*[-/]\s*(\d{4}|\d{2})$/);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  return Number.isFinite(year) && year >= 2000 && year <= 2100 ? year : null;
}

export function normalizeSessionStartMonth(month: number | null | undefined): number {
  const n = Number(month);
  return Number.isFinite(n) && n >= 1 && n <= 12 ? Math.trunc(n) : 4;
}

function formatYearMonth(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * Default demand billing period as YYYY-MM.
 *
 * Uses the academic session start month (default April) as a floor for the
 * active session year, then clamps up to "now" so the form is not stuck on a
 * stale session-start month (e.g. placeholder 2026-04 when the calendar is Dec 2026).
 */
export function defaultDemandPeriodKey(options?: {
  sessionStartMonth?: number | null;
  academicSessionId?: string | null;
  now?: Date;
}): string {
  const now = options?.now ?? new Date();
  const startMonth = normalizeSessionStartMonth(options?.sessionStartMonth);
  const nowYear = now.getFullYear();
  const nowMonth = now.getMonth() + 1;

  const fromSession = sessionStartYearFromId(options?.academicSessionId);
  const ayStartYear =
    fromSession ?? (nowMonth >= startMonth ? nowYear : nowYear - 1);

  // Before the session opens → session start month; otherwise current month.
  if (nowYear < ayStartYear || (nowYear === ayStartYear && nowMonth < startMonth)) {
    return formatYearMonth(ayStartYear, startMonth);
  }
  return formatYearMonth(nowYear, nowMonth);
}
