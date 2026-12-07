import {
  ModuleWorkspaceLink,
  ModuleWorkspaceSlotDef,
} from '../../shared/module-workspace/module-workspace.types';

/** Mirrors nav-catalog / route roles for Attendance Settings, Devices, Biometric. */
const ATTENDANCE_ADMIN_ROLES = new Set([
  'SHOP_OWNER',
  'SUPER_ADMIN',
  'ADMIN',
  'PRINCIPAL',
]);

export interface AttendanceWorkspaceGateContext {
  /** FEATURE_ATTENDANCE / FEATURE_OFFLINE_MODE via isEnabled. */
  isEnabled: (feature: string | undefined | null) => boolean;
  role: string | null | undefined;
  /** Optional staff sheet visibility (mirrors attendance tab / canViewStaffAttendance). */
  canViewStaffAttendance?: boolean;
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
 * Attendance Module Workspace slots (PRE-ATT / D3c / D6c / D7a / D8a).
 * Empty slots are omitted by `sf-module-workspace`. No invented destinations.
 * Overview / Add omitted — no summary API and mark-flow lives on the roster List (D6c).
 * Leave stays under Students (FEATURE_STUDENT_MASTER); not duplicated here.
 */
export function buildAttendanceWorkspaceSlots(
  ctx: AttendanceWorkspaceGateContext,
): ModuleWorkspaceSlotDef[] {
  const attendance = ctx.isEnabled('FEATURE_ATTENDANCE');
  const offline = ctx.isEnabled('FEATURE_OFFLINE_MODE');
  const admin = roleOk(ctx.role, ATTENDANCE_ADMIN_ROLES);
  const staffVisible = ctx.canViewStaffAttendance !== false;

  const list: ModuleWorkspaceLink[] = [];
  const reports: ModuleWorkspaceLink[] = [];
  const settings: ModuleWorkspaceLink[] = [];

  // Canonical List = student roster (sidebar primary).
  push(list, attendance, {
    id: 'roster',
    label: 'Attendance',
    path: '/admin/attendance',
  });
  push(list, attendance && staffVisible, {
    id: 'staff',
    label: 'Staff attendance',
    path: '/admin/attendance/staff',
  });
  push(list, attendance, {
    id: 'pending',
    label: 'Pending attendance',
    path: '/admin/attendance/pending',
  });

  // Percentage + register are existing report desks (D8a).
  push(reports, attendance, {
    id: 'percentage',
    label: 'Attendance percentage',
    path: '/admin/attendance/percentage',
  });
  push(reports, attendance, {
    id: 'register',
    label: 'Attendance register',
    path: '/admin/attendance/register',
  });

  // Settings + device/offline admin desks (D7a — existing pages).
  push(settings, attendance && admin, {
    id: 'settings',
    label: 'Attendance settings',
    path: '/admin/attendance/settings',
  });
  push(settings, attendance && admin, {
    id: 'devices',
    label: 'Attendance devices',
    path: '/admin/devices',
  });
  push(settings, attendance && admin, {
    id: 'biometric',
    label: 'Biometric attendance',
    path: '/admin/biometric',
  });
  push(settings, offline && admin, {
    id: 'offline',
    label: 'Offline attendance',
    path: '/admin/offline',
  });

  return [
    { id: 'overview', items: [] },
    { id: 'list', items: list },
    { id: 'add', items: [] },
    { id: 'reports', items: reports },
    { id: 'settings', items: settings },
  ];
}

export const ATTENDANCE_WORKSPACE_MODULE_PATH = '/admin/attendance';
export const ATTENDANCE_WORKSPACE_MODULE_LABEL = 'Attendance';
