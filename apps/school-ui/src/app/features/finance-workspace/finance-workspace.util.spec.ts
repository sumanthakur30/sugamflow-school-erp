import { FINANCE_TABS, resolveFinanceTab, visibleFinanceTabs } from './finance-workspace.util';

describe('finance workspace tabs', () => {
  it('covers every existing finance page and keeps its address', () => {
    expect(FINANCE_TABS.map((t) => t.legacyPath)).toEqual([
      '/admin/fee',
      '/admin/fee-desk',
      '/admin/finance',
      '/admin/income-expense',
      '/admin/settings/fees',
    ]);
  });

  it('uses the same permission rules as the finance menu', () => {
    const only = (codes?: string[] | null) => !codes?.length;
    const keys = visibleFinanceTabs(() => true, only).map((t) => t.key);
    expect(keys).toEqual(['income-expense', 'structure']);
    expect(visibleFinanceTabs(() => true, () => true).length).toBe(5);
  });

  it('hides tabs whose feature is off', () => {
    expect(visibleFinanceTabs(() => false, () => true)).toEqual([]);
  });

  it('falls back to the first visible tab for unknown or hidden names', () => {
    const tabs = visibleFinanceTabs(() => true, () => true);
    expect(resolveFinanceTab('payments', tabs)?.key).toBe('payments');
    expect(resolveFinanceTab('nope', tabs)?.key).toBe('collection');
    expect(resolveFinanceTab(null, tabs)?.key).toBe('collection');
    expect(resolveFinanceTab('payments', [])).toBe(null);
  });
});
