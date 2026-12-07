import {
  ModuleWorkspaceLink,
  ModuleWorkspaceSlotDef,
} from '../../shared/module-workspace/module-workspace.types';

/** Mirrors nav-catalog / route roles for Admission Form Settings (CAMPUS_ADMIN). */
const FORM_SETTINGS_ROLES = new Set([
  'SHOP_OWNER',
  'SUPER_ADMIN',
  'ADMIN',
  'PRINCIPAL',
]);

/** Settings Centre list/form editors — same admin set PRE-STU uses for config deep-links. */
const SETTINGS_CONFIG_ROLES = new Set([
  ...FORM_SETTINGS_ROLES,
  'OWNER',
  'SCHOOL_OWNER',
  'SCHOOL_ADMIN',
]);

export interface AdmissionsWorkspaceGateContext {
  /** FEATURE_ADMISSION (and other flags via isEnabled). */
  isEnabled: (feature: string | undefined | null) => boolean;
  role: string | null | undefined;
}

function roleOk(role: string | null | undefined, allowed: Set<string>): boolean {
  const key = String(role || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  return !!key && allowed.has(key);
}

function push(
  items: ModuleWorkspaceLink[],
  enabled: boolean,
  link: ModuleWorkspaceLink,
): void {
  if (enabled) items.push(link);
}

/**
 * Admissions Module Workspace slots (PRE-ADM / D3c / D6c / D7a).
 * Empty slots are omitted by `sf-module-workspace`. No invented destinations.
 * Overview / Reports omitted — no admissions summary or report desks (D6c / D8a).
 */
export function buildAdmissionsWorkspaceSlots(
  ctx: AdmissionsWorkspaceGateContext,
): ModuleWorkspaceSlotDef[] {
  const admission = ctx.isEnabled('FEATURE_ADMISSION');
  const formSettingsAdmin = roleOk(ctx.role, FORM_SETTINGS_ROLES);
  const settingsConfigAdmin = roleOk(ctx.role, SETTINGS_CONFIG_ROLES);

  const list: ModuleWorkspaceLink[] = [];
  const add: ModuleWorkspaceLink[] = [];
  const settings: ModuleWorkspaceLink[] = [];

  // Canonical List = Applications (sidebar primary); Enquiries stays a sibling desk.
  push(list, admission, {
    id: 'applications',
    label: 'Applications',
    path: '/admin/admission',
  });
  push(list, admission, {
    id: 'enquiries',
    label: 'Enquiries',
    path: '/admin/leads',
  });

  // Add-in-list — existing Applications create flow (?new=1).
  push(add, admission, {
    id: 'new-application',
    label: 'New Application',
    path: '/admin/admission',
    queryParams: { new: '1' },
  });

  // Form Settings + Merit live in Settings (D7a — existing pages, not forked editors).
  push(settings, admission && formSettingsAdmin, {
    id: 'form-settings',
    label: 'Form Settings',
    path: '/admin/admission/form-settings',
  });
  push(settings, admission, {
    id: 'merit-seats',
    label: 'Merit & seats',
    path: '/admin/admission/merit-seats',
  });
  // Deep-link Settings Centre list/form config (reuse; no forked UIs).
  push(settings, admission && settingsConfigAdmin, {
    id: 'list-tables',
    label: 'List & table config',
    path: '/admin/settings/list_tables',
  });
  push(settings, admission && settingsConfigAdmin, {
    id: 'form-layouts',
    label: 'Form layout config',
    path: '/admin/settings/form_layouts',
  });

  return [
    { id: 'overview', items: [] },
    { id: 'list', items: list },
    { id: 'add', items: add },
    { id: 'reports', items: [] },
    { id: 'settings', items: settings },
  ];
}

export const ADMISSIONS_WORKSPACE_MODULE_PATH = '/admin/admission';
export const ADMISSIONS_WORKSPACE_MODULE_LABEL = 'Admissions';
