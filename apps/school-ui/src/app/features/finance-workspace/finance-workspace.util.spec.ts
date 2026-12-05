import {
  FINANCE_TABS,
  FINANCE_WORKSPACE_HEADING,
  resolveFinanceTab,
  visibleFinanceTabs,
} from './finance-workspace.util';

describe('finance workspace tabs', () => {
  it('names the shell Finance Workspace', () => {
    expect(FINANCE_WORKSPACE_HEADING).toBe('Finance Workspace');
  });

  it('covers every existing finance page and keeps its address', () => {
    expect(FINANCE_TABS.map((t) => t.legacyPath)).toEqual([
      '/admin/fee',
      '/admin/fee-desk',
      '/admin/finance',
      '/admin/income-expense',
      '/admin/settings/fees',
    ]);
  });

  it('keeps five queryParam tab keys', () => {
    expect(FINANCE_TABS.map((t) => t.key)).toEqual([
      'collection',
      'dues',
      'payments',
      'income-expense',
      'structure',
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

  it('resolves each tab key from the queryParam and falls back for unknown names', () => {
    const tabs = visibleFinanceTabs(() => true, () => true);
    for (const key of ['collection', 'dues', 'payments', 'income-expense', 'structure'] as const) {
      expect(resolveFinanceTab(key, tabs)?.key).toBe(key);
    }
    expect(resolveFinanceTab('nope', tabs)?.key).toBe('collection');
    expect(resolveFinanceTab(null, tabs)?.key).toBe('collection');
    expect(resolveFinanceTab('payments', [])).toBe(null);
  });
});
