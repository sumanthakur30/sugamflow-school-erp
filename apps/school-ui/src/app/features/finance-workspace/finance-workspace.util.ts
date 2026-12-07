export type FinanceTabKey = 'collection' | 'dues' | 'payments' | 'income-expense' | 'structure';

/**
 * Legacy shell heading (FF-2). PRE-FIN breadcrumbs use
 * `FINANCE_WORKSPACE_MODULE_LABEL` ("Fees & Finance") via sf-module-workspace.
 */
export const FINANCE_WORKSPACE_HEADING = 'Finance Workspace';

export interface FinanceTab {
  key: FinanceTabKey;
  label: string;
  /** Standalone page that already exists for this tab; redirects still land here. */
  legacyPath: string;
  feature: string;
  permissions?: string[];
}

/** Same feature and permission rules as the existing Finance menu items. */
export const FINANCE_TABS: FinanceTab[] = [
  { key: 'collection', label: 'Fee Collection', legacyPath: '/admin/fee', feature: 'FEATURE_FEE', permissions: ['MANAGE_FINANCE'] },
  { key: 'dues', label: 'Fee dues', legacyPath: '/admin/fee-desk', feature: 'FEATURE_FEE', permissions: ['MANAGE_FINANCE'] },
  { key: 'payments', label: 'Finance / Payments', legacyPath: '/admin/finance', feature: 'FEATURE_FEE', permissions: ['MANAGE_FINANCE'] },
  { key: 'income-expense', label: 'Income & Expense', legacyPath: '/admin/income-expense', feature: 'FEATURE_FEE' },
  { key: 'structure', label: 'Standard fees', legacyPath: '/admin/settings/fees', feature: 'FEATURE_FEE' },
];

export function visibleFinanceTabs(
  isEnabled: (feature: string) => boolean,
  hasAnyPermission: (codes?: string[] | null) => boolean,
): FinanceTab[] {
  return FINANCE_TABS.filter((tab) => isEnabled(tab.feature) && hasAnyPermission(tab.permissions));
}

/** Unknown or hidden tab names fall back to the first tab the user may see. */
export function resolveFinanceTab(requested: string | null | undefined, tabs: FinanceTab[]): FinanceTab | null {
  if (!tabs.length) return null;
  return tabs.find((t) => t.key === requested) ?? tabs[0];
}
