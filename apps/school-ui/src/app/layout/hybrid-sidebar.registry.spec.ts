import { HYBRID_SIDEBAR_RULES, applyHybridSidebar } from './hybrid-sidebar';
import { NavSection } from './nav-groups';

describe('HYBRID_SIDEBAR_RULES registry (PRE-POLISH / D3c smoke)', () => {
  it('opts in every Module Workspace domain with a primary href', () => {
    const enabled = HYBRID_SIDEBAR_RULES.filter((rule) => rule.enabled);
    expect(enabled.map((rule) => rule.sectionId).sort()).toEqual(
      [
        'academics',
        'admissions',
        'attendance',
        'certificates',
        'comms',
        'exams',
        'finance',
        'hostel',
        'hr',
        'inventory',
        'library',
        'students',
        'transport',
      ].sort(),
    );
    for (const rule of enabled) {
      expect(rule.primaryHref.startsWith('/admin/')).toBe(true);
    }
  });

  it('keeps the workspace primary and its sibling links in the sidebar', () => {
    const catalog: NavSection[] = HYBRID_SIDEBAR_RULES.filter((r) => r.enabled).map((rule) => ({
      id: rule.sectionId,
      label: rule.sectionId,
      icon: rule.sectionId,
      items: [
        { path: rule.primaryHref, label: 'Primary' },
        { path: `${rule.primaryHref}/sibling`, label: 'Sibling' },
      ],
    }));
    const next = applyHybridSidebar(catalog);
    expect(next.length).toBe(catalog.length);
    for (const section of next) {
      expect(section.items.map((item) => item.label)).toEqual(['Primary', 'Sibling']);
    }
  });
});
