import { roleKey } from '../../core/role-label';
import { PaletteEntry } from '../../shared/ui/command-palette.component';
import { SettingFieldDef } from './settings-form.util';

export interface SettingsLink {
  label: string;
  route: string;
  /** Optional in-page fragment (e.g. terminology panel). */
  fragment?: string;
  /** Plan flag; the link is hidden when the plan does not include it. */
  feature?: string;
  /** One line shown on the navigation card for this link. */
  description?: string;
  /** Call-to-action on the navigation card (for example "Open Form Builder"). */
  actionLabel?: string;
}

/**
 * Optional wording and navigation cards for a category that has no typed form of its own.
 * Categories without it keep the shared defaults ("Managed on its own screens", "Applies to",
 * "Used by", "Also managed on").
 */
export interface SettingsOverview {
  /** Replaces the "Managed on its own screens" badge and empty-state title. */
  linkedStatusLabel: string;
  scopeLabel: string;
  usedByLabel: string;
  emptyMessage: string;
  shortcutsHeading: string;
  /** Cards that jump into an existing screen for one specific form. */
  shortcuts: SettingsLink[];
  relatedHeading: string;
}

export interface SettingsCategoryDef {
  key: string;
  title: string;
  description: string;
  scope: string;
  /** Extra words the search matches. */
  keywords: string;
  /** Screens that use these settings, shown as "Used by". */
  usedBy: string[];
  /** Existing screens where the rest of this area is managed. */
  links: SettingsLink[];
  overview?: SettingsOverview;
  /** Roles beyond owners and admins that may open it. */
  viewRoles: string[];
  /** Permission codes that also open it. */
  permissions: string[];
  /** Owners and admins only, matching the screens that were already limited to them. */
  ownerAdminOnly: boolean;
}

/** Roles that may change configuration. Mirrors the server's `SchoolPermissions.CONFIG_ADMIN_ROLES`. */
export const CONFIG_ADMIN_ROLES = [
  'SHOP_OWNER',
  'OWNER',
  'SCHOOL_OWNER',
  'SUPER_ADMIN',
  'ADMIN',
  'SCHOOL_ADMIN',
  'PRINCIPAL',
];

export const MANAGE_INSTITUTION_SETTINGS = 'MANAGE_INSTITUTION_SETTINGS';

/**
 * IC-CFG-5 / D11 — deep-link into ID Cards desk Configure fields panel.
 * Opened when `/admin/id-cards?configure=fields` (no parallel Customization sidebar).
 */
export const ID_CARD_FIELDS_ROUTE = '/admin/id-cards?configure=fields';

/** DOC-5 — Certificate Types (Classic / Formal theme picker); no new Document Design nav (D10). */
export const CERTIFICATE_TYPES_ROUTE = '/admin/certificate-types';

/** DOC-5 — Admit Card template in the shared Report & Certificate Designer. */
export const ADMIT_CARD_DESIGNER_ROUTE = '/admin/reports?template=admit_card';

/** Roles allowed to open `/admin/settings`. Anyone not an owner or admin sees only the categories their role allows. */
export const SETTINGS_VIEW_ROLES = [...CONFIG_ADMIN_ROLES, 'TEACHER', 'ACCOUNTANT', 'RECEPTION'];

const OWNER_ADMIN = ['SHOP_OWNER', 'OWNER', 'SCHOOL_OWNER', 'SUPER_ADMIN', 'ADMIN', 'SCHOOL_ADMIN'];

function def(
  key: string,
  title: string,
  description: string,
  scope: string,
  keywords: string,
  usedBy: string[],
  links: SettingsLink[],
  access: { roles?: string[]; permissions?: string[]; ownerAdminOnly?: boolean } = {},
  overview?: SettingsOverview,
): SettingsCategoryDef {
  return {
    key,
    title,
    description,
    scope,
    keywords,
    usedBy,
    links,
    viewRoles: access.roles ?? [],
    permissions: access.permissions ?? [],
    ownerAdminOnly: !!access.ownerAdminOnly,
    ...(overview ? { overview } : {}),
  };
}

export const SETTINGS_CATEGORIES: SettingsCategoryDef[] = [
  def('institution', 'Institution', 'Institution type, name, board, contact details, terminology labels and sidebar navigation.', 'Organisation / campus',
    'school college coaching board affiliation logo contact name preset terminology labels class grade section noun singular plural recently visited navigation sidebar show',
    ['Exam Marks', 'Fees', 'Admission', 'Directory', 'Class & Section Management', 'Menus', 'Reports', 'Documents', 'Admin sidebar'],
    [
      { label: 'Terminology & Labels', route: '/admin/settings/institution', fragment: 'terminology' },
      { label: 'Institution type and setup checklist', route: '/admin/settings' },
      { label: 'School profile', route: '/admin/settings/school-profile' },
      { label: 'Compliance profile', route: '/admin/compliance/profile', feature: 'FEATURE_CBSE_COMPLIANCE' },
      { label: 'Branding', route: '/admin/design-studio', feature: 'FEATURE_WHITE_LABEL' },
    ]),
  def('branches', 'Campuses', 'Campus registry, default campus and seat limits.', 'Organisation',
    'branch campus multi seat limit default', ['Every screen that has a campus switcher'],
    [{ label: 'Campuses', route: '/admin/branches', feature: 'FEATURE_MULTI_BRANCH' }]),
  def('academic', 'Academic', 'Class & Section Management, sessions, working days, holidays, and timetable.',
    'Organisation / campus / session', 'session year term semester holiday working days bell timetable class section grade terminology management',
    ['Attendance', 'Exams', 'Timetable', 'Fees', 'Admission'],
    [
      { label: 'Class & Section Management', route: '/admin/academic' },
      { label: 'School calendar', route: '/admin/school-calendar' },
      { label: 'Timetable', route: '/admin/timetable' },
      { label: 'Terminology & Labels', route: '/admin/settings/institution', fragment: 'terminology' },
    ],
    { roles: ['TEACHER'], permissions: ['MANAGE_ACADEMIC_STRUCTURE'] }),
  def('admission', 'Admission', 'Admission numbering, approval and family messages.', 'Organisation / campus / session',
    'admission number prefix separator padding enroll approve enquiry registration receipt',
    ['Admission desk', 'Student Master', 'Family messages'],
    [
      { label: 'Admission', route: '/admin/admission', feature: 'FEATURE_ADMISSION' },
      { label: 'Merit & seats', route: '/admin/admission/merit-seats', feature: 'FEATURE_ADMISSION' },
      { label: 'Admission number set-up', route: '/admin/settings/setup' },
      {
        label: 'Admission Form Settings',
        route: '/admin/admission/form-settings',
        feature: 'FEATURE_ADMISSION',
      },
      {
        label: 'Form Layout Configuration',
        route: '/admin/settings/form_layouts',
        feature: 'FEATURE_ADMISSION',
      },
      { label: 'Admission form fields (Advanced)', route: '/admin/forms', feature: 'FEATURE_FORM_BUILDER' },
    ],
    { roles: ['RECEPTION'], permissions: ['MANAGE_ADMISSIONS'] }),
  def('student', 'Students', 'Government IDs, photos, documents, guardians, promotions and master dropdowns.',
    'Organisation / campus / session', 'student aadhaar pen apaar samagra photo document guardian promotion transfer tc mask gender blood house category',
    ['Student Master', 'Student 360', 'Guardians', 'Certificates'],
    [
      { label: 'Directory', route: '/admin/student-directory', feature: 'FEATURE_STUDENT_MASTER' },
      {
        label: 'Health & discipline',
        route: '/admin/students/wellness',
        feature: 'FEATURE_STUDENT_MASTER',
      },
      { label: 'Promotions and transfers', route: '/admin/lifecycle' },
      { label: 'Privacy and consent', route: '/admin/privacy' },
    ],
    { roles: ['RECEPTION'], permissions: ['MANAGE_STUDENTS'] }),
  def('attendance', 'Attendance', 'Device matching, roster alerts and who is told when.',
    'Organisation / campus / session', 'attendance biometric device face confidence roster absent late alert cutoff',
    ['Attendance marking', 'Devices', 'Family alerts'],
    [
      { label: 'Attendance', route: '/admin/attendance', feature: 'FEATURE_ATTENDANCE' },
      { label: 'Attendance settings', route: '/admin/attendance/settings', feature: 'FEATURE_ATTENDANCE' },
      { label: 'Devices', route: '/admin/devices' },
      { label: 'Offline sync', route: '/admin/offline' },
    ],
    { roles: ['TEACHER'], permissions: ['MARK_ATTENDANCE'] }),
  def('exam', 'Exams', 'Result approval messages, grading bands and marks lock rules.', 'Organisation / campus / session',
    'exam marks grade band result publish approve report card passing maxMarks', ['Exam desk', 'Report cards', 'Parent portal'],
    [
      { label: 'Exam / Gradebook', route: '/admin/exam', feature: 'FEATURE_EXAM' },
      { label: 'Report cards', route: '/admin/exam/report-cards', feature: 'FEATURE_EXAM' },
      {
        label: 'Result approvals',
        route: '/admin/exam?tab=student',
        feature: 'FEATURE_EXAM',
      },
    ],
    { roles: ['TEACHER'], permissions: ['ENTER_MARKS', 'PUBLISH_RESULTS'] }),
  def('fee', 'Fees', 'Primary fee settings: currency, GST, late fees, reminders, scholarships and demand bills. Use Module Settings only for advanced raw keys.',
    'Organisation / campus / session', 'fee gst late fine scholarship discount reminder demand currency receipt hostel transport',
    ['Fee Counter', 'Demand bills', 'Parent portal', 'Reminders'],
    [
      { label: 'Standard fee structure', route: '/admin/finance-workspace?tab=structure', feature: 'FEATURE_FEE' },
      { label: 'Fee collection', route: '/admin/finance-workspace?tab=collection', feature: 'FEATURE_FEE' },
      { label: 'Fee desk', route: '/admin/finance-workspace?tab=dues', feature: 'FEATURE_FEE' },
      { label: 'Advanced raw keys (Module Settings)', route: '/admin/modules', feature: 'FEATURE_ADMIN_CONFIG' },
    ],
    { roles: ['ACCOUNTANT'], permissions: ['MANAGE_FEE_STRUCTURES', 'COLLECT_FEE'] }),
  def('staff_payroll', 'Staff and payroll', 'Staff directory and payroll approvals.', 'Organisation / campus / session',
    'staff employee payroll salary leave department designation', ['Staff list', 'Payroll runs', 'Leave'],
    [
      { label: 'Staff list', route: '/admin/staff-directory', feature: 'FEATURE_STAFF_MASTER' },
      { label: 'Staff access', route: '/admin/staff-access', feature: 'FEATURE_STAFF_MASTER' },
      { label: 'Payroll', route: '/admin/payroll', feature: 'FEATURE_PAYROLL' },
    ],
    { permissions: ['MANAGE_STAFF', 'MANAGE_PAYROLL'] }),
  def('communication', 'Communication', 'Message providers, templates and automatic triggers.', 'Organisation / campus',
    'sms email whatsapp push template trigger notification provider birthday defaulter', ['Comms Hub', 'WhatsApp', 'Notifications'],
    [
      { label: 'Comms Hub', route: '/admin/comms', feature: 'FEATURE_COMMS_HUB' },
      { label: 'WhatsApp', route: '/admin/whatsapp', feature: 'FEATURE_COMMS_HUB' },
      { label: 'Notifications', route: '/admin/notifications' },
    ]),
  def('library', 'Library', 'Library masters and approval messages.', 'Organisation / campus / session',
    'library book loan fine isbn barcode', ['Library desk'],
    [{ label: 'Library', route: '/admin/library', feature: 'FEATURE_LIBRARY' }]),
  def('transport', 'Transport', 'Transport masters and approval messages.', 'Organisation / campus / session',
    'transport bus route stop fare gps', ['Transport desk', 'Fee demand bills'],
    [{ label: 'Transport', route: '/admin/transport', feature: 'FEATURE_TRANSPORT' }]),
  def('hostel', 'Hostel', 'Hostel masters and approval messages.', 'Organisation / campus / session',
    'hostel room block mess warden allocation', ['Hostel desk', 'Fee demand bills'],
    [{ label: 'Hostel', route: '/admin/hostel', feature: 'FEATURE_HOSTEL' }]),
  def('inventory', 'Inventory', 'Item categories, stock thresholds and purchase approvals.', 'Organisation / campus',
    'inventory stock item purchase threshold', ['Ops depth'],
    [{ label: 'Operations', route: '/admin/ops', feature: 'FEATURE_OPS_DEPTH' }]),
  def('campus_security', 'Campus security', 'Gate pass, visitor and exit rules.', 'Organisation / campus',
    'gate pass otp visitor exit webcam security', ['Gate pass'],
    [{ label: 'Gate pass', route: '/admin/gate-pass', feature: 'FEATURE_STUDENT_MASTER' }]),
  def('lms', 'Learning', 'Homework, parent submissions and the external learning provider.',
    'Organisation / campus / session', 'lms homework assignment submission moodle google classroom zoom meet sso',
    ['Homework', 'Classroom', 'Online classes'],
    [
      { label: 'LMS', route: '/admin/lms', feature: 'FEATURE_LMS' },
      { label: 'Classroom', route: '/admin/classroom', feature: 'FEATURE_LMS' },
      { label: 'Online classes', route: '/admin/online-classes', feature: 'FEATURE_LMS' },
    ],
    { roles: ['TEACHER'] }),
  def('portals', 'Portals', 'What parents, students and teachers see in their portals.',
    'Organisation / campus / session', 'parent student teacher portal app toggle fee visibility report card publish',
    ['Parent portal', 'Student portal', 'Teacher portal'],
    [
      { label: 'Parents', route: '/admin/parents', feature: 'FEATURE_STUDENT_MASTER' },
      { label: 'App users', route: '/admin/app-users', feature: 'FEATURE_STUDENT_MASTER' },
    ]),
  def('forms_fields', 'Forms and fields',
    'Manage custom fields and form configurations used across different modules of your school management system.',
    'Organisation / campus / session',
    'form field custom builder wizard tabs section id card fields showOnIdCard idCardOrder student_master admission_form employee_master configure identity',
    ['Admission form', 'Student form', 'Staff form', 'ID Cards'],
    [
      {
        label: 'Form Builder',
        route: '/admin/forms',
        feature: 'FEATURE_FORM_BUILDER',
        description: 'Create, customize and manage dynamic forms for different school requirements.',
        actionLabel: 'Open Form Builder',
      },
      {
        label: 'ID Card Fields',
        route: ID_CARD_FIELDS_ROUTE,
        feature: 'FEATURE_REPORT_BUILDER',
        description: 'Configure the information and fields displayed on student and staff ID cards.',
        actionLabel: 'Open ID Card Fields',
      },
    ],
    { ownerAdminOnly: true },
    {
      linkedStatusLabel: 'Configured separately in each module',
      scopeLabel: 'Configuration scope',
      usedByLabel: 'Used in',
      emptyMessage:
        'This section provides an overview of form and field configurations across the school management system. These settings are maintained within their respective modules rather than on one central screen.',
      shortcutsHeading: 'Where to manage forms and fields',
      shortcuts: [
        {
          label: 'Admission Form',
          route: '/admin/forms?form=admission_form',
          feature: 'FEATURE_FORM_BUILDER',
          description: 'Manage admission fields',
          actionLabel: 'Open Admission Form',
        },
        {
          label: 'Student Form',
          route: '/admin/forms?form=student_master',
          feature: 'FEATURE_FORM_BUILDER',
          description: 'Manage student profile fields',
          actionLabel: 'Open Student Form',
        },
        {
          label: 'Staff Form',
          route: '/admin/forms?form=employee_master',
          feature: 'FEATURE_FORM_BUILDER',
          description: 'Manage staff information fields',
          actionLabel: 'Open Staff Form',
        },
      ],
      relatedHeading: 'Related configuration screens',
    }),
  def(
    'list_tables',
    'List & Table Configuration',
    'Column visibility, order, labels, density and page size for registered list pages.',
    'Organisation',
    'list table columns visibility order label width align density page size applications inbox toolbar configure listing',
    ['Applications', 'Student Directory', 'Staff Directory'],
    [
      { label: 'Applications list', route: '/admin/admission', feature: 'FEATURE_ADMISSION' },
      {
        label: 'Admission Form Settings',
        route: '/admin/admission/form-settings',
        feature: 'FEATURE_ADMISSION',
      },
    ],
    { roles: ['PRINCIPAL'] },
  ),
  def(
    'form_layouts',
    'Form Layout Configuration',
    'Tab order, labels, visibility and layout mode for registered long forms.',
    'Organisation',
    'form layout tabs wizard steps visibility order label students.admit admission_form student_master gate_pass school_profile compliance_profile admission_lead fee_structure employee_master compliance_document student admission application master staff fee configure multi-tab',
    ['Student Admission', 'Admission Application', 'Student Master', 'Fee Structure', 'Staff'],
    [
      { label: 'Add Student', route: '/admin/students', feature: 'FEATURE_STUDENT_MASTER' },
      { label: 'Student Master', route: '/admin/students', feature: 'FEATURE_STUDENT_MASTER' },
      { label: 'Applications', route: '/admin/admission', feature: 'FEATURE_ADMISSION' },
      {
        label: 'Admission Form Settings',
        route: '/admin/admission/form-settings',
        feature: 'FEATURE_ADMISSION',
      },
      { label: 'Form Builder', route: '/admin/forms', feature: 'FEATURE_FORM_BUILDER' },
    ],
    { roles: ['PRINCIPAL'] },
  ),
  def('workflows_rules', 'Workflows and rules', 'Approval workflows and automation rules.', 'Organisation / campus',
    'workflow approval rule automation sla condition inbox', ['Admission', 'Leave', 'Fee concessions', 'Approval Inbox'],
    [
      { label: 'Approval Inbox', route: '/admin/approvals' },
      { label: 'Workflows', route: '/admin/workflows', feature: 'FEATURE_WORKFLOW_BUILDER' },
      { label: 'Automation rules', route: '/admin/rules', feature: 'FEATURE_RULE_ENGINE' },
    ],
    { ownerAdminOnly: true }),
  def(
    'printing_branding',
    'Printing and branding',
    'School chrome, document templates, certificate themes, and PDF preview — without a separate Document Design nav.',
    'Organisation / campus',
    // DOC-5: searchable ops keywords for admit / certificate theme / PDF preview (D10 — deepen Settings).
    'print theme logo watermark id card fields showOnIdCard idCardOrder configure identity admit card marksheet certificate receipt template design affiliation address certificate theme classic formal layout bonafide character transfer pdf preview in-app preview document design report builder certificate types designer fee receipt qr chrome',
    [
      'ID cards',
      'Receipts',
      'Report cards',
      'Certificates',
      'Admit cards',
      'Fee counter',
      'Report Builder',
    ],
    [
      { label: 'Design Studio', route: '/admin/design-studio', feature: 'FEATURE_WHITE_LABEL' },
      {
        label: 'Document designer',
        route: '/admin/reports',
        feature: 'FEATURE_REPORT_BUILDER',
      },
      {
        label: 'Admit Card template',
        route: ADMIT_CARD_DESIGNER_ROUTE,
        feature: 'FEATURE_REPORT_BUILDER',
      },
      {
        label: 'Certificate Types & themes',
        route: CERTIFICATE_TYPES_ROUTE,
        feature: 'FEATURE_REPORT_BUILDER',
      },
      {
        label: 'All Certificates',
        route: '/admin/certificates',
        feature: 'FEATURE_REPORT_BUILDER',
      },
      {
        label: 'ID Card fields',
        route: ID_CARD_FIELDS_ROUTE,
        feature: 'FEATURE_REPORT_BUILDER',
      },
      { label: 'Reports hub', route: '/admin/reports-hub' },
    ],
    { ownerAdminOnly: true },
  ),
  def('localization', 'Localization', 'Language, currency, date format and time zone.', 'Organisation / campus',
    'language hindi english date time timezone currency paper a4 number format lakh', ['Every screen'],
    [{ label: 'Localization', route: '/admin/localization' }],
    { ownerAdminOnly: true }),
  def('security_audit', 'Security and audit', 'Roles, access, privacy and configuration history.', 'Organisation',
    'security role permission mfa privacy mask export audit history rollback',
    ['Sign-in', 'Staff access', 'Config audit'],
    [
      { label: 'Staff access', route: '/admin/staff-access', feature: 'FEATURE_STAFF_MASTER' },
      { label: 'Privacy and consent', route: '/admin/privacy' },
      { label: 'Config audit', route: '/admin/audit', feature: 'FEATURE_AUDIT_LOGS' },
    ],
    { ownerAdminOnly: true }),
  def('subscription', 'Subscription', 'Plan, features and usage against limits.', 'Organisation',
    'plan subscription billing invoice quota addon usage entitlement', ['Menus', 'Module gates'],
    [{ label: 'Subscription', route: '/admin/subscription' }],
    { ownerAdminOnly: true }),
];

export function categoryUrl(key: string): string {
  return `/admin/settings/${key}`;
}

export function findCategory(key: string | null | undefined): SettingsCategoryDef | undefined {
  return SETTINGS_CATEGORIES.find((c) => c.key === key);
}

export function isConfigAdmin(role: string | null | undefined): boolean {
  return CONFIG_ADMIN_ROLES.includes(roleKey(role));
}

/** Who may change a setting. Reading a category never implies this. */
export function canEditSettings(role: string | null | undefined, permissions: string[] = []): boolean {
  return isConfigAdmin(role) || permissions.includes(MANAGE_INSTITUTION_SETTINGS);
}

/**
 * Whether the signed-in person may open a category. Permissions are read from the token itself,
 * never through `hasPermission`, which treats a token with no permission codes as allowed.
 */
export function canViewCategory(
  category: SettingsCategoryDef,
  role: string | null | undefined,
  permissions: string[] = [],
): boolean {
  const r = roleKey(role);
  if (OWNER_ADMIN.includes(r)) {
    return true;
  }
  if (r === 'PRINCIPAL') {
    return !category.ownerAdminOnly;
  }
  if (category.viewRoles.map(roleKey).includes(r)) {
    return true;
  }
  if (category.permissions.some((p) => permissions.includes(p))) {
    return true;
  }
  return permissions.includes(MANAGE_INSTITUTION_SETTINGS) && !category.ownerAdminOnly;
}

export function visibleCategories(
  role: string | null | undefined,
  permissions: string[] = [],
): SettingsCategoryDef[] {
  return SETTINGS_CATEGORIES.filter((c) => canViewCategory(c, role, permissions));
}

export interface SettingsSearchHit {
  categoryKey: string;
  categoryTitle: string;
  kind: 'category' | 'setting' | 'screen';
  label: string;
  detail: string;
  route: string;
  score: number;
}

function scoreText(q: string, label: string, extra: string): number {
  const l = label.toLowerCase();
  if (l === q) return 100;
  if (l.startsWith(q)) return 80;
  if (l.split(/[\s/&-]+/).some((w) => w.startsWith(q))) return 60;
  if (l.includes(q)) return 40;
  if (extra.toLowerCase().includes(q)) return 20;
  return 0;
}

/** Searches category names, every typed setting's label and description, and the screens each category links to. */
export function searchSettings(
  query: string,
  categories: SettingsCategoryDef[],
  fieldsByCategory: Record<string, SettingFieldDef[]> = {},
): SettingsSearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return [];
  }
  const hits: SettingsSearchHit[] = [];
  for (const c of categories) {
    const url = categoryUrl(c.key);
    const own = scoreText(q, c.title, `${c.description} ${c.keywords}`);
    if (own) {
      hits.push({ categoryKey: c.key, categoryTitle: c.title, kind: 'category', label: c.title, detail: c.description, route: url, score: own + 10 });
    }
    for (const f of fieldsByCategory[c.key] ?? []) {
      const s = scoreText(q, f.label, `${f.description ?? ''} ${f.key} ${f.group ?? ''}`);
      if (s) {
        hits.push({ categoryKey: c.key, categoryTitle: c.title, kind: 'setting', label: f.label, detail: f.description ?? '', route: url, score: s });
      }
    }
    for (const l of [...c.links, ...(c.overview?.shortcuts ?? [])]) {
      const s = scoreText(q, l.label, l.description ?? '');
      if (s) {
        hits.push({ categoryKey: c.key, categoryTitle: c.title, kind: 'screen', label: l.label, detail: `Opens ${l.label}`, route: l.route, score: s - 5 });
      }
    }
  }
  return hits.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
}

/** Palette rows so every category is one keystroke away. */
export function settingsPaletteEntries(categories: SettingsCategoryDef[]): PaletteEntry[] {
  return categories.map((c) => ({
    id: `settings:${c.key}`,
    label: `Settings: ${c.title}`,
    group: 'Settings',
    url: categoryUrl(c.key),
    hint: c.description,
    icon: 'settings',
    keywords: `${c.keywords} ${c.title} settings`,
  }));
}

/** Items of a category's links the plan allows. `flags` of `null` means the plan could not be read, so nothing is hidden. */
export function linksOnPlan(
  category: SettingsCategoryDef,
  flags: Record<string, boolean> | null | undefined,
): SettingsLink[] {
  return category.links.filter((l) => !l.feature || !flags || flags[l.feature] === true);
}

/** Shortcut cards of a category's overview that the plan allows. */
export function shortcutsOnPlan(
  category: SettingsCategoryDef,
  flags: Record<string, boolean> | null | undefined,
): SettingsLink[] {
  return (category.overview?.shortcuts ?? []).filter((l) => !l.feature || !flags || flags[l.feature] === true);
}
