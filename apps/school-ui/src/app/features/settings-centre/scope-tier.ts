/**
 * Settings Centre S7. Pure helpers for the "where do changes apply" control. The server owns the
 * rules (which tiers exist, which rows are stored); this only turns its answer into wording.
 */

export type ScopeTierName = 'SESSION' | 'CAMPUS' | 'ORG';

export interface TierRowInfo {
  tier: ScopeTierName;
  available: boolean;
  exists: boolean;
  updatedAt?: string | null;
}

export interface TierOption {
  tier: ScopeTierName;
  label: string;
  hint: string;
  disabled: boolean;
}

export interface OriginView {
  tone: 'success' | 'info' | 'neutral';
  text: string;
}

const LABEL: Record<ScopeTierName, string> = {
  SESSION: 'This campus and session',
  CAMPUS: 'This campus, every session',
  ORG: 'Whole school, every campus',
};

const SHORT: Record<ScopeTierName, string> = {
  SESSION: 'this campus and session',
  CAMPUS: 'this campus',
  ORG: 'the whole school',
};

export function tierLabel(tier: ScopeTierName): string {
  return LABEL[tier];
}

export function tierShort(tier: ScopeTierName): string {
  return SHORT[tier];
}

/** The server reports the campus tier as BRANCH. */
export function normaliseTier(raw: string | null | undefined): ScopeTierName | 'DEFAULT' {
  const v = (raw ?? '').toUpperCase();
  if (v === 'SESSION' || v === 'ORG') {
    return v;
  }
  if (v === 'BRANCH' || v === 'CAMPUS') {
    return 'CAMPUS';
  }
  return 'DEFAULT';
}

/** The three choices, in order, with the ones the current context cannot use switched off. */
export function tierOptions(rows: TierRowInfo[] | undefined): TierOption[] {
  const byTier = new Map((rows ?? []).map((r) => [r.tier, r]));
  const hints: Record<ScopeTierName, string> = {
    SESSION: 'Only this campus in this session. This is how settings have always been saved.',
    CAMPUS: 'Every session at this campus, unless a session has its own value.',
    ORG: 'Every campus and session, unless one has its own value.',
  };
  return (['SESSION', 'CAMPUS', 'ORG'] as ScopeTierName[]).map((tier) => ({
    tier,
    label: LABEL[tier],
    hint: hints[tier],
    disabled: rows ? !(byTier.get(tier)?.available ?? false) : tier !== 'SESSION',
  }));
}

/** The narrowest level the person is looking at: their own campus and session, else campus, else school. */
export function viewingTier(rows: TierRowInfo[] | undefined): ScopeTierName {
  for (const t of ['SESSION', 'CAMPUS'] as ScopeTierName[]) {
    if (rows?.find((r) => r.tier === t)?.available) {
      return t;
    }
  }
  return 'ORG';
}

/** One sentence saying whether the values shown are the person's own or come from a wider level. */
export function originView(resolvedFrom: string | null | undefined, rows: TierRowInfo[] | undefined): OriginView {
  const from = normaliseTier(resolvedFrom);
  if (from === 'DEFAULT') {
    return { tone: 'neutral', text: 'Using built-in defaults. Nothing has been saved at any level yet.' };
  }
  const mine = viewingTier(rows);
  if (from === mine) {
    return {
      tone: 'success',
      text: mine === 'ORG' ? 'Set for the whole school.' : `Overridden for ${SHORT[mine]}.`,
    };
  }
  return { tone: 'info', text: `Inherited from ${SHORT[from]}. Nothing is saved for ${SHORT[mine]} yet.` };
}

export function hasRow(rows: TierRowInfo[] | undefined, tier: ScopeTierName): boolean {
  return !!rows?.find((r) => r.tier === tier)?.exists;
}

/** Query string for a write. Empty for the default tier so the request is the one sent today. */
export function tierQuery(enabled: boolean, tier: ScopeTierName): string {
  return enabled && tier !== 'SESSION' ? `?tier=${tier}` : '';
}

export function writeConfirmMessage(tier: ScopeTierName, moduleCount: number): string {
  const what = moduleCount === 1 ? 'the values on this page' : `the values on this page (${moduleCount} groups)`;
  if (tier === 'ORG') {
    return `This saves ${what} for the whole school: every campus and every session. Campuses and sessions that already have their own values keep them. Saving a wider level cannot be undone with Discard, only by removing it or rolling back in History.`;
  }
  return `This saves ${what} for this campus in every session. Sessions that already have their own values keep them. Saving a wider level cannot be undone with Discard, only by removing it or rolling back in History.`;
}

export function removeConfirmMessage(tier: ScopeTierName): string {
  return `Remove the values saved for ${SHORT[tier]}? It will use the next wider level again, or the built-in defaults if there is none. This can be reversed from History.`;
}
