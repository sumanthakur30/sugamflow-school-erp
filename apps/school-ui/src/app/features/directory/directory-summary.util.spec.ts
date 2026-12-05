import { bindDirectorySummary, hasInventedFeeKpis } from './directory-summary.util';

describe('directory-summary.util', () => {
  it('binds real summary counts and leaves missing keys null', () => {
    const kpis = bindDirectorySummary({
      total: 12,
      active: 10,
      boys: 6,
      girls: 4,
      newAdmissions: 2,
    });
    expect(kpis.total).toBe(12);
    expect(kpis.active).toBe(10);
    expect(kpis.boys).toBe(6);
    expect(kpis.girls).toBe(4);
    expect(kpis.newAdmissions).toBe(2);
    expect(kpis.inactive).toBe(null);
    expect(kpis.tcIssued).toBe(null);
    expect(kpis.alumni).toBe(null);
  });

  it('does not invent zero fillers for omitted KPI fields', () => {
    const kpis = bindDirectorySummary({});
    expect(kpis.total).toBe(null);
    expect(kpis.boys).toBe(null);
    expect(kpis.newAdmissions).toBe(null);
  });

  it('flags invented fee / birthday KPI keys (D7 guardrail)', () => {
    expect(hasInventedFeeKpis({ total: 1 })).toBeFalse();
    expect(hasInventedFeeKpis({ feePending: 0 })).toBeTrue();
    expect(hasInventedFeeKpis({ birthdayToday: 3 })).toBeTrue();
  });
});
