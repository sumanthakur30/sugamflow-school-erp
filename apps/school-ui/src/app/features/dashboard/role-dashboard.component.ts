import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, Subscription, catchError, forkJoin, of, switchMap, timer, timeout } from 'rxjs';
import { ApiService, PageResult } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { roleKey, roleLabel } from '../../core/role-label';
import { TenantContextService } from '../../core/tenant-context.service';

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

type DashboardBundle = {
  config: any;
  students: any;
  staff: any;
  admissions: PageResult<any> | null;
  attendance: PageResult<any> | null;
  fees: PageResult<any> | null;
  issues: any[] | null;
  finance: any;
  salary: any;
  teacherScope: any;
  accessScope: any;
  mySlots: any[] | null;
};

type BundleKey = keyof DashboardBundle;

@Component({
  selector: 'sf-role-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './role-dashboard.component.html',
  styleUrl: './role-dashboard.component.scss',
})
export class RoleDashboardComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly tenantContext = inject(TenantContextService);
  private readonly cdr = inject(ChangeDetectorRef);
  private loadSub = new Subscription();
  private requestSub = new Subscription();
  private loadGeneration = 0;

  /** True only before the first metric shell is painted. */
  loading = true;
  /** True while any dashboard API is still in flight. */
  refreshing = false;
  error = '';
  role = 'STAFF';
  title = 'Staff dashboard';
  subtitle = 'Your campus overview and priority actions.';
  metrics: Metric[] = [];
  actions: Action[] = [];
  activity: ActivityItem[] = [];
  exceptionGroups: { title: string; rows: ActivityItem[] }[] = [];
  unavailable = 0;

  private wantsFinance = false;
  private wantsTeacher = false;
  private pending = 0;
  private bundle: DashboardBundle = this.emptyBundle();

  ngOnInit(): void {
    // Single load after campus headers are synced — do not also subscribe to epoch
    // (that caused double fetch / "Updating…" flicker and felt like multiple refreshes).
    this.loadSub.add(this.tenantContext.whenCampusReady().subscribe(() => this.load()));
  }

  ngOnDestroy(): void {
    this.loadSub.unsubscribe();
    this.requestSub.unsubscribe();
  }

  load(): void {
    this.requestSub.unsubscribe();
    this.requestSub = new Subscription();

    const generation = ++this.loadGeneration;
    const orgAtStart = this.auth.getOrganizationId();
    const hadData = this.bundle.students != null || this.bundle.staff != null || this.bundle.finance != null;
    this.error = '';
    this.role = roleKey(this.auth.getRole() || 'STAFF');
    this.wantsFinance = this.isFinanceRole() || this.isLeadershipRole();
    this.wantsTeacher = this.role === 'TEACHER';
    this.pending = 0;
    this.refreshing = true;

    // First paint: show placeholders. Refresh: keep last KPIs until new data arrives
    // (avoids "—" / "Count unavailable" flicker that felt like a broken load).
    if (!hadData) {
      this.bundle = this.emptyBundle();
      this.configureRole(null);
      this.buildMetrics(this.bundle);
      this.buildActivity(this.bundle);
      this.unavailable = 0;
    }
    this.loading = false;

    const safeRole = encodeURIComponent(this.role);
    const branch = encodeURIComponent(this.auth.getBranchId() || 'main');

    // Critical path first (core KPIs), then heavier optional reports.
    this.track(
      generation,
      orgAtStart,
      'config',
      this.safeGet(`/api/config/ui/roles/${safeRole}/dashboard`, 8000),
    );
    // Retry once — first paint often races branch bootstrap / cold Eureka and shows "—".
    this.track(
      generation,
      orgAtStart,
      'students',
      this.safeGetRetry('/api/student/directory/summary', 10000),
    );
    this.track(
      generation,
      orgAtStart,
      'staff',
      this.safeGetRetry('/api/staff/directory/summary', 10000),
    );
    this.track(
      generation,
      orgAtStart,
      'admissions',
      this.safePageRetry('/api/admission/applications', {
        status: 'IN_PROGRESS',
        sortBy: 'updatedAt',
        sortDir: 'DESC',
      }),
    );
    this.track(generation, orgAtStart, 'attendance', this.safePage('/api/attendance/records'));
    this.track(generation, orgAtStart, 'fees', this.safePage('/api/fee/collections'));
    this.loadExceptions();

    if (this.wantsTeacher) {
      this.track(generation, orgAtStart, 'teacherScope', this.safeGet('/api/academic/teacher-scope'));
      this.track(generation, orgAtStart, 'accessScope', this.safeGet('/api/student/access-scope'));
      this.track(
        generation,
        orgAtStart,
        'mySlots',
        this.safeGet<any[]>('/api/academic/timetable/my-slots'),
      );
    } else {
      this.track(
        generation,
        orgAtStart,
        'issues',
        this.safeGet<any[]>('/api/library/circulation/issues'),
      );
    }

    if (this.wantsFinance) {
      this.track(
        generation,
        orgAtStart,
        'finance',
        this.safeGet(
          `/api/fee/finance/income-expense?preset=THIS_MONTH&branchIds=${branch}`,
          12000,
        ),
      );
      this.track(
        generation,
        orgAtStart,
        'salary',
        this.safeGet(
          `/api/payroll/reports/salary-summary?preset=THIS_MONTH&branchIds=${branch}`,
          12000,
        ),
      );
    }

    if (this.pending === 0) {
      this.refreshing = false;
    }
  }

  private track<K extends BundleKey>(
    generation: number,
    orgAtStart: string,
    key: K,
    source: Observable<DashboardBundle[K]>,
  ): void {
    this.pending += 1;
    this.requestSub.add(
      source.subscribe({
        next: (value) => this.applyPartial(generation, key, value, orgAtStart),
        error: () => this.applyPartial(generation, key, null as DashboardBundle[K], orgAtStart),
      }),
    );
  }

  private applyPartial<K extends BundleKey>(
    generation: number,
    key: K,
    value: DashboardBundle[K],
    orgAtStart: string,
  ): void {
    if (generation !== this.loadGeneration) {
      return;
    }
    // Drop KPI payloads that belong to another school (stale demo response after HCP login).
    if (this.auth.getOrganizationId() !== orgAtStart) {
      return;
    }
    if (value && typeof value === 'object') {
      const scopeOrg = String((value as any).scope?.organizationId ?? '').trim();
      const topOrg = String((value as any).organizationId ?? '').trim();
      if (scopeOrg && scopeOrg !== orgAtStart) {
        return;
      }
      if (topOrg && topOrg !== orgAtStart) {
        return;
      }
    }
    this.bundle[key] = value;
    if (key === 'config') {
      this.configureRole(value);
    }
    this.buildMetrics(this.bundle);
    this.buildActivity(this.bundle);
    if (key === 'finance') {
      this.syncFeeRisk();
    }
    this.unavailable = this.countUnavailable(this.bundle, this.wantsFinance, this.wantsTeacher);
    this.pending = Math.max(0, this.pending - 1);
    if (this.pending === 0) {
      this.refreshing = false;
    }
    this.cdr.markForCheck();
  }

  private emptyBundle(): DashboardBundle {
    return {
      config: null,
      students: null,
      staff: null,
      admissions: null,
      attendance: null,
      fees: null,
      issues: null,
      finance: null,
      salary: null,
      teacherScope: null,
      accessScope: null,
      mySlots: null,
    };
  }

  /** Only count sources that were actually requested (skip intentional of(null) skips). */
  private countUnavailable(
    data: DashboardBundle,
    wantsFinance: boolean,
    wantsTeacher: boolean,
  ): number {
    const skipped = new Set<BundleKey>();
    if (!wantsTeacher) {
      skipped.add('teacherScope');
      skipped.add('accessScope');
      skipped.add('mySlots');
    } else {
      skipped.add('issues');
    }
    if (!wantsFinance) {
      skipped.add('finance');
      skipped.add('salary');
    }
    return (Object.keys(data) as BundleKey[]).filter(
      (key) => !skipped.has(key) && data[key] == null,
    ).length;
  }

  private safeGet<T = any>(path: string, ms = 15000): Observable<T | null> {
    return this.api.get<T>(path).pipe(timeout(ms), catchError(() => of(null)));
  }

  /** Retry on error/null — campus gate already synced headers, so skip always-double fetch. */
  private safeGetRetry<T = any>(path: string, ms = 15000): Observable<T | null> {
    const once = () => this.api.get<T>(path).pipe(timeout(ms), catchError(() => of(null)));
    return once().pipe(
      switchMap((first) =>
        first != null ? of(first) : timer(900).pipe(switchMap(() => once())),
      ),
    );
  }

  private safePage(
    path: string,
    extra?: Record<string, string | number | boolean | null | undefined>,
  ): Observable<PageResult<any> | null> {
    return this.api
      .getPage<any>(path, 0, 5, extra)
      .pipe(timeout(10000), catchError(() => of(null)));
  }

  private safePageRetry(
    path: string,
    extra?: Record<string, string | number | boolean | null | undefined>,
  ): Observable<PageResult<any> | null> {
    const once = () =>
      this.api.getPage<any>(path, 0, 5, extra).pipe(timeout(10000), catchError(() => of(null)));
    return once().pipe(
      switchMap((first) =>
        first != null ? of(first) : timer(900).pipe(switchMap(() => once())),
      ),
    );
  }

  private loadExceptions(): void {
    if (!this.isLeadershipRole() && !this.isFinanceRole()) {
      this.exceptionGroups = [];
      return;
    }
    const generation = this.loadGeneration;
    this.requestSub.add(
      forkJoin({
        fees: this.api.get<any[]>('/api/fee/exceptions').pipe(catchError(() => of([]))),
        attendance: this.api
          .get<any[]>('/api/attendance/exceptions')
          .pipe(catchError(() => of([]))),
        documents: this.api
          .get<any[]>('/api/student/documents/expiring')
          .pipe(catchError(() => of([]))),
      }).subscribe((result) => {
        if (generation !== this.loadGeneration) {
          return;
        }
        const fees = (result.fees || [])
          .filter((row) => row.amount == null || Number(row.amount) > 0)
          .slice(0, 8)
          .map((row) => ({
            label: row.studentName || row.admissionNo || 'Fee due',
            value: row.amount != null ? `Due ${this.money(row.amount)}` : 'Fee due',
            route: '/admin/fee',
          }));
        const attendance = (result.attendance || []).slice(0, 8).map((row) => ({
          label: row.studentName || row.admissionNo || 'Student',
          value: row.percent != null ? `${row.status} · ${row.percent}%` : String(row.status || 'Absent'),
          route: '/admin/attendance',
        }));
        const documents = (result.documents || []).slice(0, 8).map((row) => ({
          label: row.studentName || row.admissionNo || row.documentType || 'Document',
          value:
            row.daysToExpiry != null
              ? `${row.documentType} · ${row.daysToExpiry} days`
              : String(row.documentType || 'Expiring'),
          route: '/admin/students',
        }));
        this.exceptionGroups = [
          { title: 'Low attendance', rows: attendance },
          { title: 'Fee risk', rows: fees },
          { title: 'Expiring documents', rows: documents },
        ];
        this.syncFeeRisk();
        this.cdr.detectChanges();
      }),
    );
  }

  roleTitle(): string {
    return roleLabel(this.role);
  }

  private syncFeeRisk(): void {
    const pending = Number(this.bundle.finance?.kpis?.pendingFees ?? 0);
    const group = this.exceptionGroups.find((item) => item.title === 'Fee risk');
    if (!group || group.rows.length || !(pending > 0)) {
      return;
    }
    group.rows = [
      {
        label: 'Pending fees',
        value: this.money(pending),
        route: '/admin/fee',
      },
    ];
  }

  private isLeadershipRole(): boolean {
    return ['SHOP_OWNER', 'SUPER_ADMIN', 'ADMIN', 'PRINCIPAL'].includes(this.role);
  }

  private isFinanceRole(): boolean {
    return ['ACCOUNTANT', 'ACCOUNTS', 'FINANCE'].includes(this.role);
  }

  private configureRole(config: any): void {
    const roleLabelText = roleLabel(this.role);
    this.title = config?.title || `${roleLabelText} dashboard`;
    this.subtitle =
      config?.subtitle ||
      `Live overview for ${this.auth.getBranchId()} campus · ${this.auth.getSessionId()}`;
    this.actions = this.actionsForRole();
  }

  private buildMetrics(data: DashboardBundle): void {
    const kpis = data.finance?.kpis ?? {};
    const sectionCount = Array.isArray(data.teacherScope?.sectionIds)
      ? data.teacherScope.sectionIds.length
      : 0;
    const scopedStudents = Number(data.accessScope?.studentCount ?? 0);
    const slotCount = Array.isArray(data.mySlots) ? data.mySlots.length : 0;

    const studentActive = data.students?.active ?? data.students?.total;
    const studentOrgWide = data.students?.activeOrgWide;
    let studentHint = `${data.students?.newAdmissions ?? 0} new admissions`;
    if (data.students == null) {
      studentHint = 'Count unavailable — check student service / network';
    } else if (
      Number(studentActive ?? 0) === 0 &&
      Number(studentOrgWide ?? 0) > 0
    ) {
      studentHint = `${studentOrgWide} active in school, but not in this campus/session`;
    }

    const all: Record<string, Metric> = {
      students: {
        id: 'students',
        label: 'Active students',
        value: studentActive ?? '—',
        hint: studentHint,
        route: '/admin/student-directory',
        tone: 'green',
      },
      inactiveStudents: {
        id: 'inactiveStudents',
        label: 'Inactive students',
        value: data.students == null ? '—' : Number(data.students.inactive ?? 0),
        hint:
          data.students == null
            ? 'Count unavailable — check student service / network'
            : 'Status INACTIVE for this campus',
        route: '/admin/student-directory',
        queryParams: { status: 'INACTIVE' },
        tone: 'amber',
      },
      staff: {
        id: 'staff',
        label: 'Active staff',
        value: data.staff == null ? '—' : (data.staff.active ?? data.staff.total ?? 0),
        hint:
          data.staff == null
            ? 'Count unavailable — check staff service / network'
            : `${data.staff.total ?? 0} total records`,
        route: '/admin/staff-directory',
        tone: 'blue',
      },
      inactiveStaff: {
        id: 'inactiveStaff',
        label: 'Inactive staff',
        value: data.staff == null ? '—' : Number(data.staff.inactive ?? 0),
        hint:
          data.staff == null
            ? 'Count unavailable — check staff service / network'
            : 'Status INACTIVE for this campus',
        route: '/admin/staff-directory',
        queryParams: { status: 'INACTIVE' },
        tone: 'purple',
      },
      admissions: {
        id: 'admissions',
        label: 'Admissions in review',
        value: data.admissions?.totalElements ?? '—',
        hint: 'Awaiting workflow decisions',
        route: '/admin/admission',
        tone: 'amber',
      },
      attendance: {
        id: 'attendance',
        label: 'Attendance records',
        value: data.attendance?.totalElements ?? '—',
        hint:
          Number(data.attendance?.totalElements ?? 0) > 0
            ? 'Marked for this campus and session'
            : 'Not marked for this session yet',
        route: '/admin/attendance',
        tone: 'purple',
      },
      feeIncome: {
        id: 'feeIncome',
        label: 'Fee collection (month)',
        value: this.money(kpis.feeIncome ?? kpis.totalIncome),
        hint: 'Approved receipts this month',
        route: '/admin/income-expense',
        tone: 'green',
      },
      pendingFees: {
        id: 'pendingFees',
        label: 'Pending fees',
        value: this.money(kpis.pendingFees),
        hint: `Overdue ${this.money(kpis.overdueFees)}`,
        route: '/admin/finance',
        tone: 'amber',
      },
      netProfit: {
        id: 'netProfit',
        label: Number(kpis.totalIncome || 0) - Number(kpis.totalExpense || 0) >= 0
          ? 'Net surplus'
          : 'Net deficit',
        value: this.money(
          Math.abs(Number(kpis.totalIncome || 0) - Number(kpis.totalExpense || 0)),
        ),
        hint: 'Income vs expense this month',
        route: '/admin/income-expense',
        tone: 'blue',
      },
      salary: {
        id: 'salary',
        label: 'Salary paid',
        value: this.money(data.salary?.salaryPaid ?? kpis.salaryPaid),
        hint: 'Approved payroll this month',
        route: '/admin/payroll',
        tone: 'purple',
      },
      fees: {
        id: 'fees',
        label: 'Fee collections',
        value: data.fees?.totalElements ?? '—',
        hint: 'Collection entries',
        route: '/admin/finance',
        tone: 'green',
      },
      library: {
        id: 'library',
        label: 'Open library issues',
        value: (data.issues ?? []).filter((row) =>
          ['ISSUED', 'OVERDUE'].includes(String(row?.status || '').toUpperCase()),
        ).length,
        hint: 'Issued or overdue books',
        route: '/admin/library',
        tone: 'blue',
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

    const roleMetricIds: Record<string, string[]> = {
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
      ACCOUNTANT: ['feeIncome', 'pendingFees', 'netProfit', 'salary', 'students', 'inactiveStudents'],
      ACCOUNTS: ['feeIncome', 'pendingFees', 'netProfit', 'salary', 'students', 'inactiveStudents'],
      FINANCE: ['feeIncome', 'pendingFees', 'netProfit', 'salary', 'students', 'inactiveStudents'],
      RECEPTION: ['admissions', 'students', 'inactiveStudents', 'attendance', 'staff', 'inactiveStaff'],
      RECEPTIONIST: [
        'admissions',
        'students',
        'inactiveStudents',
        'attendance',
        'staff',
        'inactiveStaff',
      ],
      LIBRARIAN: ['library', 'students', 'inactiveStudents', 'staff', 'inactiveStaff', 'attendance'],
      TEACHER: ['classes', 'scopedStudents', 'slots', 'attendance'],
    };
    const ids =
      this.role === 'SHOP_OWNER' || this.role === 'OWNER' || this.role === 'ADMIN' || this.role === 'SUPER_ADMIN'
        ? ['students', 'pendingFees', 'attendance', 'admissions']
        : roleMetricIds[this.role] ?? [
            'students',
            'pendingFees',
            'attendance',
            'admissions',
          ];
    this.metrics = ids.map((id) => all[id]).filter(Boolean);
  }

  private buildActivity(data: DashboardBundle): void {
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

    for (const app of data.admissions?.items ?? []) {
      const id = String(app?.id || '').trim();
      rows.push({
        label: app?.answers?.fullName || 'Admission applicant',
        value: app?.statusLabel || 'Under review',
        route: '/admin/admission',
        queryParams: id ? { id } : undefined,
      });
    }
    for (const record of (data.attendance?.items ?? []).slice(0, 3)) {
      rows.push({
        label: record?.answers?.studentName || 'Attendance record',
        value: record?.answers?.mark || record?.answers?.status || record?.status || 'Recorded',
        route: '/admin/attendance',
      });
    }
    this.activity = rows.slice(0, 6);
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
        { label: 'Report cards', description: 'Review exam performance', route: '/admin/exam' },
        {
          label: 'Income & expense',
          description: 'Campus finance overview',
          route: '/admin/income-expense',
        },
      ],
      ACCOUNTANT: [
        { label: 'Collect fees', description: 'Record a student payment', route: '/admin/fee' },
        {
          label: 'Finance overview',
          description: 'Collections, dues, and payments',
          route: '/admin/finance',
        },
        {
          label: 'Income & expense',
          description: 'Review the campus ledger',
          route: '/admin/income-expense',
        },
        { label: 'Payroll', description: 'Salary summary and payouts', route: '/admin/payroll' },
      ],
      ACCOUNTS: [
        { label: 'Collect fees', description: 'Record a student payment', route: '/admin/fee' },
        {
          label: 'Finance overview',
          description: 'Collections, dues, and payments',
          route: '/admin/finance',
        },
      ],
      FINANCE: [
        { label: 'Collect fees', description: 'Record a student payment', route: '/admin/fee' },
        {
          label: 'Income & expense',
          description: 'Review the campus ledger',
          route: '/admin/income-expense',
        },
      ],
      RECEPTION: [
        {
          label: 'New application',
          description: 'Create an admission application',
          route: '/admin/admission',
          queryParams: { new: '1' },
        },
        {
          label: 'Admissions inbox',
          description: 'Review incoming applications',
          route: '/admin/admission',
        },
        {
          label: 'Student master',
          description: 'Open enrolled students',
          route: '/admin/students',
        },
      ],
      RECEPTIONIST: [
        {
          label: 'New application',
          description: 'Create an admission application',
          route: '/admin/admission',
          queryParams: { new: '1' },
        },
        {
          label: 'Admissions inbox',
          description: 'Review incoming applications',
          route: '/admin/admission',
        },
      ],
      LIBRARIAN: [
        {
          label: 'Library circulation',
          description: 'Issue and return books',
          route: '/admin/library',
        },
        {
          label: 'Student lookup',
          description: 'Find a borrower',
          route: '/admin/student-directory',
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
        { label: 'Collect fee', description: 'Take a payment and print a receipt', route: '/admin/fee' },
        { label: 'Mark attendance', description: 'One class, one date', route: '/admin/attendance' },
        { label: 'Ask the school', description: 'Read fees and attendance. Nothing is changed.', route: '/admin/ask' },
      ],
      OWNER: [
        { label: 'Add student', description: 'Name, class, and parent', route: '/admin/students', queryParams: { add: '1' } },
        { label: 'Collect fee', description: 'Take a payment and print a receipt', route: '/admin/fee' },
        { label: 'Mark attendance', description: 'One class, one date', route: '/admin/attendance' },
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
