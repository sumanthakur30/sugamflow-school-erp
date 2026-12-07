/**
 * PRE-SHELL — shared Module Workspace model (D2a).
 * Slots with no items are omitted from the sub-nav (never invent screens).
 */

export const MODULE_WORKSPACE_SLOT_ORDER = [
  'overview',
  'list',
  'add',
  'reports',
  'settings',
] as const;

export type ModuleWorkspaceSlotId = (typeof MODULE_WORKSPACE_SLOT_ORDER)[number];

export const MODULE_WORKSPACE_SLOT_LABELS: Record<ModuleWorkspaceSlotId, string> = {
  overview: 'Overview',
  list: 'List',
  add: 'Add',
  reports: 'Reports',
  settings: 'Settings',
};

/** One deep-link or in-workspace destination inside a slot. */
export interface ModuleWorkspaceLink {
  id: string;
  label: string;
  path: string;
  queryParams?: Record<string, string>;
}

/**
 * Slot definition. Pass `items: []` (or omit the slot) to hide it from the strip.
 * Callers must already apply feature / role / permission gates — this chrome only omits empties.
 */
export interface ModuleWorkspaceSlotDef {
  id: ModuleWorkspaceSlotId;
  /** Override the default Overview / List / … label when a module needs a softer name. */
  label?: string;
  items: ModuleWorkspaceLink[];
}

/** Active chrome published to the shell for Module › Slot breadcrumbs. */
export interface ModuleWorkspaceChromeState {
  moduleLabel: string;
  modulePath?: string;
  moduleQueryParams?: Record<string, string>;
  slotId: ModuleWorkspaceSlotId;
  slotLabel: string;
}
