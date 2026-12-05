/** Pure helpers for the Merit & Seat Allocation desk (FP-3). */

export type MeritSeatStatus =
  | 'PENDING'
  | 'OFFERED'
  | 'WAITLISTED'
  | 'ALLOCATED'
  | 'DECLINED'
  | string;

export type MeritCandidate = {
  applicationId: string;
  fullName?: string;
  mobile?: string;
  classApplied?: string;
  applicationStatus?: string;
  score?: number | string | null;
  scoreSource?: string | null;
  rank?: number | null;
  seatStatus?: MeritSeatStatus;
  seatStatusLabel?: string;
  note?: string | null;
  poolId?: string | null;
};

export type MeritSeatPool = {
  id: string;
  classLabel: string;
  capacity: number;
  allocated?: number;
  offered?: number;
  waitlisted?: number;
  remaining?: number;
};

export type MeritDeskSummary = {
  capacity: number;
  allocated: number;
  offered: number;
  waitlisted: number;
  remaining: number;
  candidates: number;
};

export function seatStatusClass(status: MeritSeatStatus | null | undefined): string {
  switch (String(status || 'PENDING').toUpperCase()) {
    case 'OFFERED':
      return 'seat-offered';
    case 'WAITLISTED':
      return 'seat-waitlisted';
    case 'ALLOCATED':
      return 'seat-allocated';
    case 'DECLINED':
      return 'seat-declined';
    default:
      return 'seat-pending';
  }
}

export function formatScore(score: number | string | null | undefined): string {
  if (score === null || score === undefined || score === '') {
    return '—';
  }
  const n = typeof score === 'number' ? score : Number(String(score).replace(/%/g, '').trim());
  if (Number.isFinite(n)) {
    return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
  }
  return String(score);
}

export function canOfferOrAllocate(
  summary: MeritDeskSummary | null | undefined,
  currentStatus: MeritSeatStatus | null | undefined,
): boolean {
  const status = String(currentStatus || 'PENDING').toUpperCase();
  if (status === 'OFFERED' || status === 'ALLOCATED') {
    return true;
  }
  const remaining = Number(summary?.remaining ?? 0);
  return remaining > 0;
}

export function poolDraftValid(classLabel: string, capacity: number | null | undefined): boolean {
  return Boolean(classLabel?.trim()) && capacity != null && Number(capacity) >= 0 && Number.isFinite(Number(capacity));
}
