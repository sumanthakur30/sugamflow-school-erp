import { AccessContext, canOpenPage, relatedPages, routeAccessAllowed, visibleAreas, visiblePages } from './settings-access';
import { SETTINGS_AREAS, allPages, findArea, findPage } from './settings-registry';

function ctx(over: Partial<AccessContext> = {}): AccessContext {
  const permissions = over.tokenPermissions ?? [];
  return {
    role: 'ADMIN',
    tokenPermissions: permissions,
    hasAnyPermission: (codes) => !codes?.length || codes.some((c) => permissions.includes(c)),
    flags: null,
    serverCategoryKeys: null,
    ...over,
  };
}

const idsOf = (c: AccessContext) => allPages().filter((p) => canOpenPage(p, c)).map((p) => p.id);

describe('settings access', () => {
  it('shows every area to a school admin when the plan cannot be read', () => {
    expect(visibleAreas(ctx()).length).toBe(13);
  });

  it('hides pages whose plan flag is off, and keeps them when the plan is unknown', () => {
    const page = findPage('ai-config')!;
    expect(canOpenPage(page, ctx({ flags: { FEATURE_AI: false } }))).toBe(false);
    expect(canOpenPage(page, ctx({ flags: { FEATURE_AI: true } }))).toBe(true);
    expect(canOpenPage(page, ctx({ flags: null }))).toBe(true);
  });

  it('hides the Advanced area when its only screens are off for the plan', () => {
    const flags = { FEATURE_AI: false, FEATURE_ADMIN_CONFIG: false };
    const area = findArea('advanced')!;
    const open = visiblePages(area, ctx({ flags })).filter((p) => p.access?.feature);
    expect(open.length).toBe(0);
  });

  it('gives a teacher only what the Settings Centre and its categories allow', () => {
    const teacher = ctx({ role: 'TEACHER' });
    const ids = idsOf(teacher);
    expect(idsOf(ctx()).includes('config-audit')).toBe(true);
    expect(ids.includes('ai-config')).toBe(false);
    expect(ids.includes('config-audit')).toBe(false);
    expect(ids.includes('school-profile')).toBe(false);
  });

  it('keeps users without settings access out of everything category based', () => {
    const parent = ctx({ role: 'PARENT' });
    for (const p of allPages().filter((x) => x.categoryKey)) {
      expect(`${p.id}:${canOpenPage(p, parent)}`).toBe(`${p.id}:false`);
    }
  });

  it('grants a permission-gated page through the token permission only', () => {
    const page = findPage('staff-access')!;
    const principal = ctx({ role: 'PRINCIPAL', tokenPermissions: [] });
    expect(canOpenPage(page, principal)).toBe(false);
    expect(canOpenPage(page, ctx({ role: 'PRINCIPAL', tokenPermissions: ['MANAGE_STAFF'] }))).toBe(true);
  });

  it('applies the "any" rule: role or permission', () => {
    const access = { roles: ['ADMIN'], permissions: ['X'], any: true };
    expect(routeAccessAllowed(access, ctx({ role: 'ADMIN' }))).toBe(true);
    expect(routeAccessAllowed(access, ctx({ role: 'TEACHER', tokenPermissions: ['X'] }))).toBe(true);
    expect(routeAccessAllowed(access, ctx({ role: 'TEACHER' }))).toBe(false);
    expect(routeAccessAllowed({ roles: ['ADMIN'], permissions: ['X'] }, ctx({ role: 'ADMIN' }))).toBe(false);
  });

  it('drops category pages the server did not return for this person', () => {
    const page = allPages().find((p) => p.categoryKey)!;
    expect(canOpenPage(page, ctx({ serverCategoryKeys: new Set(['other']) }))).toBe(false);
    expect(canOpenPage(page, ctx({ serverCategoryKeys: new Set([page.categoryKey!]) }))).toBe(true);
  });

  it('hides pages on routes reported unhealthy', () => {
    const page = findPage('config-audit')!;
    expect(canOpenPage(page, ctx({ isUnhealthyRoute: (r) => r === '/admin/audit' }))).toBe(false);
  });

  it('lists related pages only when they are openable', () => {
    const area = SETTINGS_AREAS.find((a) => a.related?.length)!;
    expect(relatedPages(area, ctx()).length).toBeGreaterThan(0);
    expect(relatedPages(area, ctx({ role: 'PARENT' })).length).toBe(0);
  });
});
