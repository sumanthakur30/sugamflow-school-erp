import { NavItem, navHref } from './nav-catalog';
import { NavSection, NavSectionId } from './nav-groups';

/**
 * Hybrid sidebar rule (PRE-SHELL / D3c):
 * keep the primary List/Home child visible; hide siblings that live in the
 * Module Workspace sub-nav (those URLs stay reachable via redirects — D5a).
 *
 * Modules opt in as they adopt `sf-module-workspace`
 * (Students = PRE-STU, Admissions = PRE-ADM, Attendance = PRE-ATT,
 * Academics = PRE-ACAD, Examinations = PRE-EXAM, Fees & Finance = PRE-FIN,
 * HR & Staff = PRE-HR, Communication = PRE-HR+ Comm, Library = PRE-HR+ Lib,
 * Transport = PRE-HR+ Trn, Hostel = PRE-HR+ Hst, Inventory = PRE-HR+ Inv,
 * Certificates = PRE-HR+ Crt).
 * Finance remains a single catalog entry; the rule documents the hybrid pattern.
 */
export interface HybridSidebarRule {
  sectionId: NavSectionId;
  /** Primary child kept in the sidebar. */
  primaryHref: string;
  /** When false, the section is left untouched (registry placeholder). */
  enabled: boolean;
  /**
   * Optional extra sidebar row (e.g. “More in module”) pointing at the workspace root.
   * Omitted when the primary row is already the workspace entry.
   */
  moreLabel?: string;
  moreHref?: string;
}

/**
 * Opt-in registry. Fees & Finance (PRE-FIN) keeps Finance Workspace as the sole
 * sidebar child; in-page slots cover List/Add/Settings over `?tab=` desks.
 * Students opts in at PRE-STU with Directory as the canonical List child (D3c / D4a).
 * Admissions opts in at PRE-ADM with Applications as the canonical List child.
 * Attendance opts in at PRE-ATT with the student roster as the canonical List child.
 * Academics opts in at PRE-ACAD with CSR Academic Structure as the canonical List child.
 * Examinations opts in at PRE-EXAM with the Exams desk as the canonical List child.
 * HR & Staff opts in at PRE-HR with Staff directory as the canonical List child.
 * Communication opts in at PRE-HR+ Comm with Messages as the canonical List child.
 * Library opts in at PRE-HR+ Lib with the Library desk as the canonical List child.
 * Transport opts in at PRE-HR+ Trn with the Transport desk as the canonical List child.
 * Hostel opts in at PRE-HR+ Hst with the Hostel desk as the canonical List child.
 * Inventory opts in at PRE-HR+ Inv with Inventory & Assets as the canonical List child.
 * Certificates opts in at PRE-HR+ Crt with All Certificates as the canonical List child.
 */
export const HYBRID_SIDEBAR_RULES: HybridSidebarRule[] = [
  {
    sectionId: 'finance',
    primaryHref: '/admin/finance-workspace',
    enabled: true,
  },
  {
    sectionId: 'students',
    primaryHref: '/admin/student-directory',
    enabled: true,
  },
  {
    sectionId: 'admissions',
    primaryHref: '/admin/admission',
    enabled: true,
  },
  {
    sectionId: 'attendance',
    primaryHref: '/admin/attendance',
    enabled: true,
  },
  {
    sectionId: 'academics',
    primaryHref: '/admin/academic',
    enabled: true,
  },
  {
    sectionId: 'exams',
    primaryHref: '/admin/exam',
    enabled: true,
  },
  {
    sectionId: 'hr',
    primaryHref: '/admin/staff-directory',
    enabled: true,
  },
  {
    sectionId: 'comms',
    primaryHref: '/admin/comms',
    enabled: true,
  },
  {
    sectionId: 'library',
    primaryHref: '/admin/library',
    enabled: true,
  },
  {
    sectionId: 'transport',
    primaryHref: '/admin/transport',
    enabled: true,
  },
  {
    sectionId: 'hostel',
    primaryHref: '/admin/hostel',
    enabled: true,
  },
  {
    sectionId: 'inventory',
    primaryHref: '/admin/inventory',
    enabled: true,
  },
  {
    sectionId: 'certificates',
    primaryHref: '/admin/certificates',
    enabled: true,
  },
];

function hrefMatches(item: NavItem, href: string): boolean {
  return navHref(item) === href || item.path === href;
}

/**
 * Collapse opted-in sections to primary (+ optional more) while leaving other
 * groups unchanged. Favorites / command palette still use full catalog paths;
 * deep links rely on workspace redirects (D5a).
 */
export function applyHybridSidebar(
  sections: NavSection[],
  rules: HybridSidebarRule[] = HYBRID_SIDEBAR_RULES,
): NavSection[] {
  const bySection = new Map(rules.filter((r) => r.enabled).map((r) => [r.sectionId, r]));
  if (!bySection.size) return sections;

  return sections
    .map((section) => {
      const rule = bySection.get(section.id);
      if (!rule) return section;

      const primary =
        section.items.find((item) => hrefMatches(item, rule.primaryHref)) ?? section.items[0];
      if (!primary) return section;

      const items: NavItem[] = [{ ...primary }];
      if (rule.moreHref && rule.moreLabel && rule.moreHref !== navHref(primary)) {
        const more =
          section.items.find((item) => hrefMatches(item, rule.moreHref!)) ??
          ({ path: rule.moreHref, label: rule.moreLabel } satisfies NavItem);
        items.push({ ...more, label: rule.moreLabel });
      }

      return { ...section, items };
    })
    .filter((section) => section.items.length > 0);
}
