import {
  FINANCE_WORKSPACE_ALIASES,
  LEGACY_PATH_REDIRECTS,
} from './legacy-redirects.catalog';
import { mergeWorkspaceQueryParams } from './workspace-redirect';

describe('legacy redirects + finance aliases (PRE-POLISH / D5a smoke)', () => {
  it('keeps path redirects for fee-counter, exam-bulk, and transport-desk', () => {
    expect(LEGACY_PATH_REDIRECTS).toEqual([
      { path: 'admin/fee-counter', redirectTo: 'admin/finance-workspace' },
      { path: 'admin/exam-bulk', redirectTo: 'admin/exam' },
      { path: 'admin/transport-desk', redirectTo: 'admin/transport' },
    ]);
  });

  it('lists finance workspace aliases with fixed tab keys used by app.routes', () => {
    expect(FINANCE_WORKSPACE_ALIASES.map((a) => a.path)).toEqual([
      'admin/fee',
      'admin/fees',
      'admin/fee-desk',
      'admin/finance',
      'admin/income-expense',
      'admin/settings/fees',
    ]);
    expect(FINANCE_WORKSPACE_ALIASES.map((a) => a.tab)).toEqual([
      'collection',
      'collection',
      'dues',
      'payments',
      'income-expense',
      'structure',
    ]);
  });

  it('merges inbound query into finance workspace tabs (fixed tab wins)', () => {
    for (const alias of FINANCE_WORKSPACE_ALIASES) {
      expect(
        mergeWorkspaceQueryParams({ admissionNo: 'A1', tab: 'stale' }, { tab: alias.tab }),
      ).toEqual({ admissionNo: 'A1', tab: alias.tab });
    }
  });
});
