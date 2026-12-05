import { NavGroup, NavItem, navHref } from './nav-catalog';
import { InstitutionPreset } from '../core/institution-preset.service';

export type NavSectionId =
  | 'dashboard'
  | 'admissions'
  | 'students'
  | 'academics'
  | 'attendance'
  | 'exams'
  | 'finance'
  | 'hr'
  | 'comms'
  | 'library'
  | 'transport'
  | 'hostel'
  | 'inventory'
  | 'certificates'
  | 'reports'
  | 'settings';

export interface NavSection {
  id: NavSectionId;
  label: string;
  /** `sf-icon` name. */
  icon: string;
  items: NavItem[];
}

const SECTIONS: Array<{ id: NavSectionId; label: string; icon: string }> = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'admissions', label: 'Admissions', icon: 'admissions' },
  { id: 'students', label: 'Students', icon: 'students' },
  { id: 'academics', label: 'Academics', icon: 'academics' },
  { id: 'attendance', label: 'Attendance', icon: 'attendance' },
  { id: 'exams', label: 'Examinations', icon: 'exams' },
  { id: 'finance', label: 'Fees & Finance', icon: 'finance' },
  { id: 'hr', label: 'HR & Staff', icon: 'hr' },
  { id: 'comms', label: 'Communication', icon: 'comms' },
  { id: 'library', label: 'Library', icon: 'library' },
  { id: 'transport', label: 'Transport', icon: 'transport' },
  { id: 'hostel', label: 'Hostel', icon: 'hostel' },
  { id: 'inventory', label: 'Inventory & Assets', icon: 'inventory' },
  { id: 'certificates', label: 'Certificates', icon: 'reports' },
  { id: 'reports', label: 'Reports & Analytics', icon: 'reports' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

type Label = string | ((preset: InstitutionPreset) => string);

/**
 * Where each catalog href lives in the 15-group menu, and the everyday label it shows.
 * Labels keep the names staff already see in the current menu.
 * Order here is the order inside each group.
 */
const SLOTS: Array<[href: string, section: NavSectionId, label?: Label]> = [
  ['/admin/dashboard', 'dashboard', 'Home'],
  ['/admin/approvals', 'dashboard', 'Approval Inbox'],
  ['/parent', 'dashboard', 'Parent app'],
  ['/student', 'dashboard', 'Student'],
  ['/teacher', 'dashboard', 'Teacher app'],

  ['/admin/leads', 'admissions', 'Enquiries'],
  ['/admin/admission', 'admissions', 'Applications'],
  ['/admin/admission/form-settings', 'admissions', 'Form Settings'],

  ['/admin/student-directory', 'students', 'Directory'],
  ['/admin/students?add=1', 'students', 'Add student'],
  ['/admin/students', 'students', 'Student master'],
  ['/admin/parents', 'students', 'Parents'],
  ['/admin/lifecycle', 'students', 'Promotion'],
  ['/admin/gate-pass', 'students', 'Gate pass'],
  ['/admin/id-cards', 'students', 'ID Cards'],
  ['/admin/reports?template=transfer_certificate', 'students', 'Transfer Certificate'],
  ['/admin/privacy', 'students', 'Student privacy'],
  ['/admin/import', 'students', 'Import Workbench'],

  ['/admin/academic', 'academics', 'Academic Structure'],
  ['/admin/timetable', 'academics', 'Timetable'],
  ['/admin/school-calendar', 'academics', 'Calendar'],
  ['/admin/college', 'academics', 'College'],
  ['/admin/lms', 'academics', 'LMS'],
  ['/admin/classroom', 'academics', 'Classroom'],
  ['/admin/online-classes', 'academics', 'Online Classes'],

  ['/admin/attendance', 'attendance', 'Attendance'],
  ['/admin/attendance/staff', 'attendance', 'Staff attendance'],
  ['/admin/attendance/pending', 'attendance', 'Pending attendance'],
  ['/admin/attendance/percentage', 'attendance', 'Attendance percentage'],
  ['/admin/attendance/register', 'attendance', 'Attendance register'],
  ['/admin/attendance/settings', 'attendance', 'Attendance settings'],
  ['/admin/leave', 'attendance', 'Leave'],
  ['/admin/biometric', 'attendance', 'Biometric attendance'],
  ['/admin/devices', 'attendance', 'Attendance devices'],
  ['/admin/offline', 'attendance', 'Offline attendance'],

  ['/admin/exam', 'exams', (p) => (p === 'coaching' ? 'Tests' : p === 'college' ? 'Results' : 'Exams')],
  ['/admin/reports?template=admit_card', 'exams', 'Admit Cards'],

  ['/admin/finance-workspace', 'finance', 'Finance Workspace'],
  ['/admin/finance-workspace?tab=collection', 'finance', 'Fees'],
  ['/admin/finance-workspace?tab=dues', 'finance', 'Fee dues'],
  ['/admin/finance-workspace?tab=payments', 'finance', 'Finance / Payments'],
  ['/admin/finance-workspace?tab=income-expense', 'finance', 'Income & Expense'],
  ['/admin/fee', 'finance', 'Fees'],
  ['/admin/fee-desk', 'finance', 'Fee dues'],
  ['/admin/finance', 'finance', 'Finance / Payments'],
  ['/admin/income-expense', 'finance', 'Income & Expense'],

  ['/admin/staff-directory', 'hr', (p) => (p === 'college' ? 'Faculty' : 'Staff')],
  ['/admin/staff-directory/add', 'hr', 'Add Staff'],
  ['/admin/staff-directory/invite', 'hr', 'Invite login'],
  ['/admin/staff-access', 'hr', 'Staff access'],
  ['/admin/payroll', 'hr', 'Payroll'],
  ['/admin/app-users', 'hr', 'App users'],

  ['/admin/comms', 'comms', 'Messages'],
  ['/admin/notifications', 'comms', 'Notices'],
  ['/admin/website-cms', 'comms', 'Website CMS'],
  ['/admin/support/new', 'comms', 'Report issue'],
  ['/admin/support/tickets', 'comms', 'My tickets'],

  ['/admin/library', 'library', 'Library'],
  ['/admin/transport', 'transport', 'Transport'],
  ['/admin/hostel', 'hostel', 'Hostel'],

  ['/admin/inventory', 'inventory', 'Inventory & Assets'],
  ['/admin/addons', 'inventory', 'Add-ons'],
  ['/admin/ops', 'inventory', 'Ops Depth'],

  ['/admin/certificates/dashboard', 'certificates', 'Dashboard'],
  ['/admin/certificates', 'certificates', 'All Certificates'],
  ['/admin/certificate-types', 'certificates', 'Certificate Types'],
  ['/admin/reports?from=certificates', 'certificates', 'Designer'],

  ['/admin/reports-hub', 'reports', 'Reports'],
  ['/admin/reports', 'reports', 'Report designer'],
  ['/admin/udise-export', 'reports', 'Board export'],
  ['/admin/compliance', 'reports', 'Board Compliance'],
  ['/admin/compliance/readiness', 'reports', 'Data Readiness'],
  ['/admin/compliance/infrastructure', 'reports', 'Infrastructure'],
  ['/admin/compliance/documents', 'reports', 'Documents Vault'],
  ['/admin/compliance/campaigns', 'reports', 'Campaign Workspace'],
  ['/admin/compliance/import', 'reports', 'Import Center'],
  ['/admin/compliance/disclosure', 'reports', 'Disclosure Preview'],
  ['/admin/compliance/profile', 'reports', 'School profile'],
  ['/admin/compliance/platform-templates', 'reports', 'Platform Templates'],

  ['/admin/settings', 'settings', 'Settings'],
  ['/admin/branches', 'settings', 'Campuses'],
  ['/admin/subscription', 'settings', 'Subscription'],
  ['/admin/modules', 'settings', 'Module Settings'],
  ['/admin/design-studio', 'settings', 'Design Studio'],
  ['/admin/localization', 'settings', 'Localization'],
  ['/admin/forms', 'settings', 'Form Builder'],
  ['/admin/workflows', 'settings', 'Workflows'],
  ['/admin/rules', 'settings', 'Automation Rules'],
  ['/admin/menus', 'settings', 'Menu Builder'],
  ['/admin/ai', 'settings', 'AI Config'],
  ['/admin/audit', 'settings', 'Config Audit'],
];

const SLOT_BY_HREF = new Map(SLOTS.map(([href, section, label], index) => [href, { section, label, index }]));

/** Catalog groups from nav-catalog → section for any href not listed in SLOTS. */
const FALLBACK_SECTION: Record<string, NavSectionId> = {
  students: 'students',
  staff: 'hr',
  academics: 'academics',
  finance: 'finance',
  operations: 'inventory',
  comms: 'comms',
  home: 'dashboard',
  reports: 'reports',
  certificates: 'certificates',
  admin: 'settings',
  design: 'settings',
  compliance: 'reports',
  support: 'comms',
};

/**
 * Regroups the (already saved-menu-filtered) catalog into the 15 school groups.
 * Every visible catalog item lands in exactly one group, so no route drops out of the menu.
 * A label the school changed in Menu Builder wins over the default label.
 */
export function buildNavSections(
  preset: InstitutionPreset,
  groups: NavGroup[],
  catalog: NavGroup[],
  keep: (item: NavItem) => boolean,
): NavSection[] {
  const catalogLabels = new Map<string, string>();
  for (const group of catalog) {
    for (const item of group.items) {
      catalogLabels.set(navHref(item), item.label);
    }
  }

  const buckets = new Map<NavSectionId, Array<{ item: NavItem; order: number }>>();
  const seen = new Set<string>();
  const add = (section: NavSectionId, item: NavItem, order: number) => {
    const list = buckets.get(section) ?? [];
    list.push({ item, order });
    buckets.set(section, list);
  };

  let extraOrder = SLOTS.length;
  for (const group of groups) {
    for (const item of group.items) {
      const href = navHref(item);
      if (seen.has(href)) continue;
      seen.add(href);
      const slot = SLOT_BY_HREF.get(href);
      const customLabel = catalogLabels.has(href) && catalogLabels.get(href) !== item.label ? item.label : '';
      const defaultLabel = slot?.label ? (typeof slot.label === 'function' ? slot.label(preset) : slot.label) : '';
      const label = customLabel || defaultLabel || item.label;
      const section = slot?.section ?? FALLBACK_SECTION[group.id] ?? 'settings';
      add(section, { ...item, label }, slot?.index ?? extraOrder++);
    }
  }

  if (preset === 'college') {
    const college: NavItem = { path: '/admin/college', label: 'College' };
    if (!seen.has(college.path) && keep(college)) {
      add('academics', college, SLOT_BY_HREF.get(college.path)!.index);
    }
  }

  const comms = buckets.get('comms');
  if (comms && !comms.some((row) => row.item.path === '/admin/comms')) {
    const notices = comms.find((row) => row.item.path === '/admin/notifications');
    if (notices && notices.item.label === 'Notices') {
      notices.item = { ...notices.item, label: 'Messages' };
    }
  }

  return SECTIONS.map((section) => ({
    ...section,
    items: (buckets.get(section.id) ?? []).sort((a, b) => a.order - b.order).map((row) => row.item),
  })).filter((section) => section.items.length > 0);
}

/** Section and item for the current URL, for breadcrumbs and auto-expanding the active group. */
export function findActiveNav(
  sections: NavSection[],
  url: string,
): { section: NavSection; item: NavItem } | null {
  const [path, query = ''] = url.split('#')[0].split('?');
  const params = new URLSearchParams(query);
  let best: { section: NavSection; item: NavItem; score: number } | null = null;
  for (const section of sections) {
    for (const item of section.items) {
      const exact = path === item.path;
      if (!exact && !path.startsWith(item.path + '/')) continue;
      const wanted = Object.entries(item.queryParams ?? {});
      // Query filters apply to the exact screen only (e.g. Fees tab). Nested
      // routes such as /admin/students/:id/360 still highlight Students.
      if (exact && wanted.some(([key, value]) => params.get(key) !== value)) continue;
      const score = item.path.length * 10 + (exact ? 5 : 0) + (exact ? wanted.length : 0);
      if (!best || score > best.score) best = { section, item, score };
    }
  }
  return best ? { section: best.section, item: best.item } : null;
}
