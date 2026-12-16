import {
  TierRowInfo,
  hasRow,
  normaliseTier,
  originView,
  removeConfirmMessage,
  tierOptions,
  tierQuery,
  viewingTier,
  writeConfirmMessage,
} from './scope-tier';

const rows = (session: boolean, campus: boolean, org: boolean, avail = { s: true, c: true }): TierRowInfo[] => [
  { tier: 'SESSION', available: avail.s, exists: session },
  { tier: 'CAMPUS', available: avail.c, exists: campus },
  { tier: 'ORG', available: true, exists: org },
];

describe('scope tier wording', () => {
  it('treats BRANCH as the campus level', () => {
    expect(normaliseTier('BRANCH')).toBe('CAMPUS');
    expect(normaliseTier('session')).toBe('SESSION');
    expect(normaliseTier('DEFAULT')).toBe('DEFAULT');
    expect(normaliseTier(undefined)).toBe('DEFAULT');
  });

  it('says a value is overridden when it comes from the narrowest level in view', () => {
    expect(originView('SESSION', rows(true, true, true)).text).toBe('Overridden for this campus and session.');
    expect(originView('SESSION', rows(true, true, true)).tone).toBe('success');
  });

  it('says a value is inherited when it comes from a wider level', () => {
    const v = originView('ORG', rows(false, false, true));
    expect(v.tone).toBe('info');
    expect(v.text).toContain('Inherited from the whole school');
    expect(originView('BRANCH', rows(false, true, true)).text).toContain('Inherited from this campus');
  });

  it('treats the campus row as the own level when no session is selected', () => {
    const noSession = rows(false, true, true, { s: false, c: true });
    expect(viewingTier(noSession)).toBe('CAMPUS');
    expect(originView('BRANCH', noSession).text).toBe('Overridden for this campus.');
  });

  it('reports defaults when nothing is stored', () => {
    expect(originView('DEFAULT', rows(false, false, false)).tone).toBe('neutral');
  });

  it('switches off levels the context cannot use', () => {
    const opts = tierOptions(rows(false, false, false, { s: false, c: false }));
    expect(opts.map((o) => o.disabled)).toEqual([true, true, false]);
    expect(tierOptions(undefined).map((o) => o.disabled)).toEqual([false, true, true]);
  });

  it('sends nothing extra for the default level, or when the switch is off', () => {
    expect(tierQuery(true, 'SESSION')).toBe('');
    expect(tierQuery(false, 'ORG')).toBe('');
    expect(tierQuery(true, 'ORG')).toBe('?tier=ORG');
    expect(tierQuery(true, 'CAMPUS')).toBe('?tier=CAMPUS');
  });

  it('knows which levels hold a row', () => {
    expect(hasRow(rows(false, true, false), 'CAMPUS')).toBe(true);
    expect(hasRow(rows(false, true, false), 'ORG')).toBe(false);
    expect(hasRow(undefined, 'ORG')).toBe(false);
  });

  it('spells out the reach of a wider save and of a removal', () => {
    expect(writeConfirmMessage('ORG', 1)).toContain('every campus and every session');
    expect(writeConfirmMessage('CAMPUS', 2)).toContain('2 groups');
    expect(removeConfirmMessage('CAMPUS')).toContain('this campus');
  });
});
