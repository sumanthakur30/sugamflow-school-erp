import {
  ModuleWorkspaceLink,
  ModuleWorkspaceSlotDef,
} from '../../shared/module-workspace/module-workspace.types';

/** Mirrors nav-catalog / route roles for Messages + WhatsApp (CAMPUS_ADMIN). */
const COMMS_ADMIN_ROLES = new Set([
  'SHOP_OWNER',
  'SUPER_ADMIN',
  'ADMIN',
  'PRINCIPAL',
]);

/** Mirrors route roles for Website CMS (PLATFORM_ADMIN — no PRINCIPAL). */
const CMS_ADMIN_ROLES = new Set(['SHOP_OWNER', 'SUPER_ADMIN', 'ADMIN']);

export interface CommsWorkspaceGateContext {
  /** FEATURE_COMMS_HUB / FEATURE_WEBSITE_CMS via isEnabled. */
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
 * Communication Module Workspace slots (PRE-HR+ Comm / D3c / D6c / D7a / D8a).
 * Messages = List primary; WhatsApp · Website CMS · My tickets are List siblings.
 * Report issue → Add. Notices (Notification Engine) → Settings.
 * Empty Overview / Reports omitted (no Comm summary API or report desks).
 */
export function buildCommsWorkspaceSlots(
  ctx: CommsWorkspaceGateContext,
): ModuleWorkspaceSlotDef[] {
  const commsHub = ctx.isEnabled('FEATURE_COMMS_HUB');
  const websiteCms = ctx.isEnabled('FEATURE_WEBSITE_CMS');
  const commsAdmin = roleOk(ctx.role, COMMS_ADMIN_ROLES);
  const cmsAdmin = roleOk(ctx.role, CMS_ADMIN_ROLES);

  const list: ModuleWorkspaceLink[] = [];
  const add: ModuleWorkspaceLink[] = [];
  const settings: ModuleWorkspaceLink[] = [];

  // Canonical List = Messages / Comms Hub (sidebar primary).
  push(list, commsHub && commsAdmin, {
    id: 'messages',
    label: 'Messages',
    path: '/admin/comms',
  });
  push(list, commsHub && commsAdmin, {
    id: 'whatsapp',
    label: 'WhatsApp',
    path: '/admin/whatsapp',
  });
  push(list, websiteCms && cmsAdmin, {
    id: 'website-cms',
    label: 'Website CMS',
    path: '/admin/website-cms',
  });
  // Support tickets are ungated in nav-catalog / routes (always available).
  push(list, true, {
    id: 'my-tickets',
    label: 'My tickets',
    path: '/admin/support/tickets',
  });

  push(add, true, {
    id: 'report-issue',
    label: 'Report issue',
    path: '/admin/support/new',
  });

  // Notices = existing Notification Engine channel-routing desk (D7a).
  push(settings, true, {
    id: 'notices',
    label: 'Notices',
    path: '/admin/notifications',
  });

  return [
    { id: 'overview', items: [] },
    { id: 'list', items: list },
    { id: 'add', items: add },
    { id: 'reports', items: [] },
    { id: 'settings', items: settings },
  ];
}

export const COMMS_WORKSPACE_MODULE_PATH = '/admin/comms';
export const COMMS_WORKSPACE_MODULE_LABEL = 'Communication';
