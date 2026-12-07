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
 * CSM-3 / D6 — mirrors {@code SchoolPermissions.canManageAcademicStructure}.
 * Config admins qualify; other staff need {@code MANAGE_ACADEMIC_STRUCTURE}.
 * {@code MANAGE_ADMISSIONS} alone never qualifies. Portal personas never do.
 */
export function canManageAcademicStructure(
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
  return held.has('MANAGE_ACADEMIC_STRUCTURE');
}
