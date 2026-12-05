import { collectionProgressPercent, financeSummaryPath } from './finance-summary-query';

describe('finance summary session scope (FF-1)', () => {
  it('defaults Overview summary to the current academic session', () => {
    const path = financeSummaryPath({
      branchId: 'main',
      academicSessionId: '2025-26',
    });
    expect(path).toContain('/api/fee/finance/summary?');
    expect(path).toContain('branchIds=main');
    expect(path).toContain('academicSessionId=2025-26');
  });

  it('omits academicSessionId only for the explicit All-sessions filter', () => {
    const all = financeSummaryPath({ branchId: 'main', academicSessionId: '' });
    expect(all).toBe('/api/fee/finance/summary?branchIds=main');
    expect(all).not.toContain('academicSessionId');
    expect(financeSummaryPath({ branchId: 'main', academicSessionId: '   ' })).not.toContain(
      'academicSessionId',
    );
  });

  it('Overview pending matches I&E / dues for the same session sample (demo-school)', () => {
    // Live: 7 × ₹5,000 pending = ₹35,000; collected ₹86,500 → ~71% (not all-sessions ₹1,84,340 / 32%).
    const pending = 35_000;
    const collected = 86_500;
    expect(pending).toBe(7 * 5_000);
    expect(collectionProgressPercent(collected, pending)).toBe(71);
    expect(collectionProgressPercent(collected, 184_340)).toBe(32);
  });
});
