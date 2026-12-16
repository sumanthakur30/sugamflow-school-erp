/**
 * Role sets used by route guards. Kept in one place so the Settings registry and `app.routes.ts`
 * cannot drift apart (a unit test checks every registry page against its route).
 */
export const PLATFORM_ADMIN_ROLES = ['SHOP_OWNER', 'SUPER_ADMIN', 'ADMIN'];
export const CAMPUS_ADMIN_ROLES = [...PLATFORM_ADMIN_ROLES, 'PRINCIPAL'];
/** Mirrors school-common SchoolPermissions.CONFIG_ADMIN_ROLES (CSM-3). */
export const CONFIG_ADMIN_ROLES = [...CAMPUS_ADMIN_ROLES, 'OWNER', 'SCHOOL_OWNER', 'SCHOOL_ADMIN'];
export const SETTINGS_VIEW_ROLES = [...CAMPUS_ADMIN_ROLES, 'TEACHER', 'ACCOUNTANT', 'RECEPTION'];
export const STAFF_DASHBOARD_ROLES = [
  ...CAMPUS_ADMIN_ROLES,
  'SHOP_EMPLOYEE',
  'ACCOUNTANT',
  'ACCOUNTS',
  'FINANCE',
  'RECEPTION',
  'RECEPTIONIST',
  'LIBRARIAN',
  'TEACHER',
  'STAFF',
];
