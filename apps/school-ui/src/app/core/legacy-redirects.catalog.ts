/**
 * Pure redirect / alias catalogs for Module Workspace URL compatibility (D5a).
 * Kept free of Angular DI so unit smoke specs can import them without TestBed.
 */

/** Finance desk aliases → `?tab=` on `/admin/finance-workspace`. */
export const FINANCE_WORKSPACE_ALIASES: ReadonlyArray<{ path: string; tab: string }> = [
  { path: 'admin/fee', tab: 'collection' },
  { path: 'admin/fees', tab: 'collection' },
  { path: 'admin/fee-desk', tab: 'dues' },
  { path: 'admin/finance', tab: 'payments' },
  { path: 'admin/income-expense', tab: 'income-expense' },
  { path: 'admin/settings/fees', tab: 'structure' },
];

/** Simple path → redirectTo pairs (excludes encoded-query matcher). */
export const LEGACY_PATH_REDIRECTS: ReadonlyArray<{ path: string; redirectTo: string }> = [
  { path: 'admin/fee-counter', redirectTo: 'admin/finance-workspace' },
  { path: 'admin/exam-bulk', redirectTo: 'admin/exam' },
  { path: 'admin/transport-desk', redirectTo: 'admin/transport' },
];
