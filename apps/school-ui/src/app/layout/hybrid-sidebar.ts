import { NavSection, NavSectionId } from './nav-groups';

/**
 * Hybrid sidebar rule (PRE-SHELL / D3c):
 * Module Workspace tabs remain the in-page desks. The sidebar keeps every
 * catalog link the role can open, so a direct URL is also reachable from the menu.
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

/**
 * Keep every role-visible catalog link in the sidebar. Module Workspace tabs
 * still cover the same routes in-page; hiding siblings dropped menu, palette,
 * and quick-action entries while the URLs continued to open.
 */
export function applyHybridSidebar(
  sections: NavSection[],
  _rules: HybridSidebarRule[] = HYBRID_SIDEBAR_RULES,
): NavSection[] {
  return sections.filter((section) => section.items.length > 0);
}
