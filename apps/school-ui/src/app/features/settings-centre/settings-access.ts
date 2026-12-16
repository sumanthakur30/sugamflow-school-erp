import { roleKey } from '../../core/role-label';
import { SETTINGS_VIEW_ROLES } from '../../core/route-roles';
import { SETTINGS_CATEGORIES, canViewCategory } from './settings-categories';
import {
  PageAccess,
  SettingsAreaDef,
  SettingsPageDef,
  SETTINGS_AREAS,
  allPages,
} from './settings-registry';

/** Everything the access rules need. No services, so it can be unit tested. */
export interface AccessContext {
  role: string | null | undefined;
  /** Permission codes read from the token itself (never the legacy "no codes means allowed" rule). */
  tokenPermissions: string[];
  /** Same answer as `AuthSessionService.hasAnyPermission`, which `featureGuard` uses. */
  hasAnyPermission: (codes?: readonly string[] | null) => boolean;
  /** Plan flags. `null` means the plan could not be read, so nothing is hidden for it. */
  flags: Record<string, boolean> | null | undefined;
  /**
   * Category keys the server returned from `GET /api/config/settings/categories`.
   * `null` when that call failed or has not finished: the local rule alone applies.
   */
  serverCategoryKeys?: ReadonlySet<string> | null;
  /** Route paths currently reported unhealthy (module down); hidden so people do not land on an error. */
  isUnhealthyRoute?: (route: string) => boolean;
}

/** Mirrors `featureGuard`: roles and permissions first, then the plan flag. */
export function routeAccessAllowed(access: PageAccess | undefined, ctx: AccessContext): boolean {
  if (!access) {
    return true;
  }
  const role = roleKey(ctx.role);
  const hasRoleGate = !!access.roles?.length;
  const hasPermGate = !!access.permissions?.length;
  if (hasRoleGate || hasPermGate) {
    const roleOk = !hasRoleGate || access.roles!.some((allowed) => roleKey(allowed) === role);
    const permOk = !hasPermGate || ctx.hasAnyPermission(access.permissions);
    const ok = access.any ? (hasRoleGate && roleOk) || (hasPermGate && permOk) : roleOk && permOk;
    if (!ok) {
      return false;
    }
  }
  if (!access.feature || !ctx.flags) {
    return true;
  }
  return ctx.flags[access.feature] === true;
}

/** Whether the person may open the Settings Centre at all (the `/admin/settings` route guard). */
export function canOpenSettings(role: string | null | undefined): boolean {
  const r = roleKey(role);
  return SETTINGS_VIEW_ROLES.some((allowed) => roleKey(allowed) === r);
}

export function canOpenCategoryPage(categoryKey: string, ctx: AccessContext): boolean {
  if (!canOpenSettings(ctx.role)) {
    return false;
  }
  const def = SETTINGS_CATEGORIES.find((c) => c.key === categoryKey);
  if (!def || !canViewCategory(def, ctx.role, ctx.tokenPermissions)) {
    return false;
  }
  return !ctx.serverCategoryKeys || ctx.serverCategoryKeys.has(categoryKey);
}

export function canOpenPage(page: SettingsPageDef, ctx: AccessContext): boolean {
  if (ctx.isUnhealthyRoute?.(page.route.split('?')[0])) {
    return false;
  }
  if (page.categoryKey) {
    return canOpenCategoryPage(page.categoryKey, ctx);
  }
  return routeAccessAllowed(page.access, ctx);
}

export function visiblePages(area: SettingsAreaDef, ctx: AccessContext): SettingsPageDef[] {
  return area.pages.filter((p) => canOpenPage(p, ctx));
}

/** Pages from other areas that are listed as "also useful here" and that the person may open. */
export function relatedPages(area: SettingsAreaDef, ctx: AccessContext): SettingsPageDef[] {
  const pool = allPages();
  return (area.related ?? [])
    .map((id) => pool.find((p) => p.id === id))
    .filter((p): p is SettingsPageDef => !!p && canOpenPage(p, ctx));
}

/** Areas with at least one page the person can open; Advanced always last. */
export function visibleAreas(ctx: AccessContext): SettingsAreaDef[] {
  return SETTINGS_AREAS.filter((a) => visiblePages(a, ctx).length > 0);
}
