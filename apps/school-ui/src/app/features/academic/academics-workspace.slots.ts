import { canManageAcademicStructure } from '../../core/academic-access.util';
import {
  ModuleWorkspaceLink,
  ModuleWorkspaceSlotDef,
} from '../../shared/module-workspace/module-workspace.types';

/** Mirrors nav-catalog Timetable roles. */
const TIMETABLE_ROLES = new Set(['SHOP_OWNER', 'SUPER_ADMIN', 'ADMIN', 'PRINCIPAL']);

/** Mirrors nav-catalog Calendar roles. */
const CALENDAR_ROLES = new Set([
  'SHOP_OWNER',
  'SUPER_ADMIN',
  'ADMIN',
  'PRINCIPAL',
  'TEACHER',
  'STAFF',
]);

/** Mirrors nav-catalog Online Classes roles. */
const ONLINE_CLASS_ROLES = new Set([
  'SHOP_OWNER',
  'SUPER_ADMIN',
  'ADMIN',
  'PRINCIPAL',
  'TEACHER',
  'STAFF',
]);

export interface AcademicsWorkspaceGateContext {
  /** FEATURE_LMS (and other flags via isEnabled). */
  isEnabled: (feature: string | undefined | null) => boolean;
  role: string | null | undefined;
  /** Used with role for Academic Structure (MANAGE_ACADEMIC_STRUCTURE / access:any). */
  permissions?: readonly string[];
  /** Institution preset — College desk only when `college`. */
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

/**
 * Academics Module Workspace slots (PRE-ACAD / D3c / D6c).
 * CSR expandable desk = List/structure primary; Timetable/Calendar are sibling List items.
 * Empty slots omitted by `sf-module-workspace`. No invented destinations; do not re-open CSR D1–D5.
 */
export function buildAcademicsWorkspaceSlots(
  ctx: AcademicsWorkspaceGateContext,
): ModuleWorkspaceSlotDef[] {
  const lms = ctx.isEnabled('FEATURE_LMS');
  const structure = canManageAcademicStructure(ctx.role, ctx.permissions ?? []);
  const timetable = roleOk(ctx.role, TIMETABLE_ROLES);
  const calendar = roleOk(ctx.role, CALENDAR_ROLES);
  const online = roleOk(ctx.role, ONLINE_CLASS_ROLES);
  const college = String(ctx.preset || '')
    .trim()
    .toLowerCase() === 'college';

  const list: ModuleWorkspaceLink[] = [];

  // Canonical List = CSR Class & Section Management desk (sidebar primary).
  push(list, structure, {
    id: 'structure',
    label: 'Academic Structure',
    path: '/admin/academic',
  });
  // Timetable + Calendar as sibling List desks (PRE-ACAD).
  push(list, timetable, {
    id: 'timetable',
    label: 'Timetable',
    path: '/admin/timetable',
  });
  push(list, calendar, {
    id: 'calendar',
    label: 'Calendar',
    path: '/admin/school-calendar',
  });
  push(list, college, {
    id: 'college',
    label: 'College',
    path: '/admin/college',
  });
  push(list, lms, {
    id: 'lms',
    label: 'LMS',
    path: '/admin/lms',
  });
  push(list, lms, {
    id: 'classroom',
    label: 'Classroom',
    path: '/admin/classroom',
  });
  push(list, online, {
    id: 'online-classes',
    label: 'Online Classes',
    path: '/admin/online-classes',
  });

  return [
    { id: 'overview', items: [] },
    { id: 'list', items: list },
    { id: 'add', items: [] },
    { id: 'reports', items: [] },
    { id: 'settings', items: [] },
  ];
}

export const ACADEMICS_WORKSPACE_MODULE_PATH = '/admin/academic';
export const ACADEMICS_WORKSPACE_MODULE_LABEL = 'Academics';
