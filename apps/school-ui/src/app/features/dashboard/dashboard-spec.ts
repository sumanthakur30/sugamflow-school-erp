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

/**
 * FP-0a — resolve honest unavailable source labels for the dashboard footer.
 * Prefer the API list; if it is empty, infer from null summary maps (never invent KPIs).
 */
export function resolveUnavailableSources(payload: {
  unavailableSources?: string[] | null;
  students?: unknown;
  staff?: unknown;
  fees?: unknown;
  finance?: unknown;
  admissions?: unknown;
  leads?: unknown;
  attendance?: unknown;
}): string[] {
  const fromApi = Array.isArray(payload.unavailableSources)
    ? [
        ...new Set(
          payload.unavailableSources.filter(
            (s): s is string => typeof s === 'string' && !!s.trim(),
          ),
        ),
      ]
    : [];
  if (fromApi.length) {
    return fromApi;
  }
  const inferred: string[] = [];
  if (payload.students == null) inferred.push('students');
  if (payload.staff == null) inferred.push('staff');
  if (payload.fees == null && payload.finance == null) inferred.push('fees');
  if (payload.admissions == null) inferred.push('admissions');
  if (payload.leads == null) inferred.push('leads');
  if (payload.attendance == null) inferred.push('attendance');
  return inferred;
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

/** KPI cards for the seven Slice 2 workspaces (plus staff fallback). */
export function kpiIdsForRole(role: string | null | undefined): string[] {
  const key = roleKey(role);
  const persona = dashboardPersona(key);
  switch (persona) {
    case 'SUPER_ADMIN':
      return ['students', 'staff', 'pendingFees', 'admissions'];
    case 'OWNER':
      return key === 'PRINCIPAL'
        ? ['students', 'attendance', 'pendingFees', 'admissions']
        : ['students', 'attendance', 'pendingFees', 'admissions'];
    case 'RECEPTION':
      return ['admissions', 'leads', 'students', 'attendance'];
    case 'ACCOUNTANT':
      return ['collectedToday', 'feeIncome', 'pendingFees', 'overdueFees'];
    case 'TEACHER':
      return ['classes', 'scopedStudents', 'slots', 'attendance'];
    case 'PARENT':
      return ['attendance', 'pendingFees', 'admissions', 'students'];
    case 'STUDENT':
      return ['attendance', 'slots', 'admissions', 'students'];
    default:
      return ['students', 'pendingFees', 'attendance', 'admissions'];
  }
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
    { label: 'Support tickets', route: '/admin/support/tickets' },
    { label: 'Manage plans', route: '/admin/subscription' },
    { label: 'Ask the school', route: '/admin/ask', feature: 'FEATURE_AI' },
    { label: 'Settings', route: '/admin/settings' },
  ],
  OWNER: [
    { label: 'Pending attendance', route: '/admin/attendance', feature: 'FEATURE_ATTENDANCE' },
    { label: 'Approve queue', route: '/admin/admission', feature: 'FEATURE_ADMISSION' },
    { label: 'Send notice', route: '/admin/notifications' },
    { label: 'Ask the school', route: '/admin/ask', feature: 'FEATURE_AI' },
  ],
  RECEPTION: [
    { label: 'New enquiry', route: '/admin/leads', feature: 'FEATURE_ADMISSION' },
    { label: 'Quick admit', route: '/admin/students', queryParams: { add: '1' }, feature: 'FEATURE_STUDENT_MASTER' },
    { label: 'Issue gate pass', route: '/admin/gate-pass', feature: 'FEATURE_STUDENT_MASTER' },
    { label: 'Find student', route: '/admin/student-directory', feature: 'FEATURE_STUDENT_MASTER' },
  ],
  ACCOUNTANT: [
    { label: 'Collect fee', route: '/admin/finance-workspace', queryParams: { tab: 'collection' }, feature: 'FEATURE_FEE', permissions: ['MANAGE_FINANCE'] },
    { label: 'Finance overview', route: '/admin/finance-workspace', queryParams: { tab: 'payments' }, feature: 'FEATURE_FEE', permissions: ['MANAGE_FINANCE'] },
    { label: 'Income & expense', route: '/admin/finance-workspace', queryParams: { tab: 'income-expense' }, feature: 'FEATURE_FEE' },
    { label: 'Daybook report', route: '/admin/reports-hub' },
  ],
  TEACHER: [
    { label: 'Mark attendance', route: '/teacher/attendance' },
    { label: 'Enter marks', route: '/teacher/gradebook' },
    { label: 'Post homework', route: '/teacher/homework', feature: 'FEATURE_LMS' },
    { label: 'My students', route: '/teacher/students' },
  ],
  PARENT: [
    { label: 'Pay fees', route: '/parent/fees' },
    { label: 'Apply leave', route: '/parent/leave' },
    { label: 'Download receipt', route: '/parent/fees' },
    { label: 'Homework', route: '/parent/homework', feature: 'FEATURE_LMS' },
  ],
  STUDENT: [
    { label: 'Timetable', route: '/student/calendar' },
    { label: 'Homework', route: '/student/homework', feature: 'FEATURE_LMS' },
    { label: 'Exams', route: '/student/exams' },
    { label: 'Study material', route: '/student/study', feature: 'FEATURE_LMS' },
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

export function cacheKey(scope: CacheScope, source = 'summary'): string {
  return [scope.org, scope.branch, scope.session, scope.role, scope.user, source].join('|');
}

/** Single summary endpoint replaces the former multi-source fan-out. */
export function summaryPath(role: string, fresh = false): string {
  const q = new URLSearchParams({ role });
  if (fresh) {
    q.set('fresh', 'true');
  }
  return `/api/config/ui/dashboard/summary?${q.toString()}`;
}
