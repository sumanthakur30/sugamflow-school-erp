import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { DailyLanguageService } from '../../core/daily-language.service';
import { TenantContextService } from '../../core/tenant-context.service';
import { isDemoOrganization } from '../../core/tenant-context.util';
import { ModuleBootstrapService } from '../../core/module-bootstrap.service';
import { resolveFinanceInnerTab } from './finance-inner-tab';
import { ListToolbarComponent } from '../../shared/list-toolbar/list-toolbar.component';
import { ListPagerComponent } from '../../shared/list-toolbar/list-pager.component';
import { ListSortOption, sortRows } from '../../shared/list-toolbar/list-controls';
import { StudentLookupComponent } from '../../shared/student-lookup/student-lookup.component';
import { StudentLookupRow } from '../../shared/student-lookup/student-lookup.models';
import { FinanceTrendChartComponent } from '../../shared/finance-ui/finance-trend-chart.component';
import {
  ActivityItem,
  ChartSlice,
  FinanceAlert,
  FinanceKpi,
  OutstandingRow,
  PaymentModeCard,
  TrendPoint,
} from '../../shared/finance-ui/finance-dashboard.models';
import {
  buildActivity,
  buildAlerts,
  buildFinanceKpis,
  buildOutstanding,
  collectionTrend,
  ExecutiveNumbers,
  executiveNumbers,
  feeHeadSlices,
  monthlyCollectionSeries,
  paymentModeCards,
  paymentModeSlices,
  pendingByClass,
  receiptAmount as collectionReceiptAmount,
  summaryNumbers,
  summaryTopPending,
  todayReceipts,
} from '../../shared/finance-ui/finance-metrics';
import {
  formatOutstandingAmount,
  humanizeFeeStatus,
} from '../../shared/finance-ui/fee-outstanding.format';
import { financeSummaryPath } from './finance-summary-query';
import { defaultDemandPeriodKey } from '../fee/demand-period';

export type FinanceTab =
  | 'overview'
  | 'collections'
  | 'heads'
  | 'structures'
  | 'concessions'
  | 'demand'
  | 'payments'
  | 'settings';

@Component({
  selector: 'sf-finance',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ListToolbarComponent,
    ListPagerComponent,
    StudentLookupComponent,
    FinanceTrendChartComponent,
  ],
  templateUrl: './finance.component.html',
  styleUrls: [
    '../../shared/admin-page.scss',
    '../../shared/list-toolbar/list-toolbar.component.scss',
    '../../shared/list-toolbar/inbox-list.scss',
    './finance.component.scss',
  ],
})
export class FinanceComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly tenantContext = inject(TenantContextService);
  private readonly modules = inject(ModuleBootstrapService);
  readonly language = inject(DailyLanguageService);
  private campusReadySub?: Subscription;
  private finTabSub?: Subscription;

  loading = true;
  error = '';
  status = '';
  busy = false;
  reminderDraft: { admissionNo: string; studentName: string; message: string; channel: string } | null = null;
  tab: FinanceTab = 'overview';
  globalQ = '';

  readonly demoTenant = isDemoOrganization();
  paymentGatewayEnabled = false;
  accountingEnabled = false;
  paymentMode = 'simulate';
  availableAdapters: string[] = [];
  heads: any[] = [];
  structures: any[] = [];
  concessions: any[] = [];
  siblingEnabled = true;
  siblingStacking = 'STUDENT_THEN_SIBLING';
  siblingHeads = 'TUITION,ANNUAL';
  siblingRulesText = '1,PERCENT,0\n2,PERCENT,10\n3,PERCENT,15';
  siblingSubsequent = 15;
  siblingMessage = '';
  feeAdjustments: any[] = [];
  providers: any[] = [];
  transactions: any[] = [];
  collections: any[] = [];
  studentTotal = 0;
  studentActive = 0;

  kpis: FinanceKpi[] = [];
  outstanding: OutstandingRow[] = [];
  monthlySeries: ChartSlice[] = [];
  modeSlices: ChartSlice[] = [];
  headSlices: ChartSlice[] = [];
  pendingClassSlices: ChartSlice[] = [];
  modeCards: PaymentModeCard[] = [];
  alerts: FinanceAlert[] = [];
  activity: ActivityItem[] = [];
  trend: TrendPoint[] = [];
  range: 'year' | 'month' = 'year';
  snapshot: ExecutiveNumbers = {
    totalCollected: 0,
    pendingFees: 0,
    todayCollection: 0,
    onlineAmount: 0,
    offlineAmount: 0,
    monthDelta: null,
    progress: 0,
  };
  feeSummary: any = null;
  otherModesAmount = 0;
  topPending: OutstandingRow[] = [];
  /** Active campus session; Overview KPIs default to this. */
  currentSessionId = '';
  /**
   * Summary scope for GET /api/fee/finance/summary.
   * Current session by default; empty string = explicit All sessions.
   */
  summarySessionId = '';

  headsQ = '';
  structuresQ = '';
  structureClassQ = '';
  structureSessionQ = '';
  dueQ = '';
  duePageIndex = 0;
  duePageSize = 10;

  listQ = '';
  sortBy = 'createdAt';
  sortDir: 'ASC' | 'DESC' = 'DESC';
  pageSize = 20;
  pageIndex = 0;
  readonly sortOptions: ListSortOption[] = [
    { key: 'createdAt', label: 'Created' },
    { key: 'transactionType', label: 'Type' },
    { key: 'status', label: 'Status' },
    { key: 'referenceNo', label: 'Reference No' },
  ];

  structureKey = 'grade_8_annual';
  concessionKey = '';
  studentRef = '';
  studentName = '';
  classSection = '';
  periodKey = '';
  pendingDays = 0;
  hostelMonthlyFee: number | null = null;
  transportFare: number | null = null;
  demand: any = null;
  lastDemandTxn: any = null;
  bulkResult: any = null;
  selectedStudent: StudentLookupRow | null = null;

  headDraft: {
    definitionKey: string;
    label: string;
    category: string;
    refundable: boolean;
    enabled: boolean;
    frequency: string;
    gstRate: number;
    taxable: boolean;
  } = {
    definitionKey: '',
    label: '',
    category: 'ACADEMIC',
    refundable: true,
    enabled: true,
    frequency: 'M',
    gstRate: 0,
    taxable: false,
  };
  editingHeadKey: string | null = null;

  structureDraft = {
    definitionKey: '',
    name: '',
    currency: 'INR',
    classSection: '',
    academicSessionId: '',
    notes: '',
  };
  structureLines: Array<{
    headKey: string;
    amount: string;
    frequency: string;
    active: boolean;
    discountAllowed: boolean;
  }> = [];
  structureHeadQ = '';
  customHeadOpen = false;
  customHead = { label: '', definitionKey: '', category: 'ACADEMIC', frequency: 'Y' };
  editingStructureKey: string | null = null;

  adjustDraft = {
    type: 'waive' as 'waive' | 'refund',
    amount: 0,
    headKey: 'MISC',
    reason: '',
    studentRef: '',
  };

  intentAmount = 1000;
  providerKey = 'simulated';
  lastIntent: any = null;

  readonly tabs: Array<{ id: FinanceTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'collections', label: 'Collections' },
    { id: 'heads', label: 'Fee heads' },
    { id: 'structures', label: 'Structures' },
    { id: 'concessions', label: 'Concessions' },
    { id: 'demand', label: 'Demand' },
    { id: 'payments', label: 'Payments' },
    { id: 'settings', label: 'Settings' },
  ];

  readonly quickActions: Array<{
    label: string;
    tab?: FinanceTab;
    link?: any[];
    query?: Record<string, string>;
  }> = [
    { label: 'Collect fee', link: ['/admin/fee'], query: { new: '1' } },
    { label: 'Generate demand', tab: 'demand' },
    { label: 'Create fee head', tab: 'heads' },
    { label: 'Fee structure', tab: 'structures' },
    { label: 'Concession', tab: 'concessions' },
    { label: 'Reports', link: ['/admin/reports'] },
    { label: 'Payment gateway', tab: 'settings' },
    { label: 'Students', link: ['/admin/student-directory'] },
  ];

  ngOnInit(): void {
    this.currentSessionId = this.auth.getSessionId();
    this.summarySessionId = this.currentSessionId;
    this.applyDemandPeriodDefault();
    this.campusReadySub = this.tenantContext.whenCampusReady().subscribe(() => this.reload());
    // Standard fees deep-link: ?tab=payments&fin=structures opens the Structures editor (FF-4).
    this.finTabSub = this.route.queryParamMap.subscribe((params) => {
      const inner = resolveFinanceInnerTab(params.get('fin'));
      if (inner) this.setTab(inner);
    });
  }

  /** FF-6 / D6 — default demand period from session start month + now. */
  private applyDemandPeriodDefault(): void {
    const sessionId = this.currentSessionId || this.auth.getSessionId();
    const apply = (sessionStartMonth?: number | null) => {
      if (!this.periodKey) {
        this.periodKey = defaultDemandPeriodKey({
          sessionStartMonth,
          academicSessionId: sessionId,
        });
      }
    };
    this.api.get<any>('/api/config/modules/fee').subscribe({
      next: (doc) => {
        const start = Number(doc?.settings?.sessionStartMonth);
        apply(Number.isFinite(start) ? start : 4);
      },
      error: () => apply(4),
    });
  }

  onSummarySessionChange(): void {
    this.reload(true);
  }

  summarySessionLabel(): string {
    return this.summarySessionId?.trim() ? this.summarySessionId.trim() : 'All sessions';
  }

  ngOnDestroy(): void {
    this.campusReadySub?.unsubscribe();
    this.finTabSub?.unsubscribe();
  }

  setTab(id: FinanceTab): void {
    this.tab = id;
    this.error = '';
    queueMicrotask(() =>
      document.querySelector('.fin-sticky-head')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  }

  onKpiAction(kpi: FinanceKpi): void {
    this.openDestination({
      tab: kpi.actionTab as FinanceTab | undefined,
      link: kpi.actionLink,
      query: kpi.actionQuery,
    });
  }

  onAlertAction(alert: FinanceAlert): void {
    this.openDestination({
      tab: alert.actionTab as FinanceTab | undefined,
      link: alert.actionLink,
      query: alert.actionQuery,
    });
  }

  openModeCard(card: PaymentModeCard): void {
    const q = (card.filterKey || card.mode || '').trim();
    if (!q) {
      this.setTab('payments');
      return;
    }
    void this.router.navigate(['/admin/fee'], { queryParams: { q } });
  }

  openActivity(ev: ActivityItem): void {
    if (ev.id.startsWith('c-')) {
      const id = ev.id.slice(2);
      void this.router.navigate(['/admin/fee'], { queryParams: { id } });
      return;
    }
    if (ev.id.startsWith('t-')) {
      this.listQ = '';
      this.setTab('payments');
      return;
    }
    if (ev.id.startsWith('h-')) {
      this.headsQ = '';
      this.setTab('heads');
    }
  }

  openDestination(dest: {
    tab?: FinanceTab;
    link?: string | any[];
    query?: Record<string, string>;
  }): void {
    if (dest.link) {
      const link = Array.isArray(dest.link) ? dest.link : [dest.link];
      void this.router.navigate(link, { queryParams: dest.query });
      return;
    }
    if (dest.tab) {
      if (dest.query?.['q']) {
        if (dest.tab === 'payments') this.listQ = dest.query['q'];
        if (dest.tab === 'collections') this.dueQ = dest.query['q'];
        if (dest.tab === 'heads') this.headsQ = dest.query['q'];
      }
      this.setTab(dest.tab);
    }
  }

  runQuick(action: { label: string; tab?: FinanceTab; link?: any[]; query?: Record<string, string> }): void {
    if (action.tab) {
      this.setTab(action.tab);
      if (action.tab === 'heads') {
        queueMicrotask(() =>
          document.getElementById('fin-head-form')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }),
        );
      }
      return;
    }
    if (action.link) {
      void this.router.navigate(action.link, { queryParams: action.query });
    }
  }

  reload(force = false): void {
    this.loading = true;
    this.error = '';
    const path = '/api/fee/finance/bootstrap';
    const peeked = force ? null : this.modules.peek(path);
    const boot$ = peeked
      ? of(peeked)
      : this.modules.load(path, force).pipe(
          catchError((err) => {
            this.error = ModuleBootstrapService.errorMessage(err, 'Finance bootstrap failed');
            return of(null);
          }),
        );
    forkJoin({
      boot: boot$,
      transactions: this.api
        .get<any[]>('/api/fee/finance/transactions')
        .pipe(catchError(() => of([] as any[]))),
      collections: this.api
        .getPage<any>('/api/fee/collections', 0, 200)
        .pipe(catchError(() => of({ items: [] as any[] }))),
      students: this.api
        .get<any>('/api/student/directory/summary')
        .pipe(catchError(() => of({ total: 0, active: 0 }))),
      summary: this.api
        .get<any>(
          financeSummaryPath({
            branchId: this.auth.getBranchId(),
            academicSessionId: this.summarySessionId,
          }),
        )
        .pipe(catchError(() => of(null))),
    }).subscribe(({ boot, transactions, collections, students, summary }) => {
      if (boot) {
        this.paymentGatewayEnabled = !!boot.paymentGatewayEnabled;
        this.accountingEnabled = !!boot.accountingEnabled;
        this.paymentMode = boot.paymentMode || 'simulate';
        this.availableAdapters = boot.availableAdapters ?? [];
        this.heads = boot.heads ?? [];
        this.structures = boot.structures ?? [];
        this.concessions = boot.concessions ?? [];
        this.syncSiblingDraft();
        this.loadAdjustments();
        this.providers = boot.providers ?? [];
        if (this.providers.length) {
          const keys = this.providers.map((p: any) => p.definitionKey || p.payload?.definitionKey);
          if (!keys.includes(this.providerKey)) {
            this.providerKey = keys[0] || 'simulated';
          }
        }
        if (this.structures.length) {
          const keys = this.structures.map((s: any) => s.definitionKey);
          if (!keys.includes(this.structureKey)) {
            this.structureKey = keys[0] || this.structureKey;
          }
        }
      }
      this.transactions = transactions ?? [];
      this.collections = (collections as any)?.items ?? [];
      this.studentTotal = Number(students?.total) || 0;
      this.studentActive = Number(students?.active) || 0;
      this.feeSummary = summary;
      this.recomputeDashboard();
      this.loading = false;
    });
  }

  private recomputeDashboard(): void {
    this.kpis = buildFinanceKpis({
      collections: this.collections,
      transactions: this.transactions,
      studentTotal: this.studentTotal,
      studentActive: this.studentActive,
      concessionsCount: this.concessions.length,
      gatewayOn: this.paymentGatewayEnabled,
    });
    this.outstanding = buildOutstanding(this.collections);
    this.monthlySeries = monthlyCollectionSeries(this.collections);
    this.modeSlices = paymentModeSlices(this.collections);
    this.headSlices = feeHeadSlices(this.collections);
    this.pendingClassSlices = pendingByClass(this.collections);
    this.modeCards = paymentModeCards(this.collections);
    this.alerts = buildAlerts({
      pendingCount: this.feeSummary ? Number(this.feeSummary.pendingCount) || 0 : this.outstanding.length,
      pendingAmount: this.feeSummary
        ? Number(this.feeSummary.pendingFees) || 0
        : this.outstanding.reduce((s, r) => s + r.dueAmount, 0),
      gatewayOn: this.paymentGatewayEnabled,
      structuresCount: this.structures.length,
      dueStudents: new Set(this.outstanding.map((r) => r.admissionNo)).size,
    });
    this.activity = buildActivity(this.collections, this.transactions, this.heads);
    this.snapshot =
      summaryNumbers(this.feeSummary) ??
      executiveNumbers({
        collections: this.collections,
        transactions: this.transactions,
      });
    this.otherModesAmount = this.feeSummary
      ? Math.max(0, Number(this.feeSummary.otherAmount) || 0)
      : Math.max(0, this.snapshot.totalCollected - this.snapshot.onlineAmount - this.snapshot.offlineAmount);
    this.topPending = summaryTopPending(this.feeSummary) ?? this.outstanding.slice(0, 5);
    this.trend = collectionTrend(this.collections, this.range);
  }

  setRange(range: 'year' | 'month'): void {
    this.range = range;
    this.trend = collectionTrend(this.collections, range);
  }

  exportOverview(): void {
    const lines = [
      'metric,value',
      `Total collected,${this.snapshot.totalCollected}`,
      `Pending,${this.snapshot.pendingFees}`,
      `Today,${this.snapshot.todayCollection}`,
      `Online,${this.snapshot.onlineAmount}`,
      `Cash,${this.snapshot.offlineAmount}`,
      '',
      'period,collected,pending',
      ...this.trend.map((p) => `${p.label},${p.collected},${p.pending}`),
      '',
      'student,class,pending',
      ...this.outstanding.slice(0, 20).map((r) => `${r.studentName},${r.classSection},${r.dueAmount}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'fee-dashboard.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  printOverview(): void {
    window.print();
  }

  remind(row: OutstandingRow, channel = 'SMS'): void {
    const admissionNo = row.admissionNo && row.admissionNo !== '—' ? row.admissionNo : '';
    if (!admissionNo) {
      this.error = 'This demand has no admission number, so a reminder cannot be drafted';
      return;
    }
    const amount = this.formatMoney(row.dueAmount);
    this.reminderDraft = {
      admissionNo,
      studentName: row.studentName,
      channel: channel.toUpperCase() === 'WHATSAPP' ? 'WHATSAPP' : 'SMS',
      message: `Pending fee for admission ${admissionNo} is ${amount}. Please clear dues at the earliest.`,
    };
    this.api.get<any[]>(`/api/fee/due-reminders/drafts?admissionNo=${encodeURIComponent(admissionNo)}`).subscribe({
      next: (rows) => {
        const first = rows?.[0];
        if (first?.message && this.reminderDraft?.admissionNo === admissionNo) {
          this.reminderDraft = {
            ...this.reminderDraft,
            message: String(first.message),
            channel: this.reminderDraft.channel,
          };
        }
      },
      error: () => {
        // The office can still edit and send the draft shown on this screen.
      },
    });
  }

  sendReminderDraft(): void {
    const draft = this.reminderDraft;
    if (!draft?.message.trim()) {
      this.error = 'Write the reminder before sending it';
      return;
    }
    this.busy = true;
    this.error = '';
    this.api
      .post<any>('/api/fee/due-reminders/run', {
        admissionNo: draft.admissionNo,
        channel: draft.channel,
        message: draft.message.trim(),
      })
      .subscribe({
        next: (result) => {
          this.busy = false;
          this.reminderDraft = null;
          if (result?.disabled) {
            this.status = 'Due reminders are turned off in fee settings';
            return;
          }
          const reminded = Number(result?.reminded || 0);
          this.status =
            reminded > 0
              ? `Reminder sent for ${draft.studentName} and written to the send log`
              : `No reminder was sent for ${draft.studentName}`;
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Could not send the fee reminder';
        },
      });
  }

  headWidth(value: number): number {
    const max = Math.max(1, ...this.headSlices.slice(0, 5).map((s) => s.value));
    return Math.round((value / max) * 100);
  }

  sparkline(): string {
    const values = this.trend.map((p) => p.collected);
    const max = Math.max(1, ...values);
    if (!values.length) return '';
    return values
      .map((v, i) => {
        const x = (i / Math.max(1, values.length - 1)) * 88;
        const y = 28 - (v / max) * 24;
        return `${x},${y}`;
      })
      .join(' ');
  }

  applyGlobalSearch(): void {
    const q = this.globalQ.trim().toLowerCase();
    if (!q) return;
    const inHeads = this.heads.some((h) => {
      const p = this.payload(h);
      return (
        String(p.label || '')
          .toLowerCase()
          .includes(q) ||
        String(h.definitionKey || '')
          .toLowerCase()
          .includes(q)
      );
    });
    if (inHeads) {
      this.headsQ = this.globalQ;
      this.setTab('heads');
      return;
    }
    const inDue = this.outstanding.some(
      (r) =>
        r.studentName.toLowerCase().includes(q) ||
        r.admissionNo.toLowerCase().includes(q) ||
        r.mobile.toLowerCase().includes(q),
    );
    if (inDue) {
      this.dueQ = this.globalQ;
      this.setTab('collections');
      return;
    }
    this.listQ = this.globalQ;
    this.setTab('payments');
  }

  payload(def: any): any {
    return def?.payload || def || {};
  }

  get filteredHeads(): any[] {
    const q = this.headsQ.trim().toLowerCase();
    const heads = this.uniqueHeads(this.heads);
    if (!q) return heads;
    return heads.filter((h) => {
      const p = this.payload(h);
      return (
        String(p.label || '')
          .toLowerCase()
          .includes(q) ||
        String(p.code || h.definitionKey || '')
          .toLowerCase()
          .includes(q) ||
        String(p.category || '')
          .toLowerCase()
          .includes(q)
      );
    });
  }

  get filteredStructures(): any[] {
    const q = this.structuresQ.trim().toLowerCase();
    const classQ = this.structureClassQ.trim().toLowerCase();
    const sessionQ = this.structureSessionQ.trim().toLowerCase();
    return this.structures.filter((s) => {
      const p = this.payload(s);
      const elig = p.eligibility || {};
      const className = String(elig.classSection || '').toLowerCase();
      const session = String(elig.academicSessionId || '').toLowerCase();
      if (classQ && !className.includes(classQ)) return false;
      if (sessionQ && !session.includes(sessionQ)) return false;
      if (!q) return true;
      return (
        String(p.name || '')
          .toLowerCase()
          .includes(q) ||
        String(s.definitionKey || '')
          .toLowerCase()
          .includes(q) ||
        className.includes(q)
      );
    });
  }

  get filteredOutstanding(): OutstandingRow[] {
    let rows = this.outstanding;
    const q = this.dueQ.trim().toLowerCase();
    if (q) {
      rows = rows.filter(
        (r) =>
          r.studentName.toLowerCase().includes(q) ||
          r.admissionNo.toLowerCase().includes(q) ||
          r.classSection.toLowerCase().includes(q) ||
          r.mobile.toLowerCase().includes(q),
      );
    }
    const start = this.duePageIndex * this.duePageSize;
    return rows.slice(start, start + this.duePageSize);
  }

  get outstandingTotal(): number {
    const q = this.dueQ.trim().toLowerCase();
    if (!q) return this.outstanding.length;
    return this.outstanding.filter(
      (r) =>
        r.studentName.toLowerCase().includes(q) ||
        r.admissionNo.toLowerCase().includes(q) ||
        r.classSection.toLowerCase().includes(q) ||
        r.mobile.toLowerCase().includes(q),
    ).length;
  }

  onStudentSelected(row: StudentLookupRow): void {
    this.selectedStudent = row;
    this.studentName = row.fullName || '';
    this.studentRef = row.admissionNo || row.id || '';
    this.classSection = row.classSection || this.classSection;
  }

  onStudentCleared(): void {
    this.selectedStudent = null;
    this.studentName = '';
    this.studentRef = '';
    this.classSection = '';
  }

  editHead(h: any): void {
    const p = this.payload(h);
    this.editingHeadKey = h.definitionKey || p.definitionKey || null;
    this.headDraft = {
      definitionKey: String(this.editingHeadKey || ''),
      label: String(p.label || ''),
      category: String(p.category || 'ACADEMIC'),
      refundable: p.refundable !== false,
      enabled: p.enabled !== false && h.enabled !== false,
      frequency: String(p.frequency || 'M'),
      gstRate: Number(p.gstRate || 0),
      taxable: !!p.taxable,
    };
    this.setTab('heads');
    queueMicrotask(() =>
      document.getElementById('fin-head-form')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }),
    );
  }

  resetHeadDraft(): void {
    this.editingHeadKey = null;
    this.headDraft = {
      definitionKey: '',
      label: '',
      category: 'ACADEMIC',
      refundable: true,
      enabled: true,
      frequency: 'M',
      gstRate: 0,
      taxable: false,
    };
  }

  demandBody(): Record<string, unknown> {
    const body: Record<string, unknown> = {
      structureKey: this.structureKey,
      concessionKey: this.concessionKey || undefined,
      studentRef: this.studentRef || undefined,
      studentName: this.studentName || undefined,
      classSection: this.classSection || undefined,
      periodKey: this.periodKey || undefined,
      pendingDays: this.pendingDays || 0,
    };
    if (this.hostelMonthlyFee != null && this.hostelMonthlyFee > 0) {
      body['hostelMonthlyFee'] = this.hostelMonthlyFee;
    }
    if (this.transportFare != null && this.transportFare > 0) {
      body['transportFare'] = this.transportFare;
    }
    return body;
  }

  previewDemand(): void {
    this.busy = true;
    this.error = '';
    this.api.post<any>('/api/fee/finance/demands/preview', this.demandBody()).subscribe({
      next: (d) => {
        this.busy = false;
        this.demand = d;
        if (d?.netAmount != null) {
          this.intentAmount = Number(d.netAmount) || this.intentAmount;
        }
        this.status = `Preview net ${this.formatMoney(d.netAmount)}`;
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Demand preview failed';
      },
    });
  }

  generateDemand(): void {
    if (!this.studentRef?.trim()) {
      this.error = 'Select a student before generating a demand';
      return;
    }
    this.busy = true;
    this.error = '';
    this.api.post<any>('/api/fee/finance/demands', this.demandBody()).subscribe({
      next: (txn) => {
        this.busy = false;
        this.lastDemandTxn = txn;
        this.demand = txn.demand || this.demand;
        this.status = `Demand ${txn.referenceNo || ''} saved (${txn.status || 'OPEN'})`;
        this.reload(true);
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Generate demand failed';
      },
    });
  }

  generateBulkDemands(): void {
    if (!this.classSection?.trim()) {
      this.error = 'Class / section is required for bulk demand';
      return;
    }
    this.busy = true;
    this.error = '';
    this.api
      .post<any>('/api/fee/finance/demands/bulk', {
        ...this.demandBody(),
        classSection: this.classSection,
      })
      .subscribe({
        next: (res) => {
          this.busy = false;
          this.bulkResult = res;
          this.status = `Bulk demand: ${res.created || 0} created, ${res.failed || 0} failed`;
          this.reload(true);
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Bulk demand failed';
        },
      });
  }

  editStructure(s: any): void {
    const p = this.payload(s);
    this.editingStructureKey = s.definitionKey || p.definitionKey || null;
    const elig = p.eligibility || {};
    const lines = Array.isArray(p.lines) ? p.lines : [];
    this.structureLines = lines
      .map((l: any) => ({
        headKey: String(l.headKey || '').trim().toUpperCase(),
        amount: String(l.amount ?? ''),
        frequency: String(l.frequency || 'Y'),
        active: l.active !== false && String(l.status || '').toUpperCase() !== 'INACTIVE',
        discountAllowed: l.discountAllowed !== false,
      }))
      .filter((line: { headKey: string }) => line.headKey);
    this.structureDraft = {
      definitionKey: String(this.editingStructureKey || ''),
      name: String(p.name || ''),
      currency: String(p.currency || 'INR'),
      classSection: String(elig.classSection || ''),
      academicSessionId: String(elig.academicSessionId || ''),
      notes: String(p.notes || ''),
    };
    this.setTab('structures');
    queueMicrotask(() =>
      document.getElementById('fin-structure-form')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }),
    );
  }

  copyStructure(s: any): void {
    this.editStructure(s);
    this.editingStructureKey = null;
    this.structureDraft = {
      ...this.structureDraft,
      definitionKey: `${this.structureDraft.definitionKey}_COPY`,
      name: `${this.structureDraft.name} copy`,
    };
  }

  resetStructureDraft(): void {
    this.editingStructureKey = null;
    this.structureLines = [];
    this.structureHeadQ = '';
    this.customHeadOpen = false;
    this.structureDraft = {
      definitionKey: '',
      name: '',
      currency: 'INR',
      classSection: '',
      academicSessionId: '',
      notes: '',
    };
  }

  structureHeadChoices(): Array<{ key: string; label: string; frequency: string }> {
    const q = this.structureHeadQ.trim().toLowerCase();
    const choices = new Map<string, { key: string; label: string; frequency: string }>();
    for (const head of this.uniqueHeads(this.heads)) {
      const payload = this.payload(head);
      if (payload.enabled === false) continue;
      const key = String(payload.code || head.definitionKey || '').trim().toUpperCase();
      if (!key) continue;
      choices.set(key, {
        key,
        label: String(payload.label || key),
        frequency: String(payload.frequency || 'M'),
      });
    }
    for (const line of this.structureLines) {
      if (line.headKey && !choices.has(line.headKey)) {
        choices.set(line.headKey, { key: line.headKey, label: line.headKey, frequency: line.frequency || 'M' });
      }
    }
    return [...choices.values()]
      .filter((choice) => !q || choice.label.toLowerCase().includes(q) || choice.key.toLowerCase().includes(q))
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  isStructureHeadSelected(key: string): boolean {
    return this.structureLines.some((line) => line.headKey === key);
  }

  toggleStructureHead(key: string, selected: boolean): void {
    const code = key.trim().toUpperCase();
    if (!code) return;
    if (!selected) {
      this.structureLines = this.structureLines.filter((line) => line.headKey !== code);
      return;
    }
    if (this.isStructureHeadSelected(code)) return;
    const choice = this.structureHeadChoices().find((item) => item.key === code);
    this.structureLines = [
      ...this.structureLines,
      {
        headKey: code,
        amount: '',
        frequency: choice?.frequency || 'M',
        active: true,
        discountAllowed: true,
      },
    ];
  }

  selectVisibleStructureHeads(): void {
    for (const choice of this.structureHeadChoices()) {
      this.toggleStructureHead(choice.key, true);
    }
  }

  clearStructureHeads(): void {
    this.structureLines = [];
  }

  removeStructureLine(index: number): void {
    this.structureLines = this.structureLines.filter((_, i) => i !== index);
  }

  private uniqueHeads(heads: any[]): any[] {
    const byName = new Map<string, any>();
    for (const head of heads) {
      const name = this.headName(head);
      if (!name) continue;
      const current = byName.get(name);
      if (!current || this.preferHead(current, head)) byName.set(name, head);
    }
    return [...byName.values()];
  }

  private headName(head: any): string {
    return String(this.payload(head).label || head.definitionKey || '')
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();
  }

  private preferHead(current: any, candidate: any): boolean {
    const currentKey = String(this.payload(current).code || current.definitionKey || '').toUpperCase();
    const candidateKey = String(this.payload(candidate).code || candidate.definitionKey || '').toUpperCase();
    const stamped = (key: string) => /_\d{4,}$/.test(key);
    if (stamped(currentKey) && !stamped(candidateKey)) return true;
    if (!stamped(currentKey) && stamped(candidateKey)) return false;
    return candidateKey.length < currentKey.length;
  }

  private duplicateHeadName(label: string, key: string): boolean {
    const name = label.trim().replace(/\s+/g, ' ').toLowerCase();
    return this.heads.some((head) => {
      const payload = this.payload(head);
      const other = String(payload.code || head.definitionKey || '').trim().toUpperCase();
      return other !== key && this.headName(head) === name;
    });
  }

  headLabel(key: string): string {
    const code = String(key || '').trim().toUpperCase();
    const head = this.heads.find((item) => {
      const payload = this.payload(item);
      return String(payload.code || item.definitionKey || '').trim().toUpperCase() === code;
    });
    return head ? String(this.payload(head).label || code) : code;
  }

  structureDraftTotal(): number {
    return this.structureLines
      .filter((line) => line.active)
      .reduce((sum, line) => sum + (Number(line.amount) || 0), 0);
  }

  saveCustomHead(): void {
    const label = this.customHead.label.trim();
    const key = (this.customHead.definitionKey || label)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    if (!label || !key) {
      this.error = 'Custom fee head name is required';
      return;
    }
    const known = this.heads.some((head) => {
      const payload = this.payload(head);
      return String(payload.code || head.definitionKey || '').trim().toUpperCase() === key;
    });
    if (this.duplicateHeadName(label, key)) {
      this.error = `A fee head named "${label}" already exists`;
      return;
    }
    if (known) {
      this.toggleStructureHead(key, true);
      this.customHeadOpen = false;
      this.error = '';
      return;
    }
    this.busy = true;
    this.error = '';
    this.api
      .put(`/api/fee/finance/heads/${encodeURIComponent(key)}`, {
        definitionKey: key,
        code: key,
        label,
        category: this.customHead.category || 'OTHER',
        frequency: this.customHead.frequency || 'Y',
        refundable: true,
        enabled: true,
        gstRate: 0,
        taxable: false,
      })
      .subscribe({
        next: (saved: any) => {
          this.busy = false;
          this.heads = [...this.heads, saved?.data || saved || { definitionKey: key, payload: { label, code: key, frequency: this.customHead.frequency } }];
          this.toggleStructureHead(key, true);
          this.customHead = { label: '', definitionKey: '', category: 'ACADEMIC', frequency: 'Y' };
          this.customHeadOpen = false;
          this.status = `Added fee head ${label}`;
          this.reload(true);
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Could not add the fee head';
        },
      });
  }

  saveStructure(): void {
    const key = (this.structureDraft.definitionKey || '').trim().toUpperCase().replace(/\s+/g, '_');
    if (!key || !this.structureDraft.name?.trim()) {
      this.error = 'Structure key and name are required';
      return;
    }
    const allowedFrequency = new Set(['M', 'Q', 'HY', 'Y', 'OT']);
    const lines = this.structureLines
      .map((line) => ({
        headKey: line.headKey.trim().toUpperCase(),
        amount: Number(line.amount || 0),
        frequency: (line.frequency || 'M').trim().toUpperCase() || 'M',
        active: line.active !== false,
        discountAllowed: line.discountAllowed !== false,
        optional: false,
      }))
      .filter((line) => line.headKey);
    const seen = new Set<string>();
    for (const line of lines) {
      if (seen.has(line.headKey)) {
        this.error = `Duplicate fee head ${line.headKey}`;
        return;
      }
      seen.add(line.headKey);
      if (!allowedFrequency.has(line.frequency)) {
        this.error = `Frequency for ${line.headKey} is not supported`;
        return;
      }
      if (line.amount < 0 || Number.isNaN(line.amount)) {
        this.error = `Amount for ${line.headKey} cannot be negative`;
        return;
      }
      if (line.active && line.amount <= 0) {
        this.error = `Active fee head ${line.headKey} needs an amount greater than zero`;
        return;
      }
    }
    if (!lines.some((line) => line.active)) {
      this.error = 'Add at least one active fee head';
      return;
    }
    this.busy = true;
    this.error = '';
    this.api
      .put(`/api/fee/finance/structures/${encodeURIComponent(key)}`, {
        definitionKey: key,
        name: this.structureDraft.name.trim(),
        currency: this.structureDraft.currency || 'INR',
        notes: this.structureDraft.notes || '',
        eligibility: {
          classSection: this.structureDraft.classSection || undefined,
          academicSessionId: this.structureDraft.academicSessionId || undefined,
        },
        lines,
      })
      .subscribe({
        next: () => {
          this.busy = false;
          this.status = `Saved structure ${key}`;
          this.resetStructureDraft();
          this.reload(true);
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Save structure failed';
        },
      });
  }

  postAdjustment(): void {
    const amount = Number(this.adjustDraft.amount || 0);
    if (amount <= 0 || !this.adjustDraft.reason?.trim()) {
      this.error = 'Adjustment amount and reason are required';
      return;
    }
    const path =
      this.adjustDraft.type === 'refund' ? '/api/fee/finance/refund' : '/api/fee/finance/waive';
    this.busy = true;
    this.error = '';
    this.api
      .post(path, {
        amount,
        reason: this.adjustDraft.reason.trim(),
        headKey: this.adjustDraft.headKey || 'MISC',
        studentRef: this.adjustDraft.studentRef || this.studentRef || undefined,
      })
      .subscribe({
        next: (txn: any) => {
          this.busy = false;
          this.status = `${this.adjustDraft.type} posted ${txn.referenceNo || ''}`;
          this.adjustDraft = { ...this.adjustDraft, amount: 0, reason: '' };
          this.reload(true);
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Adjustment failed';
        },
      });
  }

  duplicateHead(h: any): void {
    const p = this.payload(h);
    const base = String(h.definitionKey || p.code || 'HEAD');
    this.editingHeadKey = null;
    this.headDraft = {
      definitionKey: `${base}_COPY`,
      label: `${p.label || base} (Copy)`,
      category: String(p.category || 'ACADEMIC'),
      refundable: p.refundable !== false,
      enabled: true,
      frequency: String(p.frequency || 'M'),
      gstRate: Number(p.gstRate || 0),
      taxable: !!p.taxable,
    };
    this.setTab('heads');
    this.status = `Drafted duplicate of ${base}. Review key/label and save.`;
  }

  collectFor(row: OutstandingRow): void {
    void this.router.navigate(['/admin/fee'], {
      queryParams: { new: '1', admissionNo: row.admissionNo !== '—' ? row.admissionNo : undefined },
    });
  }

  openCollection(row: OutstandingRow): void {
    void this.router.navigate(['/admin/fee'], { queryParams: { id: row.id } });
  }

  saveHead(): void {
    const key = String(this.headDraft.definitionKey || '')
      .trim()
      .toUpperCase();
    const label = String(this.headDraft.label || '').trim();
    if (!key || !label) {
      this.error = 'Head key and label are required';
      return;
    }
    if (this.duplicateHeadName(label, key)) {
      this.error = `A fee head named "${label}" already exists`;
      return;
    }
    this.busy = true;
    this.error = '';
    this.api
      .put(`/api/fee/finance/heads/${encodeURIComponent(key)}`, {
        ...this.headDraft,
        definitionKey: key,
        gstRate: Number(this.headDraft.gstRate || 0),
        taxable: !!this.headDraft.taxable,
      })
      .subscribe({
        next: () => {
          this.busy = false;
          this.status = `Saved head ${key}`;
          this.resetHeadDraft();
          this.reload(true);
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Save head failed';
        },
      });
  }

  createIntent(): void {
    if (!this.paymentGatewayEnabled) {
      this.error = 'FEATURE_MULTI_PAYMENT_GATEWAY is off';
      return;
    }
    this.busy = true;
    this.error = '';
    this.api
      .post<any>('/api/fee/finance/payments/intents', {
        amount: this.demand?.netAmount ?? this.intentAmount,
        studentRef: this.studentRef || 'WALK-IN',
        providerKey: this.providerKey || 'simulated',
        mode: 'UPI',
        idempotencyKey: crypto.randomUUID(),
        demand: this.demand,
      })
      .subscribe({
        next: (intent) => {
          this.busy = false;
          this.lastIntent = intent;
          this.status = `Intent ${intent.referenceNo} ${intent.status} (${intent.adapter || '—'})`;
          this.reload(true);
          if (intent.checkoutMode === 'RAZORPAY_CHECKOUT' && intent.checkout) {
            this.openRazorpayCheckout(intent);
          }
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Create intent failed';
        },
      });
  }

  openRazorpayCheckout(intent: any): void {
    const checkout = intent.checkout || {};
    const key = intent.publicKey || checkout.razorpayKeyId;
    const orderId = checkout.razorpayOrderId || intent.gatewayOrderId;
    if (!key || !orderId) {
      this.status = 'Razorpay checkout fields missing — check fee.payment.razorpay keys';
      return;
    }
    const w = window as any;
    const launch = () => {
      const rzp = new w.Razorpay({
        key,
        amount: checkout.amountPaise,
        currency: checkout.currency || intent.currency || 'INR',
        name: checkout.name || 'School Fee Payment',
        order_id: orderId,
        handler: (response: any) => {
          this.busy = true;
          this.api
            .post(`/api/fee/finance/payments/intents/${intent.id}/confirm`, {
              razorpayPaymentId: response.razorpay_payment_id,
              razorpayOrderId: response.razorpay_order_id,
              razorpaySignature: response.razorpay_signature,
              gatewayTxnId: response.razorpay_payment_id,
            })
            .subscribe({
              next: (captured: any) => {
                this.busy = false;
                this.lastIntent = captured;
                this.status = `Captured ${captured.referenceNo}`;
                this.reload(true);
              },
              error: (err) => {
                this.busy = false;
                this.error = err?.error?.message ?? 'Confirm capture failed';
              },
            });
        },
      });
      rzp.open();
    };
    if (w.Razorpay) {
      launch();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => launch();
    script.onerror = () => {
      this.error = 'Failed to load Razorpay checkout.js';
    };
    document.body.appendChild(script);
  }

  simulateCapture(): void {
    if (!this.lastIntent?.id) return;
    this.busy = true;
    this.api
      .post<any>(`/api/fee/finance/payments/intents/${this.lastIntent.id}/simulate-capture`, {})
      .subscribe({
        next: (intent: any) => {
          this.busy = false;
          this.lastIntent = intent;
          this.status = `Captured ${intent.referenceNo}`;
          this.reload(true);
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Capture failed';
        },
      });
  }

  get filteredTransactions(): any[] {
    let rows = this.transactions;
    if (this.listQ.trim()) {
      const q = this.listQ.trim().toLowerCase();
      rows = rows.filter(
        (t) =>
          String(t.transactionType ?? '')
            .toLowerCase()
            .includes(q) ||
          String(t.status ?? '')
            .toLowerCase()
            .includes(q) ||
          String(t.referenceNo ?? '')
            .toLowerCase()
            .includes(q) ||
          String(t.studentRef ?? '')
            .toLowerCase()
            .includes(q),
      );
    }
    rows = sortRows(rows, this.sortBy, this.sortDir);
    const start = this.pageIndex * this.pageSize;
    return rows.slice(start, start + this.pageSize);
  }

  get filteredTransactionsTotal(): number {
    if (!this.listQ.trim()) return this.transactions.length;
    const q = this.listQ.trim().toLowerCase();
    return this.transactions.filter(
      (t) =>
        String(t.transactionType ?? '')
          .toLowerCase()
          .includes(q) ||
        String(t.status ?? '')
          .toLowerCase()
          .includes(q) ||
        String(t.referenceNo ?? '')
          .toLowerCase()
          .includes(q) ||
        String(t.studentRef ?? '')
          .toLowerCase()
          .includes(q),
    ).length;
  }

  get listClearEnabled(): boolean {
    return (
      !!this.listQ ||
      this.sortBy !== 'createdAt' ||
      this.sortDir !== 'DESC' ||
      this.pageSize !== 20
    );
  }

  clearListFilters(): void {
    this.listQ = '';
    this.sortBy = 'createdAt';
    this.sortDir = 'DESC';
    this.pageSize = 20;
    this.pageIndex = 0;
  }

  onPageChange(index: number): void {
    this.pageIndex = index;
  }

  onDuePageChange(index: number): void {
    this.duePageIndex = index;
  }

  formatMoney(raw: unknown): string {
    return formatOutstandingAmount(raw);
  }

  /** Shared with Fee dues outstanding table (D4 / FF-3). */
  humanizeStatus(raw: unknown): string {
    return humanizeFeeStatus(raw);
  }

  formatWhen(raw: unknown): string {
    if (!raw) return '—';
    const d = new Date(String(raw));
    if (Number.isNaN(d.getTime())) return String(raw);
    return d.toLocaleString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  statusClass(status: unknown): string {
    const s = String(status || '')
      .trim()
      .toUpperCase();
    if (s === 'CAPTURED' || s === 'SUCCESS' || s === 'PAID' || s === 'APPROVED' || s === 'ACTIVE')
      return 'badge badge-ok';
    if (s === 'FAILED' || s === 'CANCELLED' || s === 'REJECTED') return 'badge badge-bad';
    if (s === 'PENDING' || s === 'CREATED' || s === 'IN_PROGRESS') return 'badge badge-progress';
    return 'badge';
  }

  structureTotal(s: any): number {
    const lines = this.payload(s).lines || [];
    return lines.reduce((sum: number, line: any) => sum + (Number(line.amount) || 0), 0);
  }

  dueTone(days: number): string {
    if (days >= 30) return 'overdue';
    if (days >= 7) return 'late';
    return 'ok';
  }

  todayReceiptRows(): any[] {
    return todayReceipts(this.collections);
  }

  receiptAmount(row: any): number {
    return collectionReceiptAmount(row);
  }

  recentApproved(): any[] {
    return this.collections
      .filter((c) => String(c.status).toUpperCase() === 'APPROVED')
      .slice(0, 8);
  }

  syncSiblingDraft(): void {
    const row = this.concessions.find((c) => c.definitionKey === 'sibling_policy');
    const payload = row ? this.payload(row) : null;
    if (!payload) return;
    this.siblingEnabled = payload.enabled !== false;
    this.siblingStacking = payload.stacking || 'STUDENT_THEN_SIBLING';
    this.siblingHeads = (payload.appliesToHeads || []).join(',');
    this.siblingSubsequent = Number(payload.subsequent?.value ?? 15);
    const rules = payload.childRules || [];
    if (rules.length) {
      this.siblingRulesText = rules
        .map((rule: any) => `${rule.order},${rule.type},${rule.value}`)
        .join('\n');
    }
  }

  saveSiblingPolicy(): void {
    const childRules = this.siblingRulesText
      .split(/\r?\n/)
      .map((row) => row.trim())
      .filter(Boolean)
      .map((row) => {
        const [order, type, value] = row.split(',').map((part) => part.trim());
        return { order: Number(order), type: (type || 'PERCENT').toUpperCase(), value: Number(value || 0) };
      })
      .filter((rule) => rule.order > 0);
    this.busy = true;
    this.error = '';
    this.siblingMessage = '';
    this.api
      .put('/api/fee/finance/concessions/sibling_policy', {
        definitionKey: 'sibling_policy',
        name: 'Sibling concession by child order',
        kind: 'SIBLING',
        enabled: this.siblingEnabled,
        stacking: this.siblingStacking,
        maxDiscountPercent: 100,
        appliesToHeads: this.siblingHeads
          .split(',')
          .map((head) => head.trim().toUpperCase())
          .filter(Boolean),
        childRules,
        subsequent: { type: 'PERCENT', value: Number(this.siblingSubsequent || 0) },
      })
      .subscribe({
        next: () => {
          this.busy = false;
          this.siblingMessage = 'Sibling concession saved. It applies to the next demand, not to receipts already issued.';
          this.reload();
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Could not save sibling concession';
        },
      });
  }

  loadAdjustments(): void {
    this.api.get<any[]>('/api/fee/finance/adjustments').subscribe({
      next: (rows) => (this.feeAdjustments = rows ?? []),
      error: () => (this.feeAdjustments = []),
    });
  }

  decideAdjustment(row: any, status: string): void {
    this.api
      .post(`/api/fee/finance/adjustments/${row.id}/decision`, { status, reason: row.reason })
      .subscribe({
        next: () => this.loadAdjustments(),
        error: (err) => (this.error = err?.error?.message ?? 'Could not update the adjustment'),
      });
  }

  exportHeadsCsv(): void {
    const lines = ['name,code,category,version'];
    for (const h of this.filteredHeads) {
      const p = this.payload(h);
      lines.push(
        `"${p.label || ''}","${p.code || h.definitionKey || ''}","${p.category || ''}",${h.version || 1}`,
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fee-heads.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
}
