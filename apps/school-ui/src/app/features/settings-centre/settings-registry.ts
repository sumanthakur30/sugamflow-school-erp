import {
  CAMPUS_ADMIN_ROLES,
  CONFIG_ADMIN_ROLES,
  PLATFORM_ADMIN_ROLES,
} from '../../core/route-roles';

/**
 * Metadata for the Settings Centre landing page, area pages and global search.
 *
 * It stores no values and no plan or module catalog. Every page points at an existing route; its
 * `access` mirrors that route's guard data (a unit test checks this against `app.routes.ts`), and
 * Centre category pages are gated by `settings-categories.ts` exactly as the Centre gates them.
 */

/** Same shape as the route `data` read by `featureGuard`. */
export interface PageAccess {
  /** Plan flag. When the plan is known and lacks it, the page is hidden. */
  feature?: string;
  roles?: readonly string[];
  permissions?: readonly string[];
  /** Route `access: 'any'`: role OR permission instead of both. */
  any?: boolean;
}

/** How a saved value is scoped. Plain words come from {@link scopeLabel}. */
export type ScopeModel =
  /** module_settings: saved for the campus and session that are selected. */
  | 'campus-session'
  /** One copy for the whole school. */
  | 'school'
  /** One copy per campus. */
  | 'campus'
  /** School, campus or role layers, chosen on the page. */
  | 'layered';

export interface SettingsPageDef {
  id: string;
  title: string;
  description: string;
  /** Extra words search matches (business terms people actually type). */
  keywords: string;
  /** Existing route. Query string allowed. */
  route: string;
  /** Centre category page (`/admin/settings/<key>`): access comes from `settings-categories.ts`. */
  categoryKey?: string;
  /** Standalone screen guard, mirrored from `app.routes.ts`. */
  access?: PageAccess;
  /** Centre category that this screen stands in for, so every category stays reachable. */
  represents?: string;
  scope: ScopeModel;
  /**
   * The registry deliberately lists fewer roles than the route allows (the page only makes sense
   * for them). The route-consistency test then checks "subset of the route" instead of "equal".
   */
  narrowerThanRoute?: boolean;
}

export interface SettingsAreaDef {
  /** Letter used in the design docs (A to M). */
  letter: string;
  /** URL segment: `/admin/settings/areas/<slug>`. */
  slug: string;
  title: string;
  description: string;
  pages: SettingsPageDef[];
  /** Screens that live in another area but belong here too. They are listed under "Also useful here". */
  related?: string[];
  /** Technical area: shown last and only to people who can open at least one page. */
  advanced?: boolean;
}

export const SETTINGS_ROUTE_PREFIX = '/admin/settings/areas';

const WHOLE_SCHOOL_ADMIN = [...PLATFORM_ADMIN_ROLES, 'PRINCIPAL'];

export const SETTINGS_AREAS: SettingsAreaDef[] = [
  {
    letter: 'A',
    slug: 'organisation',
    title: 'Organisation & General',
    description: 'School identity, campuses, language and regional formats, plan.',
    pages: [
      {
        id: 'institution',
        title: 'Institution & terminology',
        description: 'Institution type, names used across the app, sidebar behaviour.',
        keywords: 'school college coaching type preset terminology labels class grade noun recently visited navigation',
        route: '/admin/settings/institution',
        categoryKey: 'institution',
        scope: 'campus-session',
      },
      {
        id: 'setup-checklist',
        title: 'Setup checklist and institution type',
        description: 'First-time setup steps, and the institution type (small school, college, coaching).',
        keywords: 'setup checklist first time institution type preset small large college coaching',
        route: '/admin/settings?legacy=1',
        access: { roles: CAMPUS_ADMIN_ROLES },
        scope: 'campus-session',
        narrowerThanRoute: true,
      },
      {
        id: 'school-profile',
        title: 'School profile',
        description: 'School name, board, contact details and the academic year.',
        keywords: 'name tagline sms name udise affiliation code contact phone email website session year months',
        route: '/admin/settings/school-profile',
        access: { roles: WHOLE_SCHOOL_ADMIN },
        scope: 'school',
      },
      {
        id: 'school-setup',
        title: 'School setup',
        description: 'Display name and the admission number format.',
        keywords: 'school name admission number prefix separator format first time setup',
        route: '/admin/settings/setup',
        access: { roles: WHOLE_SCHOOL_ADMIN },
        scope: 'campus-session',
      },
      {
        id: 'board-profile',
        title: 'Board profile',
        description: 'Board, affiliation and address details used for compliance reports.',
        keywords: 'cbse icse board compliance affiliation principal trust recognition udise address',
        route: '/admin/compliance/profile',
        access: { feature: 'FEATURE_CBSE_COMPLIANCE' },
        scope: 'school',
      },
      {
        id: 'campuses',
        title: 'Campuses',
        description: 'Campus list, default campus and campus limit.',
        keywords: 'branch campus multi seat limit default',
        route: '/admin/branches',
        access: { feature: 'FEATURE_MULTI_BRANCH', roles: CAMPUS_ADMIN_ROLES },
        represents: 'branches',
        scope: 'school',
      },
      {
        id: 'localization',
        title: 'Language & regional formats',
        description: 'Language, currency, date and time formats, paper size.',
        keywords: 'localization language currency date time format number address paper size hindi',
        route: '/admin/localization',
        access: { roles: PLATFORM_ADMIN_ROLES },
        represents: 'localization',
        scope: 'campus',
      },
      {
        id: 'subscription',
        title: 'Subscription',
        description: 'Your plan, licence, limits and usage.',
        keywords: 'plan subscription billing invoice quota addon usage entitlement licence license',
        route: '/admin/subscription',
        access: { roles: PLATFORM_ADMIN_ROLES },
        represents: 'subscription',
        scope: 'school',
      },
    ],
  },
  {
    letter: 'B',
    slug: 'admission-students',
    title: 'Admission & Students',
    description: 'Admission numbers, approval, student identity, photos, documents, guardians.',
    pages: [
      {
        id: 'admission',
        title: 'Admission',
        description: 'Admission numbering, approval and family messages.',
        keywords: 'admission number prefix separator padding enroll approve enquiry registration receipt',
        route: '/admin/settings/admission',
        categoryKey: 'admission',
        scope: 'campus-session',
      },
      {
        id: 'students',
        title: 'Students',
        description: 'Photos, documents, guardians, promotions and master dropdown lists.',
        keywords: 'student aadhaar pen apaar photo document guardian promotion transfer gender blood group house category',
        route: '/admin/settings/student',
        categoryKey: 'student',
        scope: 'campus-session',
      },
      {
        id: 'admission-form-settings',
        title: 'Admission form settings',
        description: 'Which admission form fields are on, and the printed form header.',
        keywords: 'admission form fields enable disable show when print header logo watermark',
        route: '/admin/admission/form-settings',
        access: { feature: 'FEATURE_ADMISSION', roles: CAMPUS_ADMIN_ROLES },
        scope: 'school',
      },
    ],
    related: ['school-setup'],
  },
  {
    letter: 'C',
    slug: 'staff-hr',
    title: 'Staff & HR',
    description: 'Staff directory and payroll approvals.',
    pages: [
      {
        id: 'staff-payroll',
        title: 'Staff and payroll',
        description: 'Staff directory and payroll approval messages.',
        keywords: 'staff employee payroll salary leave department designation teacher defaults',
        route: '/admin/settings/staff_payroll',
        categoryKey: 'staff_payroll',
        scope: 'campus-session',
      },
    ],
    related: ['staff-access'],
  },
  {
    letter: 'D',
    slug: 'academic',
    title: 'Academic',
    description: 'Classes and sections, calendar, timetable, exams and learning.',
    pages: [
      {
        id: 'class-section',
        title: 'Class & Section Management',
        description: 'Classes, sections, subjects and teaching assignments.',
        keywords: 'class section subject teacher assignment ladder grade',
        route: '/admin/academic',
        access: { roles: CONFIG_ADMIN_ROLES, permissions: ['MANAGE_ACADEMIC_STRUCTURE'], any: true },
        represents: 'academic',
        scope: 'campus-session',
      },
      {
        id: 'school-calendar',
        title: 'School calendar',
        description: 'Working days, holidays and events.',
        keywords: 'calendar holiday working days events weekend',
        route: '/admin/school-calendar',
        access: { roles: [...CAMPUS_ADMIN_ROLES, 'TEACHER', 'STAFF'] },
        represents: 'academic',
        scope: 'campus-session',
      },
      {
        id: 'timetable',
        title: 'Timetable',
        description: 'Periods, rooms, timetable generation and substitutions.',
        keywords: 'timetable periods bell schedule rooms substitute',
        route: '/admin/timetable',
        access: { roles: CAMPUS_ADMIN_ROLES },
        represents: 'academic',
        scope: 'campus-session',
      },
      {
        id: 'exams',
        title: 'Exams',
        description: 'Result approval messages, grading bands and marks lock rules.',
        keywords: 'exam marks grade band result publish approve report card passing max marks',
        route: '/admin/settings/exam',
        categoryKey: 'exam',
        scope: 'campus-session',
      },
      {
        id: 'learning',
        title: 'Learning',
        description: 'Homework, parent submissions and the external learning provider.',
        keywords: 'lms homework assignment submission moodle google classroom zoom meet sso learning',
        route: '/admin/settings/lms',
        categoryKey: 'lms',
        scope: 'campus-session',
      },
    ],
  },
  {
    letter: 'E',
    slug: 'attendance',
    title: 'Attendance',
    description: 'School-day times, late and absent rules, alerts and devices.',
    pages: [
      {
        id: 'attendance',
        title: 'Attendance',
        description: 'Device matching, roster alerts and who is told when.',
        keywords: 'attendance biometric device face confidence roster absent late alert cutoff',
        route: '/admin/settings/attendance',
        categoryKey: 'attendance',
        scope: 'campus-session',
      },
      {
        id: 'attendance-settings',
        title: 'Attendance rules',
        description: 'School-day times, when someone counts as late or absent, and alerts.',
        keywords: 'attendance rules punch in out late half day auto absent cutoff roster channels',
        route: '/admin/attendance/settings',
        access: { feature: 'FEATURE_ATTENDANCE', roles: CAMPUS_ADMIN_ROLES },
        scope: 'campus-session',
      },
      {
        id: 'devices',
        title: 'Attendance devices',
        description: 'Register devices, turn them on or off.',
        keywords: 'device adapter camera face machine register',
        route: '/admin/devices',
        access: { feature: 'FEATURE_ATTENDANCE', roles: CAMPUS_ADMIN_ROLES },
        scope: 'campus',
      },
      {
        id: 'biometric',
        title: 'Biometric attendance',
        description: 'Biometric devices, enrolments, punches and rules.',
        keywords: 'biometric fingerprint punch enrol enrollment device rules',
        route: '/admin/biometric',
        access: { feature: 'FEATURE_ATTENDANCE', roles: CAMPUS_ADMIN_ROLES },
        scope: 'campus',
      },
      {
        id: 'offline',
        title: 'Offline attendance',
        description: 'Offline status and manual sync tools.',
        keywords: 'offline sync queue internet',
        route: '/admin/offline',
        access: { feature: 'FEATURE_OFFLINE_MODE', roles: CAMPUS_ADMIN_ROLES },
        scope: 'campus-session',
      },
    ],
  },
  {
    letter: 'F',
    slug: 'fees-finance',
    title: 'Fees & Finance',
    description: 'Fee structure, currency, GST, late fees, reminders and receipts.',
    pages: [
      {
        id: 'fees',
        title: 'Fees',
        description: 'Currency, GST, late fees, reminders, scholarships and receipts.',
        keywords: 'fee gst late fine scholarship discount reminder demand currency receipt hostel transport',
        route: '/admin/settings/fee',
        categoryKey: 'fee',
        scope: 'campus-session',
      },
      {
        id: 'standard-fees',
        title: 'Standard fee structure',
        description: 'Fee types and the amount each class pays.',
        keywords: 'fee structure class amount tuition admission annual frequency head',
        route: '/admin/settings/fees',
        access: { feature: 'FEATURE_FEE' },
        scope: 'school',
      },
    ],
  },
  {
    letter: 'G',
    slug: 'communication-portals',
    title: 'Communication & Portals',
    description: 'Which channel each notice uses, and what parents, students and teachers see.',
    pages: [
      {
        id: 'communication',
        title: 'Communication',
        description: 'Default channels and message options.',
        keywords: 'sms email whatsapp push template trigger notification provider birthday defaulter channel',
        route: '/admin/settings/communication',
        categoryKey: 'communication',
        scope: 'campus-session',
      },
      {
        id: 'notifications',
        title: 'Notification channels',
        description: 'Choose the channels each school event uses.',
        keywords: 'notification channel sms whatsapp email push event routing notice',
        route: '/admin/notifications',
        scope: 'school',
      },
      {
        id: 'portals',
        title: 'Portals',
        description: 'What parents, students and teachers see in their portals.',
        keywords: 'parent student teacher portal app toggle fee visibility report card publish',
        route: '/admin/settings/portals',
        categoryKey: 'portals',
        scope: 'campus-session',
      },
    ],
  },
  {
    letter: 'H',
    slug: 'forms-customisation',
    title: 'Forms & Customisation',
    description: 'Admission, student and staff forms, ID card fields, layouts, list columns and menus.',
    pages: [
      {
        id: 'forms-fields',
        title: 'Forms and fields',
        description: 'Where each form, custom field and ID card field is managed.',
        keywords: 'form field custom builder wizard tabs section id card fields configure identity',
        route: '/admin/settings/forms_fields',
        categoryKey: 'forms_fields',
        scope: 'school',
      },
      {
        id: 'form-builder',
        title: 'Form Builder',
        description: 'Edit admission, student, staff and other form definitions.',
        keywords: 'form builder admission student staff parent employee master form definition publish',
        route: '/admin/forms',
        access: { feature: 'FEATURE_FORM_BUILDER', roles: PLATFORM_ADMIN_ROLES },
        scope: 'school',
      },
      {
        id: 'custom-fields',
        title: 'Custom student fields',
        description: 'Add your own fields to the student record.',
        keywords: 'custom field extra student aadhaar pen apaar samagra free field',
        route: '/admin/forms/custom-fields',
        access: { feature: 'FEATURE_FORM_BUILDER', roles: PLATFORM_ADMIN_ROLES },
        scope: 'school',
      },
      {
        id: 'id-card-fields',
        title: 'ID card fields',
        description: 'Choose which fields print on student ID cards.',
        keywords: 'id card fields print show on id card order identity',
        route: '/admin/id-cards?configure=fields',
        access: { feature: 'FEATURE_REPORT_BUILDER', roles: CONFIG_ADMIN_ROLES },
        scope: 'school',
      },
      {
        id: 'form-layouts',
        title: 'Form layouts',
        description: 'Tab order, labels and visibility of long forms.',
        keywords: 'form layout tabs wizard steps visibility order label',
        route: '/admin/settings/form_layouts',
        categoryKey: 'form_layouts',
        scope: 'layered',
      },
      {
        id: 'list-tables',
        title: 'List & table columns',
        description: 'Column visibility, order, labels, density and page size.',
        keywords: 'list table columns visibility order label width density page size',
        route: '/admin/settings/list_tables',
        categoryKey: 'list_tables',
        scope: 'layered',
      },
      {
        id: 'menu-builder',
        title: 'Menu Builder',
        description: 'Rename, reorder or hide sidebar menu items.',
        keywords: 'menu sidebar navigation rename reorder hide',
        route: '/admin/menus',
        access: { feature: 'FEATURE_ADMIN_CONFIG', roles: PLATFORM_ADMIN_ROLES },
        scope: 'school',
      },
    ],
  },
  {
    letter: 'I',
    slug: 'workflow-automation',
    title: 'Workflow & Automation',
    description: 'Approval steps and automatic rules.',
    pages: [
      {
        id: 'workflows-rules',
        title: 'Workflows and rules',
        description: 'Overview of approval workflows and automation rules.',
        keywords: 'workflow approval rule automation sla condition inbox',
        route: '/admin/settings/workflows_rules',
        categoryKey: 'workflows_rules',
        scope: 'school',
      },
      {
        id: 'workflows',
        title: 'Approval workflows',
        description: 'Steps, approvers and SLA for admission, leave and other approvals.',
        keywords: 'workflow approval steps approver role sla leave concession',
        route: '/admin/workflows',
        access: { feature: 'FEATURE_WORKFLOW_BUILDER', roles: PLATFORM_ADMIN_ROLES },
        scope: 'school',
      },
      {
        id: 'rules',
        title: 'Automation rules',
        description: 'If-then rules that run during admission, fees, exams and more.',
        keywords: 'automation rule engine condition action trigger',
        route: '/admin/rules',
        access: { feature: 'FEATURE_RULE_ENGINE', roles: PLATFORM_ADMIN_ROLES },
        scope: 'school',
      },
    ],
  },
  {
    letter: 'J',
    slug: 'appearance-documents',
    title: 'Appearance, Branding & Documents',
    description: 'Logo and colours, printed documents, certificates and the public website.',
    pages: [
      {
        id: 'printing-branding',
        title: 'Printing and branding',
        description: 'What each printed document shows, plus links to design tools.',
        keywords: 'print theme logo watermark id card admit card marksheet certificate receipt template affiliation',
        route: '/admin/settings/printing_branding',
        categoryKey: 'printing_branding',
        scope: 'campus-session',
      },
      {
        id: 'design-studio',
        title: 'Branding (Design Studio)',
        description: 'School name, logos, colours and login screen.',
        keywords: 'branding design studio logo favicon colour color theme login background font white label',
        route: '/admin/design-studio',
        access: { feature: 'FEATURE_WHITE_LABEL', roles: PLATFORM_ADMIN_ROLES },
        scope: 'campus',
      },
      {
        id: 'document-designer',
        title: 'Document designer',
        description: 'Design ID cards, admit cards, report cards and receipts.',
        keywords: 'document designer report card admit card id card receipt template canvas',
        route: '/admin/reports',
        access: { feature: 'FEATURE_REPORT_BUILDER', roles: CAMPUS_ADMIN_ROLES },
        scope: 'school',
      },
      {
        id: 'certificate-types',
        title: 'Certificate types',
        description: 'Certificate catalogue, themes and numbering.',
        keywords: 'certificate types transfer tc bonafide theme numbering',
        route: '/admin/certificate-types',
        access: { feature: 'FEATURE_REPORT_BUILDER', roles: CAMPUS_ADMIN_ROLES },
        scope: 'school',
      },
      {
        id: 'website-cms',
        title: 'School website',
        description: 'Pages, news, events, gallery, theme and mandatory disclosure.',
        keywords: 'website cms pages news events gallery seo domain disclosure',
        route: '/admin/website-cms',
        access: { feature: 'FEATURE_WEBSITE_CMS', roles: PLATFORM_ADMIN_ROLES },
        scope: 'school',
      },
    ],
  },
  {
    letter: 'K',
    slug: 'security-access',
    title: 'Security & Access',
    description: 'Who can sign in and do what, privacy and consent, change history.',
    pages: [
      {
        id: 'staff-access',
        title: 'Staff access',
        description: 'Who can sign in and which actions they can take.',
        keywords: 'staff access role permission invite login teacher defaults',
        route: '/admin/staff-access',
        access: { feature: 'FEATURE_STAFF_MASTER', roles: CAMPUS_ADMIN_ROLES, permissions: ['MANAGE_STAFF'] },
        represents: 'security_audit',
        scope: 'school',
      },
      {
        id: 'privacy',
        title: 'Privacy and consent',
        description: 'Privacy notice, consent and data requests.',
        keywords: 'privacy consent dpdp notice data request',
        route: '/admin/privacy',
        access: { feature: 'FEATURE_STUDENT_MASTER', roles: ['SHOP_OWNER', 'SUPER_ADMIN', 'ADMIN', 'PRINCIPAL', 'OWNER'] },
        represents: 'security_audit',
        scope: 'school',
      },
      {
        id: 'config-audit',
        title: 'Change history',
        description: 'Who changed configuration, with rollback.',
        keywords: 'audit history changes rollback config log who changed',
        route: '/admin/audit',
        access: { feature: 'FEATURE_AUDIT_LOGS', roles: PLATFORM_ADMIN_ROLES },
        represents: 'security_audit',
        scope: 'school',
      },
    ],
  },
  {
    letter: 'L',
    slug: 'campus-operations',
    title: 'Campus Operations',
    description: 'Library, hostel, transport, inventory and campus security rules.',
    pages: [
      {
        id: 'library',
        title: 'Library',
        description: 'Library masters and approval messages.',
        keywords: 'library book loan fine isbn barcode',
        route: '/admin/settings/library',
        categoryKey: 'library',
        scope: 'campus-session',
      },
      {
        id: 'transport',
        title: 'Transport',
        description: 'Transport masters and approval messages.',
        keywords: 'transport bus route stop fare gps',
        route: '/admin/settings/transport',
        categoryKey: 'transport',
        scope: 'campus-session',
      },
      {
        id: 'hostel',
        title: 'Hostel',
        description: 'Hostel masters and approval messages.',
        keywords: 'hostel room block mess warden allocation',
        route: '/admin/settings/hostel',
        categoryKey: 'hostel',
        scope: 'campus-session',
      },
      {
        id: 'inventory',
        title: 'Inventory',
        description: 'Stock thresholds and purchase approvals.',
        keywords: 'inventory stock item purchase threshold',
        route: '/admin/settings/inventory',
        categoryKey: 'inventory',
        scope: 'campus-session',
      },
      {
        id: 'campus-security',
        title: 'Campus security',
        description: 'Gate pass, visitor and exit rules.',
        keywords: 'gate pass otp visitor exit webcam security',
        route: '/admin/settings/campus_security',
        categoryKey: 'campus_security',
        scope: 'campus-session',
      },
    ],
  },
  {
    letter: 'M',
    slug: 'advanced',
    title: 'Advanced configuration',
    description: 'Raw keys and developer-level controls. For support use.',
    advanced: true,
    pages: [
      {
        id: 'module-settings',
        title: 'Module Settings (Advanced)',
        description: 'Raw key editor for any module. Use only when asked by support.',
        keywords: 'module settings advanced raw keys json technical developer',
        route: '/admin/modules',
        access: { feature: 'FEATURE_ADMIN_CONFIG', roles: PLATFORM_ADMIN_ROLES },
        scope: 'campus-session',
      },
      {
        id: 'ai-config',
        title: 'AI features',
        description: 'AI feature switches. Kept under Advanced.',
        keywords: 'ai artificial intelligence chatbot assistant',
        route: '/admin/ai',
        access: { feature: 'FEATURE_AI', roles: PLATFORM_ADMIN_ROLES },
        scope: 'school',
      },
    ],
  },
];

export function allPages(): SettingsPageDef[] {
  return SETTINGS_AREAS.flatMap((a) => a.pages);
}

export function findPage(id: string): SettingsPageDef | undefined {
  return allPages().find((p) => p.id === id);
}

export function findArea(slug: string | null | undefined): SettingsAreaDef | undefined {
  return SETTINGS_AREAS.find((a) => a.slug === slug);
}

export function areaOfPage(pageId: string): SettingsAreaDef | undefined {
  return SETTINGS_AREAS.find((a) => a.pages.some((p) => p.id === pageId));
}

export function areaUrl(slug: string): string {
  return `${SETTINGS_ROUTE_PREFIX}/${slug}`;
}

/** Path part of a route, lower-cased, without query or fragment. */
export function routePath(route: string): string {
  return route.split('#')[0].split('?')[0].replace(/\/+$/, '').toLowerCase();
}

/** Pages whose route path equals `href`'s path (several pages can share one screen). */
export function pagesForHref(href: string): SettingsPageDef[] {
  const path = routePath(href);
  return allPages().filter((p) => routePath(p.route) === path);
}

const SCOPE_LABEL: Record<ScopeModel, string> = {
  'campus-session': 'Campus and session',
  school: 'Whole school',
  campus: 'This campus only',
  layered: 'School, campus or role',
};

export function scopeLabel(scope: ScopeModel): string {
  return SCOPE_LABEL[scope];
}

export function queryOf(route: string): { path: string; queryParams: Record<string, string> } {
  const [pathPart, rest = ''] = route.split('#')[0].split('?');
  const queryParams: Record<string, string> = {};
  for (const pair of rest.split('&').filter(Boolean)) {
    const [k, v = ''] = pair.split('=');
    queryParams[decodeURIComponent(k)] = decodeURIComponent(v);
  }
  return { path: pathPart, queryParams };
}

/** The registry page that stands for a Centre category: its own page first, else one that represents it. */
export function pageForCategory(categoryKey: string): SettingsPageDef | undefined {
  const pages = allPages();
  return pages.find((p) => p.categoryKey === categoryKey) ?? pages.find((p) => p.represents === categoryKey);
}

export function areaForCategory(categoryKey: string): SettingsAreaDef | undefined {
  const page = pageForCategory(categoryKey);
  return page ? areaOfPage(page.id) : undefined;
}
