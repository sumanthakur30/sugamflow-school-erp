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

function normalizeRole(role: string | null | undefined): string {
  return String(role ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
}

/**
 * Mirrors the attendance-service guard on the staff attendance sheet. Pass the role carried by the
 * signed token, not a local portal overlay. A teacher needs MARK_ATTENDANCE; an empty permission
 * list is never enough, because the backend denies it too.
 */
export function canViewStaffAttendance(
  tokenRole: string | null | undefined,
  permissions: readonly string[],
): boolean {
  const role = normalizeRole(tokenRole);
  if (!role || PORTAL_ROLES.has(role)) {
    return false;
  }
  if (CONFIG_ADMIN_ROLES.has(role)) {
    return true;
  }
  const held = new Set(permissions.map((p) => String(p).trim().toUpperCase()));
  if (role === 'TEACHER') {
    return held.has('MARK_ATTENDANCE');
  }
  return held.has('MARK_ATTENDANCE') || held.has('MANAGE_INSTITUTION_SETTINGS');
}
