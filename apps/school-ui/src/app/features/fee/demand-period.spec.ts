import {
  defaultDemandPeriodKey,
  normalizeSessionStartMonth,
  sessionStartYearFromId,
} from './demand-period';

describe('demand period defaults (FF-6 / D6)', () => {
  it('parses academic session start year', () => {
    expect(sessionStartYearFromId('2025-26')).toBe(2025);
    expect(sessionStartYearFromId('2026-2027')).toBe(2026);
    expect(sessionStartYearFromId('')).toBe(null);
    expect(sessionStartYearFromId(null)).toBe(null);
  });

  it('normalizes session start month with April fallback', () => {
    expect(normalizeSessionStartMonth(6)).toBe(6);
    expect(normalizeSessionStartMonth(0)).toBe(4);
    expect(normalizeSessionStartMonth(undefined)).toBe(4);
  });

  it('defaults to now when calendar is past session start (not stuck on April)', () => {
    const dec2026 = new Date(2026, 11, 5); // Dec 2026
    expect(
      defaultDemandPeriodKey({
        sessionStartMonth: 4,
        academicSessionId: '2025-26',
        now: dec2026,
      }),
    ).toBe('2026-12');
  });

  it('uses session start month when now is before the session opens', () => {
    const feb2026 = new Date(2026, 1, 10); // Feb 2026
    expect(
      defaultDemandPeriodKey({
        sessionStartMonth: 4,
        academicSessionId: '2026-27',
        now: feb2026,
      }),
    ).toBe('2026-04');
  });

  it('falls back to April start when settings omit the month', () => {
    const may2026 = new Date(2026, 4, 1);
    expect(defaultDemandPeriodKey({ now: may2026, academicSessionId: '2026-27' })).toBe(
      '2026-05',
    );
  });
});
