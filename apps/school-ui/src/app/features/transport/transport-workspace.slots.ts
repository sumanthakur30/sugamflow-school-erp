import {
  ModuleWorkspaceLink,
  ModuleWorkspaceSlotDef,
} from '../../shared/module-workspace/module-workspace.types';

export interface TransportWorkspaceGateContext {
  /** FEATURE_TRANSPORT via isEnabled. */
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
 * Transport Module Workspace slots (PRE-HR+ Trn / D3c / D6c / D7a / D8a).
 * Single-route desk: Routes / Assign / Assignments / Workflow stay in-page tabs.
 * List = Transport desk (sidebar primary). Empty Overview / Add / Reports /
 * Settings omitted — no summary API, no separate Add/Settings/report routes
 * (inline add-route + Settings Centre category only deep-links back here).
 */
export function buildTransportWorkspaceSlots(
  ctx: TransportWorkspaceGateContext,
): ModuleWorkspaceSlotDef[] {
  const transport = ctx.isEnabled('FEATURE_TRANSPORT');
  const list: ModuleWorkspaceLink[] = [];

  push(list, transport, {
    id: 'transport',
    label: 'Transport',
    path: '/admin/transport',
  });

  return [
    { id: 'overview', items: [] },
    { id: 'list', items: list },
    { id: 'add', items: [] },
    { id: 'reports', items: [] },
    { id: 'settings', items: [] },
  ];
}

export const TRANSPORT_WORKSPACE_MODULE_PATH = '/admin/transport';
export const TRANSPORT_WORKSPACE_MODULE_LABEL = 'Transport';
