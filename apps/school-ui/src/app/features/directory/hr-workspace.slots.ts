import {
  ModuleWorkspaceLink,
  ModuleWorkspaceSlotDef,
} from '../../shared/module-workspace/module-workspace.types';

/** Mirrors nav-catalog / route roles for Add Staff, Invite login, Staff access. */
const STAFF_ADMIN_ROLES = new Set([
  'SHOP_OWNER',
  'SUPER_ADMIN',
  'ADMIN',
  'PRINCIPAL',
]);

export interface HrWorkspaceGateContext {
  /** FEATURE_STAFF_MASTER / FEATURE_PAYROLL / FEATURE_STUDENT_MASTER via isEnabled. */
  isEnabled: (feature: string | undefined | null) => boolean;
  role: string | null | undefined;
  /** MANAGE_STAFF / MANAGE_FINANCE via hasAnyPermission — empty codes = allowed. */
  hasAnyPermission: (codes?: string[] | null) => boolean;
  /** Institution preset — Staff vs Faculty label. */
  preset?: string | null;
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

function staffListLabel(preset: string | null | undefined): string {
  const key = String(preset || '')
    .trim()
    .toLowerCase();
  return key === 'college' ? 'Faculty' : 'Staff';
}

/**
 * HR & Staff Module Workspace slots (PRE-HR / D3c / D6c / D7a / D8a).
 * Staff directory = List primary; Payroll + App users are List siblings.
 * Add Staff / Invite login → Add. Staff access → Settings.
 * Empty Overview / Reports omitted (no HR summary API or report desks).
 */
export function buildHrWorkspaceSlots(ctx: HrWorkspaceGateContext): ModuleWorkspaceSlotDef[] {
  const staffMaster = ctx.isEnabled('FEATURE_STAFF_MASTER');
  const payroll = ctx.isEnabled('FEATURE_PAYROLL');
  const studentMaster = ctx.isEnabled('FEATURE_STUDENT_MASTER');
  const staffAdmin = roleOk(ctx.role, STAFF_ADMIN_ROLES);
  const manageStaff = ctx.hasAnyPermission(['MANAGE_STAFF']);
  const manageFinance = ctx.hasAnyPermission(['MANAGE_FINANCE']);
  const staffManage = staffMaster && staffAdmin && manageStaff;

  const list: ModuleWorkspaceLink[] = [];
  const add: ModuleWorkspaceLink[] = [];
  const settings: ModuleWorkspaceLink[] = [];

  // Canonical List = Staff / Faculty directory (sidebar primary).
  push(list, staffMaster, {
    id: 'staff',
    label: staffListLabel(ctx.preset),
    path: '/admin/staff-directory',
  });
  push(list, payroll && manageFinance, {
    id: 'payroll',
    label: 'Payroll',
    path: '/admin/payroll',
  });
  // App users lives in the HR sidebar group (nav-groups) with FEATURE_STUDENT_MASTER.
  push(list, studentMaster, {
    id: 'app-users',
    label: 'App users',
    path: '/admin/app-users',
  });

  push(add, staffManage, {
    id: 'add-staff',
    label: 'Add Staff',
    path: '/admin/staff-directory/add',
  });
  push(add, staffManage, {
    id: 'invite-login',
    label: 'Invite login',
    path: '/admin/staff-directory/invite',
  });

  // Staff access is the existing HR access-control desk (D7a).
  push(settings, staffManage, {
    id: 'staff-access',
    label: 'Staff access',
    path: '/admin/staff-access',
  });

  return [
    { id: 'overview', items: [] },
    { id: 'list', items: list },
    { id: 'add', items: add },
    { id: 'reports', items: [] },
    { id: 'settings', items: settings },
  ];
}

export const HR_WORKSPACE_MODULE_PATH = '/admin/staff-directory';
export const HR_WORKSPACE_MODULE_LABEL = 'HR & Staff';
