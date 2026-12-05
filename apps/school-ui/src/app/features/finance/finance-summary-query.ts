/**
 * Builds GET /api/fee/finance/summary query.
 * Pass academicSessionId for the active year; omit it only for an explicit All-sessions filter.
 */
export function financeSummaryPath(opts: {
  branchId?: string | null;
  academicSessionId?: string | null;
}): string {
  const params = new URLSearchParams();
  const branch = String(opts.branchId ?? '').trim() || 'main';
  params.set('branchIds', branch);
  const session = String(opts.academicSessionId ?? '').trim();
  if (session) {
    params.set('academicSessionId', session);
  }
  return `/api/fee/finance/summary?${params.toString()}`;
}

/** Same formula as fee-service FeeSummaryFigures / Overview progress gauge. */
export function collectionProgressPercent(collected: number, pending: number): number {
  const c = Number(collected) || 0;
  const p = Number(pending) || 0;
  const base = c + p;
  return base > 0 ? Math.round((c / base) * 100) : 0;
}
