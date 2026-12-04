import { roleKey } from '../../core/role-label';

export type DashboardPersona =
  | 'SUPER_ADMIN'
  | 'OWNER'
  | 'RECEPTION'
  | 'ACCOUNTANT'
  | 'TEACHER'
  | 'PARENT'
  | 'STUDENT'
  | 'STAFF';

export type DashboardSource =
  | 'config'
  | 'students'
  | 'staff'
  | 'admissions'
  | 'attendance'
  | 'fees'
  | 'issues'
  | 'finance'
  | 'salary'
  | 'teacherScope'
  | 'accessScope'
  | 'mySlots';

export type ExceptionGroupId = 'attendance' | 'fees' | 'documents';

export type WidgetId = 'kpis' | 'quickActions' | 'priority' | 'attention' | 'exceptions';

export const DEFAULT_WIDGET_ORDER: WidgetId[] = [
  'kpis',
  'quickActions',
  'priority',
  'attention',
  'exceptions',
];

export interface QuickAction {
  label: string;
  route: string;
  queryParams?: Record<string, string>;
  feature?: string;
  permissions?: string[];
}

export function dashboardPersona(role: string | null | undefined): DashboardPersona {
  const key = roleKey(role);
  switch (key) {
    case 'SUPER_ADMIN':
      return 'SUPER_ADMIN';
    case 'SHOP_OWNER':
    case 'OWNER':
    case 'ADMIN':
    case 'PRINCIPAL':
      return 'OWNER';
    case 'RECEPTION':
    case 'RECEPTIONIST':
      return 'RECEPTION';
    case 'ACCOUNTANT':
    case 'ACCOUNTS':
    case 'FINANCE':
      return 'ACCOUNTANT';
    case 'TEACHER':
      return 'TEACHER';
    case 'PARENT':
    case 'GUARDIAN':
      return 'PARENT';
    case 'STUDENT':
      return 'STUDENT';
    default:
      return 'STAFF';
  }
}

const FINANCE_KPIS = ['feeIncome', 'pendingFees', 'netProfit', 'salary', 'students', 'inactiveStudents'];

const ROLE_KPIS: Record<string, string[]> = {
  PRINCIPAL: [
    'students',
    'inactiveStudents',
    'staff',
    'inactiveStaff',
    'admissions',
    'feeIncome',
    'pendingFees',
    'attendance',
  ],
  ACCOUNTANT: FINANCE_KPIS,
  ACCOUNTS: FINANCE_KPIS,
  FINANCE: FINANCE_KPIS,
  RECEPTION: ['admissions', 'students', 'inactiveStudents', 'attendance', 'staff', 'inactiveStaff'],
  RECEPTIONIST: ['admissions', 'students', 'inactiveStudents', 'attendance', 'staff', 'inactiveStaff'],
  LIBRARIAN: ['library', 'students', 'inactiveStudents', 'staff', 'inactiveStaff', 'attendance'],
  TEACHER: ['classes', 'scopedStudents', 'slots', 'attendance'],
};

const DEFAULT_KPIS = ['students', 'pendingFees', 'attendance', 'admissions'];

/** KPI cards each role has always seen. Unchanged by Slice 2. */
export function kpiIdsForRole(role: string | null | undefined): string[] {
  const key = roleKey(role);
  const persona = dashboardPersona(key);
  if (persona === 'OWNER' && key !== 'PRINCIPAL') {
    return DEFAULT_KPIS;
  }
  if (persona === 'SUPER_ADMIN') {
    return DEFAULT_KPIS;
  }
  return ROLE_KPIS[key] ?? DEFAULT_KPIS;
}

const KPI_SOURCES: Record<string, DashboardSource[]> = {
  students: ['students'],
  inactiveStudents: ['students'],
  staff: ['staff'],
  inactiveStaff: ['staff'],
  admissions: ['admissions'],
  attendance: ['attendance'],
  feeIncome: ['finance'],
  pendingFees: ['finance'],
  netProfit: ['finance'],
  salary: ['salary', 'finance'],
  fees: ['fees'],
  library: ['issues'],
  classes: ['teacherScope'],
  scopedStudents: ['accessScope'],
  slots: ['mySlots'],
};

/**
 * The data sources a role actually renders. Everything else is not requested,
 * which is how the dashboard cuts its request fan-out without a new backend call.
 */
export function sourcesForRole(role: string | null | undefined): DashboardSource[] {
  const key = roleKey(role);
  const out = new Set<DashboardSource>(['config']);
  for (const id of kpiIdsForRole(key)) {
    for (const source of KPI_SOURCES[id] ?? []) {
      out.add(source);
    }
  }
  if (key === 'TEACHER') {
    out.add('teacherScope');
    out.add('mySlots');
  } else {
    out.add('admissions');
    out.add('attendance');
  }
  return [...out];
}

/** Which exception lists a role sees. Leadership sees all three, finance only fee risk. */
export function exceptionGroupsForRole(role: string | null | undefined): ExceptionGroupId[] {
  const persona = dashboardPersona(role);
  if (persona === 'OWNER' || persona === 'SUPER_ADMIN') {
    return ['attendance', 'fees', 'documents'];
  }
  if (persona === 'ACCOUNTANT') {
    return ['fees'];
  }
  return [];
}

const QUICK_ACTIONS: Record<DashboardPersona, QuickAction[]> = {
  SUPER_ADMIN: [
    { label: 'Add student', route: '/admin/students', queryParams: { add: '1' }, feature: 'FEATURE_STUDENT_MASTER' },
    { label: 'Collect fee', route: '/admin/fee', feature: 'FEATURE_FEE', permissions: ['MANAGE_FINANCE'] },
    { label: 'Send notice', route: '/admin/notifications' },
    { label: 'Support tickets', route: '/admin/support/tickets' },
    { label: 'Ask the school', route: '/admin/ask', feature: 'FEATURE_AI' },
  ],
  OWNER: [
    { label: 'Mark attendance', route: '/admin/attendance', feature: 'FEATURE_ATTENDANCE' },
    { label: 'Review admissions', route: '/admin/admission', feature: 'FEATURE_ADMISSION' },
    { label: 'Send notice', route: '/admin/notifications' },
    { label: 'Ask the school', route: '/admin/ask', feature: 'FEATURE_AI' },
  ],
  RECEPTION: [
    { label: 'New enquiry', route: '/admin/leads', feature: 'FEATURE_ADMISSION' },
    { label: 'New application', route: '/admin/admission', queryParams: { new: '1' }, feature: 'FEATURE_ADMISSION' },
    { label: 'Issue gate pass', route: '/admin/gate-pass', feature: 'FEATURE_STUDENT_MASTER' },
    { label: 'Find student', route: '/admin/students', feature: 'FEATURE_STUDENT_MASTER' },
  ],
  ACCOUNTANT: [
    { label: 'Collect fee', route: '/admin/fee', feature: 'FEATURE_FEE', permissions: ['MANAGE_FINANCE'] },
    { label: 'Finance overview', route: '/admin/finance', feature: 'FEATURE_FEE', permissions: ['MANAGE_FINANCE'] },
    { label: 'Income & expense', route: '/admin/income-expense', feature: 'FEATURE_FEE' },
    { label: 'Reports', route: '/admin/reports-hub' },
  ],
  TEACHER: [
    { label: 'Mark attendance', route: '/teacher/attendance' },
    { label: 'Enter marks', route: '/teacher/gradebook' },
    { label: 'Post homework', route: '/teacher/homework', feature: 'FEATURE_LMS' },
    { label: 'My students', route: '/teacher/students' },
  ],
  PARENT: [
    { label: 'Attendance', route: '/parent/attendance' },
    { label: 'Fees', route: '/parent/fees' },
    { label: 'Exams', route: '/parent/exams' },
    { label: 'Report cards', route: '/parent/report-cards' },
    { label: 'Homework', route: '/parent/homework', feature: 'FEATURE_LMS' },
  ],
  STUDENT: [
    { label: 'Attendance', route: '/student/attendance' },
    { label: 'Exams', route: '/student/exams' },
    { label: 'Report cards', route: '/student/report-cards' },
    { label: 'Homework', route: '/student/homework', feature: 'FEATURE_LMS' },
  ],
  STAFF: [
    { label: 'Student directory', route: '/admin/student-directory', feature: 'FEATURE_STUDENT_MASTER' },
    { label: 'Reports', route: '/admin/reports-hub' },
  ],
};

export function quickActionsFor(persona: DashboardPersona): QuickAction[] {
  return QUICK_ACTIONS[persona];
}

/** Hides actions the school's plan or the user's permissions do not allow. */
export function allowedQuickActions(
  actions: QuickAction[],
  isEnabled: (feature: string | undefined) => boolean,
  hasAnyPermission: (codes: string[]) => boolean,
): QuickAction[] {
  return actions.filter(
    (action) =>
      isEnabled(action.feature) &&
      (!action.permissions?.length || hasAnyPermission(action.permissions)),
  );
}

export interface WidgetLayout {
  order: WidgetId[];
  hidden: Set<WidgetId>;
}

const KNOWN_WIDGETS = new Set<string>(DEFAULT_WIDGET_ORDER);

/**
 * Reads `hiddenWidgets` and `widgetOrder` from the saved role dashboard config.
 * Configs saved before this existed carry other keys (`widgets: ["summary", ...]`);
 * those are ignored so nothing a role already sees disappears.
 */
export function widgetLayout(config: unknown): WidgetLayout {
  const raw = (config ?? {}) as { hiddenWidgets?: unknown; widgetOrder?: unknown };
  const pick = (value: unknown): WidgetId[] =>
    Array.isArray(value)
      ? value.map((item) => String(item)).filter((item): item is WidgetId => KNOWN_WIDGETS.has(item))
      : [];
  const requested = pick(raw.widgetOrder);
  const order = [...new Set([...requested, ...DEFAULT_WIDGET_ORDER])];
  return { order, hidden: new Set(pick(raw.hiddenWidgets)) };
}

export interface CacheScope {
  org: string;
  branch: string;
  session: string;
  role: string;
  user: string;
}

export function cacheKey(scope: CacheScope, source: string): string {
  return [scope.org, scope.branch, scope.session, scope.role, scope.user, source].join('|');
}
