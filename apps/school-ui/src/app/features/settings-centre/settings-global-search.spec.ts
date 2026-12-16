import { AccessContext } from './settings-access';
import { hitUrl, recentPages, scoreQuery, searchGlobal } from './settings-global-search';
import { SettingFieldDef } from './settings-form.util';

function ctx(over: Partial<AccessContext> = {}): AccessContext {
  return {
    role: 'ADMIN',
    tokenPermissions: [],
    hasAnyPermission: () => true,
    flags: null,
    serverCategoryKeys: null,
    ...over,
  };
}

const lateFee = {
  moduleKey: 'fee',
  key: 'lateFeePerDay',
  label: 'Late fee per day',
  description: 'Amount added for every day a fee is overdue.',
  group: 'Late fees',
} as unknown as SettingFieldDef;

describe('global settings search', () => {
  it('returns nothing for an empty query', () => {
    expect(searchGlobal('  ', ctx()).length).toBe(0);
  });

  it('finds an area and a page by title', () => {
    const hits = searchGlobal('audit', ctx());
    expect(hits.some((h) => h.kind === 'page' && h.route === '/admin/audit')).toBe(true);
    expect(searchGlobal('attendance', ctx()).some((h) => h.kind === 'area')).toBe(true);
  });

  it('matches business words through keywords and synonyms', () => {
    expect(searchGlobal('cbse', ctx()).length).toBeGreaterThan(0);
    expect(searchGlobal('whatsapp', ctx()).length).toBeGreaterThan(0);
  });

  it('requires every word to match', () => {
    expect(searchGlobal('audit zzzqqq', ctx()).length).toBe(0);
  });

  it('only returns pages the person may open', () => {
    const teacher = searchGlobal('audit', ctx({ role: 'TEACHER' }));
    expect(teacher.some((h) => h.route === '/admin/audit')).toBe(false);
    const parent = searchGlobal('settings', ctx({ role: 'PARENT' }));
    expect(parent.length).toBe(0);
  });

  it('respects the plan flags', () => {
    expect(searchGlobal('audit', ctx({ flags: { FEATURE_AUDIT_LOGS: false } })).some((h) => h.route === '/admin/audit')).toBe(false);
    expect(searchGlobal('audit', ctx({ flags: { FEATURE_AUDIT_LOGS: true } })).some((h) => h.route === '/admin/audit')).toBe(true);
  });

  it('finds typed settings and anchors them in their category page', () => {
    const hits = searchGlobal('late fee', ctx(), { fieldsByCategory: { fee: [lateFee] } });
    const hit = hits.find((h) => h.kind === 'setting');
    expect(!!hit).toBe(true);
    expect(hit!.route).toBe('/admin/settings/fee');
    expect(hitUrl(hit!)).toBe('/admin/settings/fee#fee-lateFeePerDay');
  });

  it('does not return typed settings of a category the server hid', () => {
    const hits = searchGlobal('late fee', ctx({ serverCategoryKeys: new Set(['institution']) }), {
      fieldsByCategory: { fee: [lateFee] },
    });
    expect(hits.some((h) => h.kind === 'setting')).toBe(false);
  });

  it('navigates only to existing routes', () => {
    for (const q of ['fee', 'student', 'staff', 'report', 'form', 'a']) {
      for (const h of searchGlobal(q, ctx(), { fieldsByCategory: { fee: [lateFee] } })) {
        expect(`${h.label}:${h.route.startsWith('/admin/')}`).toBe(`${h.label}:true`);
      }
    }
  });

  it('ranks an exact title above a keyword match', () => {
    expect(scoreQuery('audit logs', 'Audit logs', '')).toBeGreaterThan(scoreQuery('audit logs', 'Security', 'audit logs'));
    expect(scoreQuery('zzz', 'Audit logs', 'x')).toBe(0);
  });

  it('caps the number of results', () => {
    expect(searchGlobal('a', ctx(), undefined, 5).length).toBe(5);
  });
});

describe('recent settings pages', () => {
  it('maps recent routes to openable pages, newest first, without duplicates', () => {
    const pages = recentPages(['/admin/audit', '/admin/dashboard', '/admin/audit?x=1', '/admin/reports'], ctx());
    expect(pages.map((p) => p.route)).toEqual(['/admin/audit', '/admin/reports']);
  });

  it('drops recent pages the person can no longer open', () => {
    expect(recentPages(['/admin/audit'], ctx({ role: 'TEACHER' })).length).toBe(0);
  });

  it('caps the list', () => {
    const hrefs = ['/admin/audit', '/admin/reports', '/admin/forms', '/admin/rules', '/admin/workflows', '/admin/menus'];
    expect(recentPages(hrefs, ctx()).length).toBe(4);
  });
});
