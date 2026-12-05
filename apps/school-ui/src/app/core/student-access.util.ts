import { roleKey } from './role-label';

/** Mirrors school-common {@code SchoolPermissions.CONFIG_ADMIN_ROLES}. */
const CONFIG_ADMIN_ROLES = new Set([
  'SHOP_OWNER',
  'SUPER_ADMIN',
  'ADMIN',
  'PRINCIPAL',
  'OWNER',
  'SCHOOL_OWNER',
  'SCHOOL_ADMIN',
]);

const PORTAL_ROLES = new Set(['PARENT', 'GUARDIAN', 'STUDENT']);

/**
 * SPM-9 / D12 — mirrors {@code SchoolPermissions.canManageStudents}.
 * Config admins qualify; other staff need {@code MANAGE_STUDENTS}; portal personas never do.
 */
export function canManageStudents(
  role: string | null | undefined,
  permissions: readonly string[] = [],
): boolean {
  const r = roleKey(role);
  if (!r || PORTAL_ROLES.has(r)) {
    return false;
  }
  if (CONFIG_ADMIN_ROLES.has(r)) {
    return true;
  }
  const held = new Set(permissions.map((p) => String(p).trim().toUpperCase()).filter(Boolean));
  return held.has('MANAGE_STUDENTS');
}
