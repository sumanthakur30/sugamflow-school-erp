import {
  ModuleWorkspaceLink,
  ModuleWorkspaceSlotDef,
} from '../../shared/module-workspace/module-workspace.types';
import { FINANCE_TABS, FinanceTab, FinanceTabKey } from './finance-workspace.util';

export interface FinanceWorkspaceGateContext {
  /** FEATURE_FEE via isEnabled. */
  isEnabled: (feature: string | undefined | null) => boolean;
  /** MANAGE_FINANCE (and other codes) via hasAnyPermission — empty codes = allowed. */
  hasAnyPermission: (codes?: string[] | null) => boolean;
}

function push(
  items: ModuleWorkspaceLink[],
  enabled: boolean,
  link: ModuleWorkspaceLink,
): void {
  if (enabled) items.push(link);
}

function canSeeTab(ctx: FinanceWorkspaceGateContext, tab: FinanceTab): boolean {
  return ctx.isEnabled(tab.feature) && ctx.hasAnyPermission(tab.permissions);
}

function tabLink(key: FinanceTabKey, label: string): ModuleWorkspaceLink {
  return {
    id: key,
    label,
    path: FINANCE_WORKSPACE_MODULE_PATH,
    queryParams: { tab: key },
  };
}

/**
 * Fees & Finance Module Workspace slots (PRE-FIN / D3c / D6c / D7a / D8a).
 * Maps existing Finance Workspace `?tab=` desks into shared Overview/List/Add/Reports/Settings
 * chrome without rewriting fee logic. Empty slots omitted by `sf-module-workspace`.
 *
 * Gate parity: FEATURE_FEE + MANAGE_FINANCE on collection / dues / payments;
 * FEATURE_FEE alone on income-expense / structure (same as FINANCE_TABS).
 */
export function buildFinanceWorkspaceSlots(
  ctx: FinanceWorkspaceGateContext,
): ModuleWorkspaceSlotDef[] {
  const byKey = new Map(FINANCE_TABS.map((tab) => [tab.key, tab]));
  const list: ModuleWorkspaceLink[] = [];
  const add: ModuleWorkspaceLink[] = [];
  const settings: ModuleWorkspaceLink[] = [];

  const collection = byKey.get('collection')!;
  const dues = byKey.get('dues')!;
  const payments = byKey.get('payments')!;
  const incomeExpense = byKey.get('income-expense')!;
  const structure = byKey.get('structure')!;

  // Canonical List = Fee Collection (sidebar / default tab primary).
  push(list, canSeeTab(ctx, collection), tabLink('collection', collection.label));
  push(list, canSeeTab(ctx, dues), tabLink('dues', dues.label));
  push(list, canSeeTab(ctx, payments), tabLink('payments', payments.label));
  push(list, canSeeTab(ctx, incomeExpense), tabLink('income-expense', incomeExpense.label));

  // Collect fee uses the existing collection desk `?new=1` create flow (no new Add page).
  push(add, canSeeTab(ctx, collection), {
    id: 'collect-fee',
    label: 'Collect fee',
    path: FINANCE_WORKSPACE_MODULE_PATH,
    queryParams: { tab: 'collection', new: '1' },
  });

  // Standard fees structure stays Settings (D7a — existing structure desk).
  push(settings, canSeeTab(ctx, structure), tabLink('structure', structure.label));

  return [
    { id: 'overview', items: [] },
    { id: 'list', items: list },
    { id: 'add', items: add },
    { id: 'reports', items: [] },
    { id: 'settings', items: settings },
  ];
}

export const FINANCE_WORKSPACE_MODULE_PATH = '/admin/finance-workspace';
export const FINANCE_WORKSPACE_MODULE_LABEL = 'Fees & Finance';
