import { SETTINGS_CATEGORIES } from './settings-categories';
import { SETTINGS_AREAS, allPages, areaForCategory, areaUrl, findArea, pageForCategory, pagesForHref, queryOf, scopeLabel } from './settings-registry';
import { categoryScopeSentence } from './settings-category-scope';
import { areaScopeLabel } from './settings-area-scope';
import { useNewSettingsLanding } from './settings-rollout';

describe('settings registry', () => {
  it('defines areas A to M in order, with unique slugs', () => {
    expect(SETTINGS_AREAS.map((a) => a.letter).join('')).toBe('ABCDEFGHIJKLM');
    expect(new Set(SETTINGS_AREAS.map((a) => a.slug)).size).toBe(13);
    expect(SETTINGS_AREAS[SETTINGS_AREAS.length - 1].advanced).toBe(true);
  });

  it('has unique page ids and a route on every page', () => {
    const pages = allPages();
    expect(new Set(pages.map((p) => p.id)).size).toBe(pages.length);
    for (const p of pages) {
      expect(p.route.startsWith('/admin/')).toBe(true);
      expect(p.title.length).toBeGreaterThan(0);
      expect(p.description.length).toBeGreaterThan(0);
    }
  });

  it('keeps every one of the 25 categories reachable from some page', () => {
    const reachable = new Set<string>();
    for (const p of allPages()) {
      if (p.categoryKey) reachable.add(p.categoryKey);
      if (p.represents) reachable.add(p.represents);
    }
    for (const c of SETTINGS_CATEGORIES) {
      expect(`${c.key}:${reachable.has(c.key)}`).toBe(`${c.key}:true`);
    }
  });

  it('only points categoryKey at real categories', () => {
    const keys = new Set(SETTINGS_CATEGORIES.map((c) => c.key));
    for (const p of allPages()) {
      if (p.categoryKey) expect(`${p.id}:${keys.has(p.categoryKey)}`).toBe(`${p.id}:true`);
    }
  });

  it('never points a page at the areas route or an unknown area', () => {
    for (const p of allPages()) {
      expect(p.route.includes('/areas/')).toBe(false);
    }
    expect(findArea('nope')).toBe(undefined);
    expect(areaUrl('academic')).toBe('/admin/settings/areas/academic');
  });

  it('resolves related pages to real pages', () => {
    const ids = new Set(allPages().map((p) => p.id));
    for (const a of SETTINGS_AREAS) {
      for (const id of a.related ?? []) expect(`${id}:${ids.has(id)}`).toBe(`${id}:true`);
    }
  });

  it('finds pages by route path ignoring query, case and trailing slash', () => {
    expect(pagesForHref('/admin/audit/').length).toBeGreaterThan(0);
    expect(pagesForHref('/ADMIN/audit?x=1').length).toBe(pagesForHref('/admin/audit').length);
    expect(pagesForHref('/admin/unknown-screen').length).toBe(0);
  });

  it('splits a route into path and query params', () => {
    expect(queryOf('/admin/settings?legacy=1')).toEqual({ path: '/admin/settings', queryParams: { legacy: '1' } });
    expect(queryOf('/admin/audit#x')).toEqual({ path: '/admin/audit', queryParams: {} });
  });

  it('describes scope in plain words, one phrase per card', () => {
    expect(scopeLabel('school')).toBe('Whole school');
    const [a, b] = allPages().filter((p) => p.scope === 'school');
    expect(areaScopeLabel([a, b])).toBe('Whole school');
    const mixed = [allPages().find((p) => p.scope === 'school')!, allPages().find((p) => p.scope === 'campus-session')!];
    expect(areaScopeLabel(mixed)).toBe('Varies by page');
    expect(areaScopeLabel([])).toBe('');
  });
});

describe('settings rollout switch', () => {
  const q = (s: string) => new URLSearchParams(s);
  it('follows the build constant by default', () => {
    expect(useNewSettingsLanding(true, q(''))).toBe(true);
    expect(useNewSettingsLanding(false, q(''))).toBe(false);
  });
  it('lets ?legacy=1 always force the classic page', () => {
    expect(useNewSettingsLanding(true, q('legacy=1'))).toBe(false);
    expect(useNewSettingsLanding(true, q('legacy=1&v2=1'))).toBe(false);
  });
  it('lets ?v2=1 preview the new page while the constant is off', () => {
    expect(useNewSettingsLanding(false, q('v2=1'))).toBe(true);
  });
  it('ignores other values of the flags', () => {
    expect(useNewSettingsLanding(true, q('legacy=0'))).toBe(true);
    expect(useNewSettingsLanding(false, q('v2=true'))).toBe(false);
  });
});

describe('category page breadcrumb and scope', () => {
  it('gives every Centre category an area to link back to', () => {
    for (const c of SETTINGS_CATEGORIES) {
      const area = areaForCategory(c.key);
      expect(`${c.key}:${area ? area.slug : 'none'}`).not.toBe(`${c.key}:none`);
    }
  });

  it('finds the area for a category page and a represented category', () => {
    expect(areaForCategory('fee')?.slug).toBe('fees-finance');
    expect(areaForCategory('nope')).toBe(undefined);
    expect(pageForCategory('fee')?.categoryKey).toBe('fee');
  });

  it('describes scope from the registry, else from the category tag', () => {
    expect(categoryScopeSentence('fee', 'BRANCH')).toBe('Applies to: Campus and session');
    expect(categoryScopeSentence('unknown_key', 'BRANCH')).toBe('Applies to: this campus');
    expect(categoryScopeSentence('unknown_key', 'ORG', 'Used for')).toBe('Used for: the whole school');
    expect(categoryScopeSentence('unknown_key', '')).toBe('');
  });
});
