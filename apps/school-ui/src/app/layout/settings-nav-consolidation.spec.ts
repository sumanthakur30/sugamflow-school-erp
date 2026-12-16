import { AccessContext } from '../features/settings-centre/settings-access';
import { pagesForHref } from '../features/settings-centre/settings-registry';
import { NavGroup, SIDE_NAV, TOP_NAV, navHref } from './nav-catalog';
import { SavedMenuNode, applySavedMenu, catalogAsMenu } from './menu-drive';
import {
  SETTINGS_NAV_CONSOLIDATED_HREFS,
  consolidateSettingsNav,
  explicitlySavedRoutes,
  useConsolidatedSettingsNav,
} from './settings-nav-consolidation';

function ctx(over: Partial<AccessContext> = {}): AccessContext {
  return {
    role: 'SHOP_OWNER',
    tokenPermissions: [],
    hasAnyPermission: () => true,
    flags: null,
    serverCategoryKeys: null,
    ...over,
  };
}

const all = (): NavGroup[] => [...TOP_NAV, ...SIDE_NAV];
const hrefs = (groups: NavGroup[]): string[] => groups.flatMap((g) => g.items.map((i) => navHref(i)));
const keepAll = () => true;
const STARTER: SavedMenuNode[] = [];

describe('settings sidebar consolidation (S8)', () => {
  it('does nothing while the switch is off', () => {
    const groups = all();
    expect(consolidateSettingsNav(groups, { enabled: false, ctx: ctx(), saved: STARTER })).toBe(groups);
  });

  it('drops the covered configuration entries and keeps the single Settings entry', () => {
    const out = hrefs(consolidateSettingsNav(all(), { enabled: true, ctx: ctx(), saved: STARTER }));
    for (const href of SETTINGS_NAV_CONSOLIDATED_HREFS) {
      expect(out.includes(href)).toBe(false);
    }
    expect(out.includes('/admin/settings')).toBe(true);
  });

  it('keeps daily-use Admin entries and every non-configuration group untouched', () => {
    const before = hrefs(all());
    const after = hrefs(consolidateSettingsNav(all(), { enabled: true, ctx: ctx(), saved: STARTER }));
    const removed = before.filter((h) => !after.includes(h));
    expect(removed.every((h) => SETTINGS_NAV_CONSOLIDATED_HREFS.includes(h))).toBe(true);
    for (const keep of ['/admin/id-cards', '/admin/staff-access', '/admin/certificates/dashboard', '/admin/reports-hub', '/admin/students']) {
      if (before.includes(keep)) {
        expect(after.includes(keep)).toBe(true);
      }
    }
  });

  it('every consolidated entry is a page the Centre lists, so nothing becomes unreachable', () => {
    for (const href of SETTINGS_NAV_CONSOLIDATED_HREFS) {
      expect(pagesForHref(href).length).toBeGreaterThan(0);
    }
  });

  it('keeps an entry when the Centre page for it is not open to the person', () => {
    const noAi = consolidateSettingsNav(all(), { enabled: true, ctx: ctx({ flags: { FEATURE_AI: false } }), saved: STARTER });
    expect(hrefs(noAi).includes('/admin/ai')).toBe(true);
    const withAi = consolidateSettingsNav(all(), { enabled: true, ctx: ctx({ flags: { FEATURE_AI: true } }), saved: STARTER });
    expect(hrefs(withAi).includes('/admin/ai')).toBe(false);
  });

  it('does not consolidate for someone who cannot open the Settings Centre', () => {
    const groups = all();
    expect(consolidateSettingsNav(groups, { enabled: true, ctx: ctx({ role: 'PARENT' }), saved: STARTER })).toBe(groups);
  });

  it('does nothing when the Settings entry itself is not in the menu', () => {
    const groups = all().map((g) => ({ ...g, items: g.items.filter((i) => i.path !== '/admin/settings') }));
    expect(consolidateSettingsNav(groups, { enabled: true, ctx: ctx(), saved: STARTER })).toBe(groups);
  });

  it('keeps routes a school listed on purpose in a tree it saved', () => {
    const saved = catalogAsMenu(all());
    expect(explicitlySavedRoutes(saved).has('/admin/menus')).toBe(true);
    const out = hrefs(consolidateSettingsNav(all(), { enabled: true, ctx: ctx(), saved }));
    expect(out.includes('/admin/menus')).toBe(true);
    expect(out.includes('/admin/design-studio')).toBe(true);
  });

  it('respects a saved tree that hid an entry, and still drops what the tree left to the catalog', () => {
    const saved = catalogAsMenu(all());
    const admin = saved.find((n) => n.id === 'admin')!;
    admin.children = admin.children.filter((c) => c.route !== '/admin/forms');
    const applied = applySavedMenu(all(), saved, keepAll);
    const out = hrefs(consolidateSettingsNav(applied, { enabled: true, ctx: ctx(), saved }));
    expect(out.includes('/admin/forms')).toBe(false);
    expect(out.includes('/admin/workflows')).toBe(true);
  });

  it('a saved tree keeps its own group order, labels and ids when consolidation is on', () => {
    const saved = catalogAsMenu(all()).map((n, i) => ({ ...n, order: 100 - i, label: n.id === 'admin' ? 'Control' : n.label }));
    const applied = applySavedMenu(all(), saved, keepAll);
    const out = consolidateSettingsNav(applied, { enabled: true, ctx: ctx(), saved });
    expect(out.map((g) => g.id)).toEqual(applied.map((g) => g.id));
    expect(out.find((g) => g.id === 'admin')!.label).toBe('Control');
  });

  it('a school that never saved a menu (starter placeholders) is consolidated', () => {
    const starter: SavedMenuNode[] = [
      { id: 'home', label: 'Home', route: '/admin/dashboard', order: 1, visible: true, roles: [], requiredFeatureFlags: [], children: [] },
    ];
    const out = hrefs(consolidateSettingsNav(applySavedMenu(all(), starter, keepAll), { enabled: true, ctx: ctx(), saved: starter }));
    expect(out.includes('/admin/menus')).toBe(false);
  });

  it('turning it off again restores the full catalog', () => {
    const on = consolidateSettingsNav(all(), { enabled: true, ctx: ctx(), saved: STARTER });
    const off = consolidateSettingsNav(all(), { enabled: false, ctx: ctx(), saved: STARTER });
    expect(hrefs(off)).toEqual(hrefs(all()));
    expect(hrefs(on).length < hrefs(off).length).toBe(true);
  });

  it('switch: build constant decides, a stored 1 or 0 overrides it', () => {
    expect(useConsolidatedSettingsNav(false, null)).toBe(false);
    expect(useConsolidatedSettingsNav(true, null)).toBe(true);
    expect(useConsolidatedSettingsNav(false, '1')).toBe(true);
    expect(useConsolidatedSettingsNav(true, '0')).toBe(false);
    expect(useConsolidatedSettingsNav(true, 'maybe')).toBe(true);
  });
});
