import {
  ModuleWorkspaceLink,
  ModuleWorkspaceSlotDef,
} from '../../shared/module-workspace/module-workspace.types';

export interface InventoryWorkspaceGateContext {
  /** FEATURE_INVENTORY / FEATURE_OPS_DEPTH via isEnabled. */
  isEnabled: (feature: string | undefined | null) => boolean;
}

function push(
  items: ModuleWorkspaceLink[],
  enabled: boolean,
  link: ModuleWorkspaceLink,
): void {
  if (enabled) items.push(link);
}

/**
 * Inventory Module Workspace slots (PRE-HR+ Inv / D3c / D6c / D7a / D8a).
 * List = Inventory desk (sidebar primary) + Add-ons sibling.
 * Settings = Ops Depth (Settings Centre inventory category deep-link — D7a).
 * Empty Overview / Add / Reports omitted — summary KPIs stay on the Inventory
 * List page; item/asset add is inline; no Inventory-owned report desk.
 */
export function buildInventoryWorkspaceSlots(
  ctx: InventoryWorkspaceGateContext,
): ModuleWorkspaceSlotDef[] {
  const inventory = ctx.isEnabled('FEATURE_INVENTORY');
  const opsDepth = ctx.isEnabled('FEATURE_OPS_DEPTH');

  const list: ModuleWorkspaceLink[] = [];
  const settings: ModuleWorkspaceLink[] = [];

  push(list, inventory, {
    id: 'inventory',
    label: 'Inventory',
    path: '/admin/inventory',
  });
  // Add-ons is ungated in nav-catalog / routes (always available).
  push(list, true, {
    id: 'addons',
    label: 'Add-ons',
    path: '/admin/addons',
  });

  push(settings, opsDepth, {
    id: 'ops-depth',
    label: 'Ops Depth',
    path: '/admin/ops',
  });

  return [
    { id: 'overview', items: [] },
    { id: 'list', items: list },
    { id: 'add', items: [] },
    { id: 'reports', items: [] },
    { id: 'settings', items: settings },
  ];
}

export const INVENTORY_WORKSPACE_MODULE_PATH = '/admin/inventory';
export const INVENTORY_WORKSPACE_MODULE_LABEL = 'Inventory & Assets';
