import { AccessContext, canOpenPage, canOpenSettings } from '../features/settings-centre/settings-access';
import { pagesForHref } from '../features/settings-centre/settings-registry';
import { NavGroup, NavItem, navHref } from './nav-catalog';
import { SavedMenuNode, isStarterMenu } from './menu-drive';

/**
 * Settings Centre S8. Sidebar entries for configuration screens that the Settings Centre now lists
 * and links to. With the switch on they are left out of the Admin and School Design groups, so the
 * sidebar keeps one "Configuration/Settings" entry for them. Nothing is removed from the catalog,
 * the routes or the Centre: this only changes what the sidebar lists, and `?legacy=1` is not needed
 * because the switch itself is the way back.
 *
 * Daily-use Admin entries (reports hub, ID cards, certificates, user and role management) are not
 * in this list and stay.
 */
export const SETTINGS_NAV_CONSOLIDATED_HREFS: readonly string[] = [
  '/admin/branches',
  '/admin/subscription',
  '/admin/modules',
  '/admin/forms',
  '/admin/workflows',
  '/admin/rules',
  '/admin/menus',
  '/admin/localization',
  '/admin/ai',
  '/admin/audit',
  '/admin/design-studio',
  '/admin/website-cms',
  '/admin/website-cms?tab=disclosure',
];

export const SETTINGS_NAV_STORAGE_KEY = 'sf.settingsNav';

/**
 * Build constant decides; a saved `sf.settingsNav` of `1` or `0` in the browser overrides it for
 * testing and support.
 */
export function useConsolidatedSettingsNav(buildFlag: boolean, override: string | null | undefined): boolean {
  if (override === '1') {
    return true;
  }
  if (override === '0') {
    return false;
  }
  return buildFlag;
}

/** Routes a school listed on purpose in a tree it saved in Menu Builder. A starter menu lists none. */
export function explicitlySavedRoutes(saved: SavedMenuNode[] | null | undefined): Set<string> {
  const out = new Set<string>();
  if (isStarterMenu(saved)) {
    return out;
  }
  const walk = (nodes: SavedMenuNode[]) => {
    for (const node of nodes) {
      if (node.visible === false) {
        continue;
      }
      if (node.route) {
        out.add(node.route);
      }
      walk(node.children || []);
    }
  };
  walk(saved || []);
  return out;
}

/**
 * Removes the consolidated entries from already-filtered groups. An entry stays when:
 * - the person cannot open the Settings Centre (it would be their only way in),
 * - the Centre has no page they can open for that route (same rule the landing page uses),
 * - or the school put that route in its own saved menu on purpose.
 * Groups left empty disappear.
 */
export function consolidateSettingsNav(
  groups: NavGroup[],
  options: { enabled: boolean; ctx: AccessContext; saved: SavedMenuNode[] | null | undefined },
): NavGroup[] {
  if (!options.enabled || !canOpenSettings(options.ctx.role)) {
    return groups;
  }
  const hasEntry = groups.some((g) => g.items.some((i) => i.path === '/admin/settings'));
  if (!hasEntry) {
    return groups;
  }
  const hidden = new Set(SETTINGS_NAV_CONSOLIDATED_HREFS);
  const explicit = explicitlySavedRoutes(options.saved);
  const reachable = (item: NavItem): boolean => {
    const href = navHref(item);
    return !explicit.has(href) && pagesForHref(href).some((page) => canOpenPage(page, options.ctx));
  };
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !(hidden.has(navHref(item)) && reachable(item))),
    }))
    .filter((group) => group.items.length > 0);
}
