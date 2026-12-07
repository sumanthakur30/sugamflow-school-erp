import {
  ModuleWorkspaceLink,
  ModuleWorkspaceSlotDef,
} from '../../shared/module-workspace/module-workspace.types';

export interface LibraryWorkspaceGateContext {
  /** FEATURE_LIBRARY via isEnabled. */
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
 * Library Module Workspace slots (PRE-HR+ Lib / D3c / D6c / D7a / D8a).
 * Single-route desk: Catalog / Issue / Issued / Workflow stay in-page tabs.
 * List = Library desk (sidebar primary). Empty Overview / Add / Reports /
 * Settings omitted — no summary API, no separate Add/Settings/report routes
 * (inline add-book + Settings Centre category only deep-links back here).
 */
export function buildLibraryWorkspaceSlots(
  ctx: LibraryWorkspaceGateContext,
): ModuleWorkspaceSlotDef[] {
  const library = ctx.isEnabled('FEATURE_LIBRARY');
  const list: ModuleWorkspaceLink[] = [];

  push(list, library, {
    id: 'library',
    label: 'Library',
    path: '/admin/library',
  });

  return [
    { id: 'overview', items: [] },
    { id: 'list', items: list },
    { id: 'add', items: [] },
    { id: 'reports', items: [] },
    { id: 'settings', items: [] },
  ];
}

export const LIBRARY_WORKSPACE_MODULE_PATH = '/admin/library';
export const LIBRARY_WORKSPACE_MODULE_LABEL = 'Library';
