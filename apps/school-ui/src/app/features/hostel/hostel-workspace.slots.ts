import {
  ModuleWorkspaceLink,
  ModuleWorkspaceSlotDef,
} from '../../shared/module-workspace/module-workspace.types';

export interface HostelWorkspaceGateContext {
  /** FEATURE_HOSTEL via isEnabled. */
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
 * Hostel Module Workspace slots (PRE-HR+ Hst / D3c / D6c / D7a / D8a).
 * Single-route desk: Beds / Allocate / Occupancies / Workflow stay in-page tabs.
 * List = Hostel desk (sidebar primary). Empty Overview / Add / Reports /
 * Settings omitted — no summary API, no separate Add/Settings/report routes
 * (inline add-bed + Settings Centre / Reports Hub categories only deep-link
 * back here).
 */
export function buildHostelWorkspaceSlots(
  ctx: HostelWorkspaceGateContext,
): ModuleWorkspaceSlotDef[] {
  const hostel = ctx.isEnabled('FEATURE_HOSTEL');
  const list: ModuleWorkspaceLink[] = [];

  push(list, hostel, {
    id: 'hostel',
    label: 'Hostel',
    path: '/admin/hostel',
  });

  return [
    { id: 'overview', items: [] },
    { id: 'list', items: list },
    { id: 'add', items: [] },
    { id: 'reports', items: [] },
    { id: 'settings', items: [] },
  ];
}

export const HOSTEL_WORKSPACE_MODULE_PATH = '/admin/hostel';
export const HOSTEL_WORKSPACE_MODULE_LABEL = 'Hostel';
