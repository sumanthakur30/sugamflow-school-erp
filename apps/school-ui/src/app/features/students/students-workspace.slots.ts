import {
  ModuleWorkspaceLink,
  ModuleWorkspaceSlotDef,
} from '../../shared/module-workspace/module-workspace.types';

/** Admin roles that see ID Cards / TC / Import / Privacy (mirrors nav-catalog). */
const REPORT_ADMIN_ROLES = new Set([
  'SHOP_OWNER',
  'SUPER_ADMIN',
  'ADMIN',
  'PRINCIPAL',
  'OWNER',
  'SCHOOL_OWNER',
  'SCHOOL_ADMIN',
]);

const PRIVACY_ADMIN_ROLES = new Set([...REPORT_ADMIN_ROLES]);

export interface StudentsWorkspaceGateContext {
  /** FEATURE_STUDENT_MASTER (and other flags via isEnabled). */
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
 * Students Module Workspace slots (PRE-STU / D4a / D6a / D7a / D8a).
 * Empty slots are omitted by `sf-module-workspace`. No invented destinations.
 */
export function buildStudentsWorkspaceSlots(
  ctx: StudentsWorkspaceGateContext,
): ModuleWorkspaceSlotDef[] {
  const studentMaster = ctx.isEnabled('FEATURE_STUDENT_MASTER');
  const lifecycle = ctx.isEnabled('FEATURE_ACADEMIC_LIFECYCLE');
  const reportBuilder = ctx.isEnabled('FEATURE_REPORT_BUILDER');
  const reportAdmin = roleOk(ctx.role, REPORT_ADMIN_ROLES);
  const privacyAdmin = roleOk(ctx.role, PRIVACY_ADMIN_ROLES);

  const overview: ModuleWorkspaceLink[] = [];
  const list: ModuleWorkspaceLink[] = [];
  const add: ModuleWorkspaceLink[] = [];
  const reports: ModuleWorkspaceLink[] = [];
  const settings: ModuleWorkspaceLink[] = [];

  // D6a — Overview uses existing directory summary surface (same route + slot query).
  push(overview, studentMaster, {
    id: 'directory-pulse',
    label: 'Directory pulse',
    path: '/admin/student-directory',
    queryParams: { slot: 'overview' },
  });

  push(list, studentMaster, {
    id: 'directory',
    label: 'Directory',
    path: '/admin/student-directory',
  });
  push(list, studentMaster, {
    id: 'parents',
    label: 'Parents',
    path: '/admin/parents',
  });
  push(list, studentMaster, {
    id: 'wellness',
    label: 'Health & discipline',
    path: '/admin/students/wellness',
  });
  push(list, studentMaster, {
    id: 'gate-pass',
    label: 'Gate pass',
    path: '/admin/gate-pass',
  });
  push(list, studentMaster, {
    id: 'leave',
    label: 'Leave',
    path: '/admin/leave',
  });

  push(add, studentMaster, {
    id: 'admit',
    label: 'Add student',
    path: '/admin/students',
    queryParams: { add: '1' },
  });
  push(add, studentMaster && reportAdmin, {
    id: 'import',
    label: 'Import Workbench',
    path: '/admin/import',
  });

  // UDISE+ file download stays a Directory overflow action (existing API).
  // Reports slot only deep-links real report desks (D8a).
  push(reports, studentMaster, {
    id: 'class-gender',
    label: 'Boys and Girls',
    path: '/admin/reports/class-gender',
  });
  push(reports, reportBuilder && reportAdmin, {
    id: 'id-cards',
    label: 'ID Card Management',
    path: '/admin/id-cards',
  });
  push(reports, reportBuilder && reportAdmin, {
    id: 'transfer-certificate',
    label: 'Transfer Certificate',
    path: '/admin/reports',
    queryParams: { template: 'transfer_certificate' },
  });
  push(reports, lifecycle, {
    id: 'promotion',
    label: 'Promotion',
    path: '/admin/lifecycle',
  });

  push(settings, studentMaster && privacyAdmin, {
    id: 'privacy',
    label: 'Student privacy',
    path: '/admin/privacy',
  });
  push(settings, studentMaster, {
    id: 'udise-columns',
    label: 'UDISE+ columns',
    path: '/admin/udise-export',
  });
  // D7a — deep-link Settings Centre editors (no forked list/form UIs).
  push(settings, studentMaster && privacyAdmin, {
    id: 'list-tables',
    label: 'List & table config',
    path: '/admin/settings/list_tables',
  });
  push(settings, studentMaster && privacyAdmin, {
    id: 'form-layouts',
    label: 'Form layout config',
    path: '/admin/settings/form_layouts',
  });

  return [
    { id: 'overview', items: overview },
    { id: 'list', items: list },
    { id: 'add', items: add },
    { id: 'reports', items: reports },
    { id: 'settings', items: settings },
  ];
}

export const STUDENTS_WORKSPACE_MODULE_PATH = '/admin/student-directory';
export const STUDENTS_WORKSPACE_MODULE_LABEL = 'Students';
