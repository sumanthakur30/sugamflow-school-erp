import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription, catchError, of, timeout } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { roleKey, roleLabel } from '../../core/role-label';
import { EntitlementsService } from '../../core/entitlements.service';
import { TenantContextService } from '../../core/tenant-context.service';
import { DashboardCacheService } from './dashboard-cache.service';
import { SfErrorBannerComponent } from '../../shared/ui/error-banner.component';
import {
  SF_SERVICE_UNAVAILABLE_MESSAGE,
  type SfHttpErrorView,
} from '../../shared/ui/http-error.util';
import {
  ExceptionGroupId,
  QuickAction,
  WidgetId,
  WidgetLayout,
  allowedQuickActions,
  cacheKey,
  dashboardPersona,
  exceptionGroupsForRole,
  kpiIdsForRole,
  quickActionsFor,
  resolveUnavailableSources,
  summaryPath,
  widgetLayout,
} from './dashboard-spec';

type Metric = {
  id: string;
  label: string;
  value: string | number;
  hint: string;
  route: string;
  queryParams?: Record<string, string>;
  tone: 'green' | 'blue' | 'amber' | 'purple';
};

type Action = {
  label: string;
  description: string;
  route: string;
  queryParams?: Record<string, string>;
};

type ActivityItem = {
  label: string;
  value: string;
  route: string;
  queryParams?: Record<string, string>;
};

type SummaryPayload = {
  role?: string;
  persona?: string;
  config?: any;
  students?: any;
  staff?: any;
  fees?: any;
  finance?: any;
  admissions?: any;
  leads?: any;
  attendance?: any;
  teacherScope?: any;
  accessScope?: any;
  mySlots?: any[] | null;
  exceptions?: {
    fees?: any[];
    attendance?: any[];
    documents?: any[];
  };
  kpis?: Record<string, unknown>;
  unavailableSources?: string[];
  cached?: boolean;
};

@Component({
  selector: 'sf-role-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, SfErrorBannerComponent],
  templateUrl: './role-dashboard.component.html',
  styleUrl: './role-dashboard.component.scss',
})
export class RoleDashboardComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly tenantContext = inject(TenantContextService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly entitlements = inject(EntitlementsService);
  private readonly cache = inject(DashboardCacheService);
  private loadSub = new Subscription();
  private requestSub = new Subscription();
  private loadGeneration = 0;

  loading = true;
  refreshing = false;
  error: SfHttpErrorView | null = null;
  role = 'STAFF';
  title = 'Staff dashboard';
  subtitle = 'Your campus overview and priority actions.';
  metrics: Metric[] = [];
  actions: Action[] = [];
  activity: ActivityItem[] = [];
  exceptionGroups: { title: string; rows: ActivityItem[] }[] = [];
  unavailable = 0;
  /** Honest labels for the availability footer (never invent counts). */
  unavailableLabels: string[] = [];
  quickActions: QuickAction[] = [];
  layout: WidgetLayout = widgetLayout(null);
  /** Network assertion helper: number of data API calls for the latest load. */
  lastRequestCount = 0;

  ngOnInit(): void {
    this.loadSub.add(this.tenantContext.whenCampusReady().subscribe(() => this.load()));
  }

  ngOnDestroy(): void {
    this.loadSub.unsubscribe();
    this.requestSub.unsubscribe();
  }

  load(force = false): void {
    this.requestSub.unsubscribe();
    this.requestSub = new Subscription();

    const generation = ++this.loadGeneration;
    const orgAtStart = this.auth.getOrganizationId();
    this.error = null;
    this.role = roleKey(this.auth.getRole() || 'STAFF');
    this.refreshing = true;
    this.lastRequestCount = 0;

    if (!this.metrics.length) {
      this.configureRole(null);
      this.metrics = kpiIdsForRole(this.role).map((id) => ({
        id,
        label: id,
        value: '—',
        hint: 'Loading…',
        route: '/admin/dashboard',
        tone: 'blue',
      }));
    }
    this.loading = false;

    const path = summaryPath(this.role, force);
    const scope = cacheKey(
      {
        org: this.auth.getOrganizationId(),
        branch: this.auth.getBranchId() || 'main',
        session: this.auth.getSessionId(),
        role: this.role,
        user: this.auth.getSession()?.username ?? '',
      },
      'summary',
    );

    this.lastRequestCount = 1;
    this.requestSub.add(
      this.cache
        .fetch(
          scope,
          () =>
            this.api.get<SummaryPayload>(path).pipe(
              timeout(15000),
              catchError(() => of(null)),
            ),
          { force },
        )
        .subscribe({
          next: (payload) => this.applySummary(generation, orgAtStart, payload),
          error: () => this.applySummary(generation, orgAtStart, null),
        }),
    );
  }

  private applySummary(
    generation: number,
    orgAtStart: string,
    payload: SummaryPayload | null,
  ): void {
    if (generation !== this.loadGeneration) {
      return;
    }
    if (this.auth.getOrganizationId() !== orgAtStart) {
      return;
    }
    this.refreshing = false;
    if (!payload) {
      this.error = { message: SF_SERVICE_UNAVAILABLE_MESSAGE };
      this.unavailable = 1;
      this.unavailableLabels = ['summary'];
      this.cdr.markForCheck();
      return;
    }

    this.configureRole(payload.config);
    this.buildMetrics(payload);
    this.buildActivity(payload);
    this.buildExceptions(payload);
    this.applyUnavailable(payload);
    this.cdr.markForCheck();
  }

  /** Prefer API unavailableSources; infer from null maps when the list is missing. */
  private applyUnavailable(payload: SummaryPayload): void {
    this.unavailableLabels = resolveUnavailableSources(payload);
    this.unavailable = this.unavailableLabels.length;
  }

  roleTitle(): string {
    return roleLabel(this.role);
  }

  private configureRole(config: any): void {
    const roleLabelText = roleLabel(this.role);
    this.title = config?.title || `${roleLabelText} dashboard`;
    this.subtitle =
      config?.subtitle ||
      `Live overview for ${this.auth.getBranchId()} campus · ${this.auth.getSessionId()}`;
    this.actions = this.actionsForRole();
    this.layout = widgetLayout(config);
    this.quickActions = allowedQuickActions(
      quickActionsFor(dashboardPersona(this.role)),
      (feature) => this.entitlements.isEnabled(feature),
      (codes) => this.auth.hasAnyPermission(codes),
    );
  }

  showWidget(id: WidgetId): boolean {
    return !this.layout.hidden.has(id);
  }

  widgetOrder(id: WidgetId): number {
    return this.layout.order.indexOf(id);
  }

  columnsOrder(): number {
    return Math.min(this.widgetOrder('priority'), this.widgetOrder('attention'));
  }

  private buildMetrics(data: SummaryPayload): void {
    const kpis = data.kpis ?? {};
    const financeKpis = data.finance?.kpis ?? {};
    const sectionCount = Array.isArray(data.teacherScope?.sectionIds)
      ? data.teacherScope.sectionIds.length
      : Number(kpis['assignedSections'] ?? 0);
    const scopedStudents = Number(
      data.accessScope?.studentCount ?? kpis['scopedStudents'] ?? 0,
    );
    const slotCount = Array.isArray(data.mySlots)
      ? data.mySlots.length
      : Number(kpis['timetableSlots'] ?? 0);

    const studentActive = data.students?.active ?? kpis['activeStudents'] ?? data.students?.total;
    const attendanceValue =
      kpis['attendancePercent'] != null
        ? `${kpis['attendancePercent']}%`
        : kpis['attendanceMarkedSections'] != null
          ? `${kpis['attendanceMarkedSections']} sections`
          : data.attendance?.recordCount ?? data.attendance?.totalElements ?? '—';

    const all: Record<string, Metric> = {
      students: {
        id: 'students',
        label: 'Active students',
        value: studentActive ?? '—',
        hint:
          data.students == null
            ? 'Count unavailable'
            : `${data.students?.newAdmissions ?? 0} new admissions`,
        route: '/admin/student-directory',
        tone: 'green',
      },
      inactiveStudents: {
        id: 'inactiveStudents',
        label: 'Inactive students',
        value: data.students == null ? '—' : Number(data.students.inactive ?? 0),
        hint: 'Status INACTIVE for this campus',
        route: '/admin/student-directory',
        queryParams: { status: 'INACTIVE' },
        tone: 'amber',
      },
      staff: {
        id: 'staff',
        label: 'Active staff',
        value: data.staff == null ? '—' : (data.staff.active ?? data.staff.total ?? 0),
        hint: data.staff == null ? 'Count unavailable' : `${data.staff.total ?? 0} total records`,
        route: '/admin/staff-directory',
        tone: 'blue',
      },
      admissions: {
        id: 'admissions',
        label: 'Admissions in review',
        value:
          data.admissions?.inProgress ??
          data.admissions?.totalElements ??
          kpis['admissionsInReview'] ??
          '—',
        hint: 'Awaiting workflow decisions',
        route: '/admin/admission',
        tone: 'amber',
      },
      leads: {
        id: 'leads',
        label: 'Open enquiries',
        value: data.leads?.total ?? kpis['leadsTotal'] ?? '—',
        hint: `${kpis['leadsToday'] ?? 0} marked new`,
        route: '/admin/leads',
        tone: 'blue',
      },
      attendance: {
        id: 'attendance',
        label: "Today's attendance",
        value: attendanceValue,
        hint:
          kpis['attendanceMarkedSections'] != null
            ? `${kpis['attendanceMarkedSections']} sections marked`
            : 'Campus attendance summary',
        route: '/admin/attendance',
        tone: 'purple',
      },
      collectedToday: {
        id: 'collectedToday',
        label: "Today's collection",
        value: this.money(kpis['collectedToday'] ?? financeKpis.collectedToday),
        hint: `Cash ${this.money(kpis['cashAmount'])} · Online ${this.money(kpis['onlineAmount'])}`,
        route: '/admin/finance-workspace',
        queryParams: { tab: 'collection' },
        tone: 'green',
      },
      feeIncome: {
        id: 'feeIncome',
        label: 'Collected this month',
        value: this.money(
          kpis['collectedThisMonth'] ?? financeKpis.feeIncome ?? financeKpis.totalIncome,
        ),
        hint: `Session total ${this.money(kpis['totalCollected'] ?? financeKpis.totalCollected)}`,
        route: '/admin/finance-workspace',
        queryParams: { tab: 'income-expense' },
        tone: 'green',
      },
      pendingFees: {
        id: 'pendingFees',
        label: 'Pending fees',
        value: this.money(kpis['pendingFees'] ?? financeKpis.pendingFees),
        hint: `Overdue ${this.money(kpis['overdueFees'] ?? financeKpis.overdueFees)}`,
        route: '/admin/finance-workspace',
        queryParams: { tab: 'payments' },
        tone: 'amber',
      },
      overdueFees: {
        id: 'overdueFees',
        label: 'Overdue defaulters',
        value: this.money(kpis['overdueFees'] ?? financeKpis.overdueFees),
        hint: `${kpis['pendingCount'] ?? 0} open balances`,
        route: '/admin/finance-workspace',
        queryParams: { tab: 'dues' },
        tone: 'purple',
      },
      classes: {
        id: 'classes',
        label: 'Assigned classes',
        value: sectionCount || '—',
        hint: sectionCount ? 'From teacher scope' : 'No class assignment',
        route: '/teacher/students',
        tone: 'blue',
      },
      scopedStudents: {
        id: 'scopedStudents',
        label: 'Scoped students',
        value: scopedStudents || '—',
        hint: scopedStudents ? 'Students in your sections' : 'No linked students yet',
        route: '/teacher/students',
        tone: 'green',
      },
      slots: {
        id: 'slots',
        label: 'Timetable slots',
        value: slotCount || '—',
        hint: slotCount ? 'Your teaching periods' : 'No timetable slots',
        route: '/teacher',
        tone: 'purple',
      },
    };

    this.metrics = kpiIdsForRole(this.role)
      .map((id) => all[id])
      .filter(Boolean);
  }

  private buildActivity(data: SummaryPayload): void {
    const rows: ActivityItem[] = [];
    if (this.role === 'TEACHER') {
      const sectionNames = data.teacherScope?.sectionNames ?? {};
      const sectionIds: string[] = data.teacherScope?.sectionIds ?? [];
      if (!sectionIds.length) {
        rows.push({
          label: 'Class assignment',
          value: 'No sections assigned',
          route: '/teacher',
        });
      } else {
        for (const id of sectionIds.slice(0, 4)) {
          rows.push({
            label: String(sectionNames?.[id] || id),
            value: 'Assigned section',
            route: '/teacher/attendance',
          });
        }
      }
      for (const slot of (data.mySlots ?? []).slice(0, 3)) {
        rows.push({
          label: String(slot?.subjectName || slot?.subjectId || 'Period'),
          value: String(slot?.dayOfWeek || slot?.day || 'Scheduled'),
          route: '/teacher',
        });
      }
      this.activity = rows.slice(0, 6);
      return;
    }

    const pending = Array.isArray(data.fees?.topPending) ? data.fees.topPending : [];
    for (const row of pending.slice(0, 4)) {
      rows.push({
        label: String(row?.studentName || row?.admissionNo || 'Pending balance'),
        value: this.money(row?.dueAmount),
        route: '/admin/fee',
      });
    }
    if (data.admissions?.inProgress) {
      rows.push({
        label: 'Applications in review',
        value: String(data.admissions.inProgress),
        route: '/admin/admission',
      });
    }
    if (data.leads?.total) {
      rows.push({
        label: 'Open enquiries',
        value: String(data.leads.total),
        route: '/admin/leads',
      });
    }
    this.activity = rows.slice(0, 6);
  }

  private buildExceptions(data: SummaryPayload): void {
    const wanted = new Set<ExceptionGroupId>(exceptionGroupsForRole(this.role));
    if (!wanted.size) {
      this.exceptionGroups = [];
      return;
    }
    const fees = (data.exceptions?.fees || [])
      .filter((row) => row.amount == null || Number(row.amount) > 0)
      .slice(0, 8)
      .map((row) => ({
        label: row.studentName || row.admissionNo || 'Fee due',
        value: row.amount != null ? `Due ${this.money(row.amount)}` : 'Fee due',
        route: '/admin/fee',
      }));
    const attendance = (data.exceptions?.attendance || []).slice(0, 8).map((row) => ({
      label: row.studentName || row.admissionNo || 'Student',
      value: row.percent != null ? `${row.status} · ${row.percent}%` : String(row.status || 'Absent'),
      route: '/admin/attendance',
    }));
    const documents = (data.exceptions?.documents || []).slice(0, 8).map((row) => ({
      label: row.studentName || row.admissionNo || row.documentType || 'Document',
      value:
        row.daysToExpiry != null
          ? `${row.documentType} · ${row.daysToExpiry} days`
          : String(row.documentType || 'Expiring'),
      route: '/admin/students',
    }));
    if (!fees.length && Number(data.kpis?.['pendingFees'] ?? 0) > 0 && wanted.has('fees')) {
      fees.push({
        label: 'Pending fees',
        value: this.money(data.kpis?.['pendingFees']),
        route: '/admin/fee',
      });
    }
    this.exceptionGroups = [
      wanted.has('attendance') ? { title: 'Low attendance', rows: attendance } : null,
      wanted.has('fees') ? { title: 'Fee risk', rows: fees } : null,
      wanted.has('documents') ? { title: 'Expiring documents', rows: documents } : null,
    ].filter((group): group is { title: string; rows: ActivityItem[] } => group != null);
  }

  private actionsForRole(): Action[] {
    const common: Action[] = [
      {
        label: 'Student directory',
        description: 'Search and review student profiles',
        route: '/admin/student-directory',
      },
      {
        label: 'Reports hub',
        description: 'Open operational and academic reports',
        route: '/admin/reports-hub',
      },
    ];
    const byRole: Record<string, Action[]> = {
      PRINCIPAL: [
        {
          label: 'Review admissions',
          description: 'Process pending decisions',
          route: '/admin/admission',
        },
        { label: 'Timetable', description: 'Review class schedules', route: '/admin/timetable' },
        {
          label: 'Report cards',
          description: 'Review exam performance',
          route: '/admin/exam/report-cards',
        },
        {
          label: 'Income & expense',
          description: 'Campus finance overview',
          route: '/admin/finance-workspace',
          queryParams: { tab: 'income-expense' },
        },
      ],
      ACCOUNTANT: [
        {
          label: 'Collect fees',
          description: 'Record a student payment',
          route: '/admin/finance-workspace',
          queryParams: { tab: 'collection' },
        },
        {
          label: 'Finance overview',
          description: 'Collections, dues, and payments',
          route: '/admin/finance-workspace',
          queryParams: { tab: 'payments' },
        },
        {
          label: 'Income & expense',
          description: 'Review the campus ledger',
          route: '/admin/finance-workspace',
          queryParams: { tab: 'income-expense' },
        },
        { label: 'Payroll', description: 'Salary summary and payouts', route: '/admin/payroll' },
      ],
      RECEPTION: [
        {
          label: 'New enquiry',
          description: 'Capture a walk-in lead',
          route: '/admin/leads',
        },
        {
          label: 'Quick admit',
          description: 'Enrol a student in three steps',
          route: '/admin/students',
          queryParams: { add: '1' },
        },
        {
          label: 'Issue gate pass',
          description: 'Visitor or exit pass',
          route: '/admin/gate-pass',
        },
      ],
      TEACHER: [
        {
          label: 'Mark attendance',
          description: 'Take today’s section attendance',
          route: '/teacher/attendance',
        },
        { label: 'Gradebook', description: 'Enter and review marks', route: '/teacher/gradebook' },
        {
          label: 'Report cards',
          description: 'Publish and review insights',
          route: '/teacher/report-cards',
        },
        { label: 'My students', description: 'Open assigned roster', route: '/teacher/students' },
      ],
      SHOP_OWNER: [
        { label: 'Add student', description: 'Name, class, and parent', route: '/admin/students', queryParams: { add: '1' } },
        {
          label: 'Collect fee',
          description: 'Take a payment and print a receipt',
          route: '/admin/finance-workspace',
          queryParams: { tab: 'collection' },
        },
        { label: 'Mark attendance', description: 'One class, one date', route: '/admin/attendance' },
        { label: 'Ask the school', description: 'Read fees and attendance. Nothing is changed.', route: '/admin/ask' },
      ],
      OWNER: [
        { label: 'Add student', description: 'Name, class, and parent', route: '/admin/students', queryParams: { add: '1' } },
        {
          label: 'Collect fee',
          description: 'Take a payment and print a receipt',
          route: '/admin/finance-workspace',
          queryParams: { tab: 'collection' },
        },
        { label: 'Mark attendance', description: 'One class, one date', route: '/admin/attendance' },
      ],
      SUPER_ADMIN: [
        { label: 'Support tickets', description: 'Open platform tickets', route: '/admin/support/tickets' },
        { label: 'Settings', description: 'Institution configuration', route: '/admin/settings' },
      ],
    };
    if (this.role === 'TEACHER') {
      return byRole['TEACHER'];
    }
    return [...(byRole[this.role] ?? []), ...common].slice(0, 5);
  }

  private money(value: unknown): string {
    if (value == null || value === '') {
      return '—';
    }
    const n = Number(value);
    if (Number.isNaN(n)) {
      return '—';
    }
    return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 0 });
  }
}
