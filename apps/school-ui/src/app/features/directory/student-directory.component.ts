import { Component, DestroyRef, OnDestroy, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  EMPTY,
  Subject,
  Subscription,
  catchError,
  debounceTime,
  distinctUntilChanged,
  finalize,
  map,
  switchMap,
  timeout,
} from 'rxjs';
import { ApiService, PageResult } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { canManageStudents } from '../../core/student-access.util';
import { TenantContextService } from '../../core/tenant-context.service';
import { ModuleBootstrapService } from '../../core/module-bootstrap.service';
import { TerminologyService } from '../../core/terminology.service';
import { bindDirectorySummary } from './directory-summary.util';
import { ListToolbarComponent } from '../../shared/list-toolbar/list-toolbar.component';
import { PhotoSrcDirective } from '../../shared/photo-src.directive';
import { StudentBulkEditComponent } from './student-bulk-edit.component';
import { ParentLoginActionsComponent } from '../parent-login/parent-login-actions.component';
import { ParentLoginBulkComponent } from '../parent-login/parent-login-bulk.component';
import { findParentGenerateSecretKey, linkableParentUsernames } from '../../core/parent-login.util';
import {
  ListSortOption,
  headerSortIndicator,
  nextHeaderSort,
  pageMeta,
  sortRows,
} from '../../shared/list-toolbar/list-controls';
import {
  EffectiveListConfig,
  PAGE_STUDENTS_DIRECTORY,
} from '../../shared/list-toolbar/list-config.models';
import { ListConfigService } from '../../shared/list-toolbar/list-config.service';
import {
  CatalogListColumn,
  isListActionVisible,
  isListFilterVisible,
  mergeCatalogColumnsWithEffective,
  resolveFilterDefault,
  resolveListToolbarDefaults,
} from '../../shared/list-toolbar/list-config-consumer.util';
import {
  ListPersonalizeApplyEvent,
  ListPersonalizeComponent,
} from '../../shared/list-toolbar/list-personalize.component';
import { TermPipe } from '../../shared/terminology/term.pipe';
import { StudentsWorkspaceComponent } from '../students/students-workspace.component';
import {
  SfActionOverflowComponent,
  SfCellTemplateDirective,
  SfColumn,
  SfDataTableComponent,
  SfFilterBarComponent,
  SfKpiCardComponent,
  SfOverflowAction,
  SfPageHeaderComponent,
  SfPaginationComponent,
} from '../../shared/ui';

@Component({
  selector: 'sf-student-directory',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ListToolbarComponent,
    PhotoSrcDirective,
    StudentBulkEditComponent,
    ParentLoginActionsComponent,
    ParentLoginBulkComponent,
    StudentsWorkspaceComponent,
    SfPageHeaderComponent,
    SfActionOverflowComponent,
    SfKpiCardComponent,
    SfFilterBarComponent,
    SfDataTableComponent,
    SfCellTemplateDirective,
    SfPaginationComponent,
    ListPersonalizeComponent,
    TermPipe,
  ],
  templateUrl: './student-directory.component.html',
  styleUrls: [
    '../../shared/admin-page.scss',
    '../../shared/list-toolbar/list-toolbar.component.scss',
    '../../shared/list-toolbar/sortable-table.scss',
    './student-directory.component.scss',
  ],
})
export class StudentDirectoryComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tenantContext = inject(TenantContextService);
  private readonly modules = inject(ModuleBootstrapService);
  private readonly terminology = inject(TerminologyService);
  private readonly listConfigApi = inject(ListConfigService);
  private readonly destroyRef = inject(DestroyRef);

  /** SPM-9 / D12 — student writes + parent generate. */
  get canManageStudents(): boolean {
    return canManageStudents(this.auth.getRole(), this.auth.getPermissions());
  }
  private campusReadySub?: Subscription;
  private listConfigSub?: Subscription;
  private readonly pageRequests$ = new Subject<number>();
  private readonly typedQuery$ = new Subject<string>();
  private lastSearchedQ = '';
  listConfig: EffectiveListConfig | null = null;
  private listDefaultsFromConfig = false;
  private catalogColumns: CatalogListColumn[] = [];
  readonly pageKeyStudents = PAGE_STUDENTS_DIRECTORY;

  loading = true;
  searching = false;
  summaryLoading = false;
  error = '';
  featureEnabled = false;
  columns: Array<{ key: string; label: string; visible?: boolean }> = [];
  /** When true, prefer effective list-config columns over preferredKeys shortlist. */
  listConfigApplied = false;
  showStatusFilter = true;
  showClassSectionFilter = true;
  showGenderFilter = true;
  showTransportFilter = true;
  showHostelFilter = true;
  canExportList = true;
  quickActions: Array<{ key: string; label: string; route?: string }> = [];
  summary: Record<string, unknown> = {};
  page: PageResult<any> = {
    items: [],
    page: 0,
    size: 50,
    totalElements: 0,
    totalPages: 0,
    hasNext: false,
  };

  q = '';
  status = '';
  classSection = '';
  classSectionOptions: string[] = [];
  private officialClassSections: string[] = [];
  gender = '';
  transport = false;
  hostel = false;
  /** Trash mode — elevated roles; lists soft-deleted students only. */
  trashMode = false;
  /** PRE-STU — Overview uses full summary KPIs; List keeps a slim strip (S2 / D6a). */
  workspaceSlot: 'overview' | 'list' = 'list';
  /** Rare household linker stays behind overflow (S3). */
  showHouseholdTools = false;
  /** Students who still need a photo before ID cards or admit cards are printed. */
  missingPhotoOnly = false;
  selectedIds = new Set<string>();
  showAdvancedFilters = false;
  bulkBusy = false;
  bulkReason = '';
  bulkStatus = 'PASSED_OUT';
  householdAdmissionNos = '';
  readonly lifecycleStatuses = [
    { value: 'ACTIVE', label: 'Active' },
    { value: 'SUSPENDED', label: 'Suspended' },
    { value: 'PASSED_OUT', label: 'Passed' },
    { value: 'DROPOUT', label: 'Dropped' },
    { value: 'TRANSFERRED', label: 'Transferred' },
    { value: 'LEFT_SCHOOL', label: 'Left school' },
    { value: 'TC_ISSUED', label: 'TC issued' },
    { value: 'ALUMNI', label: 'Alumni' },
  ];
  showBulkDeleteConfirm = false;
  bulkEditMode = false;
  parentPreview: any = null;
  statusMsg = '';
  sortBy = 'updatedAt';
  sortDir: 'ASC' | 'DESC' = 'DESC';
  get sortOptions(): ListSortOption[] {
    const classNoun = this.terminology.term('class');
    const sectionNoun = this.terminology.term('section');
    return [
      { key: 'updatedAt', label: 'Updated' },
      { key: 'fullName', label: 'Student Name' },
      { key: 'admissionNo', label: this.terminology.term('admissionNo') },
      { key: 'classSection', label: `${classNoun} / ${sectionNoun}` },
      { key: 'status', label: 'Status' },
      { key: 'mobile', label: 'Mobile' },
    ];
  }

  /** API catalog uses fullName; keep studentName as alias for older configs. */
  private readonly preferredKeys = [
    'fullName',
    'studentName',
    'classSection',
    'status',
    'mobile',
  ];

  ngOnInit(): void {
    const notice = history.state?.notice;
    if (typeof notice === 'string' && notice) {
      this.statusMsg = notice;
    }
    const status = (this.route.snapshot.queryParamMap.get('status') || '').trim();
    if (status) {
      this.status = status.toUpperCase();
    }
    this.missingPhotoOnly = this.route.snapshot.queryParamMap.get('missingPhoto') === '1';
    this.syncWorkspaceSlot(this.route.snapshot.queryParamMap.get('slot'));
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.syncWorkspaceSlot(params.get('slot'));
    });
    this.pageRequests$
      .pipe(
        switchMap((page) => this.runSearch(page)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
    this.typedQuery$
      .pipe(
        map((value) => (value ?? '').trim()),
        debounceTime(350),
        distinctUntilChanged((_, current) => current === this.lastSearchedQ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.search(0));
    this.campusReadySub = this.tenantContext.whenCampusReady().subscribe(() => this.reload());
  }

  private syncWorkspaceSlot(raw: string | null): void {
    this.workspaceSlot = raw === 'overview' ? 'overview' : 'list';
  }

  get isOverviewSlot(): boolean {
    return this.workspaceSlot === 'overview';
  }

  get directoryTitle(): string {
    return this.isOverviewSlot ? 'Directory pulse' : 'Directory';
  }

  get directorySubtitle(): string {
    return this.isOverviewSlot
      ? 'Live roster counts from the directory summary — open List for search and bulk tools.'
      : 'Search the school roster, open Student 360, or jump to master edit and promotion.';
  }

  /** Primary + overflow header actions (S1); nav siblings live in workspace slots. */
  get headerOverflowActions(): SfOverflowAction[] {
    const actions: SfOverflowAction[] = [];
    if (this.canManageStudents) {
      actions.push({
        id: 'bulk-edit',
        label: this.bulkEditMode ? 'Exit bulk edit' : 'Bulk edit',
        disabled: this.trashMode,
      });
      actions.push({
        id: 'household',
        label: this.showHouseholdTools ? 'Hide household linker' : 'Link household',
      });
    }
    actions.push({
      id: 'missing-photos',
      label: this.missingPhotoOnly ? 'Show all students' : 'Missing photos',
    });
    actions.push({
      id: 'trash',
      label: this.trashMode ? 'Exit trash' : 'Trash',
    });
    if (this.canExportList) {
      actions.push({ id: 'export-csv', label: 'Export CSV' });
      actions.push({ id: 'export-excel', label: 'Export Excel' });
    }
    actions.push({ id: 'export-udise', label: 'UDISE+' });
    return actions;
  }

  onHeaderOverflow(action: SfOverflowAction): void {
    switch (action.id) {
      case 'bulk-edit':
        this.toggleBulkEdit();
        break;
      case 'household':
        this.showHouseholdTools = !this.showHouseholdTools;
        break;
      case 'missing-photos':
        this.toggleMissingPhotos();
        break;
      case 'trash':
        this.toggleTrash();
        break;
      case 'export-csv':
        this.exportCsv();
        break;
      case 'export-excel':
        this.exportExcel();
        break;
      case 'export-udise':
        this.exportUdise();
        break;
      default:
        break;
    }
  }

  openListSlot(): void {
    void this.router.navigate(['/admin/student-directory'], {
      queryParams: { slot: null },
      queryParamsHandling: 'merge',
    });
  }

  ngOnDestroy(): void {
    this.campusReadySub?.unsubscribe();
    this.listConfigSub?.unsubscribe();
  }

  get displayColumns(): Array<{ key: string; label: string; visible?: boolean }> {
    let cols = this.columns;
    if (!this.listConfigApplied) {
      const preferred = this.columns.filter((c) => this.preferredKeys.includes(c.key));
      cols = preferred.length ? preferred : this.columns;
    }
    const hasName = cols.some((c) => this.isNameKey(c.key));
    cols = cols.filter((c) => {
      if (c.key === 'gender' && !this.hasGenderData) {
        return false;
      }
      // Admission is shown under the student name.
      if (c.key === 'admissionNo' && hasName) {
        return false;
      }
      // Photo renders as avatar beside the name.
      if (c.key === 'photoUrl' && hasName) {
        return false;
      }
      // Prefer fullName over duplicate studentName.
      if (c.key === 'studentName' && cols.some((x) => x.key === 'fullName')) {
        return false;
      }
      return true;
    });
    return cols;
  }

  get hasGenderData(): boolean {
    const boys = Number(this.summary['boys'] ?? 0);
    const girls = Number(this.summary['girls'] ?? 0);
    if (boys > 0 || girls > 0) {
      return true;
    }
    return this.page.items.some((row) => {
      const g = row?.gender;
      return g != null && String(g).trim() !== '' && String(g) !== '—';
    });
  }

  get genderUnspecified(): number {
    const total = Number(this.summary['total'] ?? 0);
    const boys = Number(this.summary['boys'] ?? 0);
    const girls = Number(this.summary['girls'] ?? 0);
    return Math.max(0, total - boys - girls);
  }

  get filterChips(): Array<{ key: string; label: string }> {
    const chips: Array<{ key: string; label: string }> = [];
    if (this.trashMode) chips.push({ key: 'trash', label: 'Trash (deleted)' });
    if (this.q.trim()) chips.push({ key: 'q', label: `Search: ${this.q.trim()}` });
    if (this.status) chips.push({ key: 'status', label: `Status: ${this.status}` });
    if (this.classSection.trim()) {
      chips.push({
        key: 'classSection',
        label: `${this.terminology.term('class')}: ${this.classSection.trim()}`,
      });
    }
    if (this.gender) chips.push({ key: 'gender', label: `Gender: ${this.gender}` });
    if (this.transport) chips.push({ key: 'transport', label: 'Transport' });
    if (this.hostel) chips.push({ key: 'hostel', label: 'Hostel' });
    return chips;
  }

  get hasFilters(): boolean {
    return this.filterChips.length > 0;
  }

  get showingFrom(): number {
    return pageMeta(this.page.page, this.page.size || 50, this.page.totalElements || 0).from;
  }

  get showingTo(): number {
    return pageMeta(this.page.page, this.page.size || 50, this.page.totalElements || 0).to;
  }

  get clearEnabled(): boolean {
    return (
      this.hasFilters ||
      this.trashMode ||
      this.sortBy !== 'updatedAt' ||
      this.sortDir !== 'DESC' ||
      this.page.size !== 50
    );
  }

  get selectedCount(): number {
    return this.selectedIds.size;
  }

  get activeFilterCount(): number {
    return this.filterChips.length;
  }

  get summaryTotal(): number {
    return Number(this.summary['total'] ?? 0);
  }

  get summaryActive(): number {
    return Number(this.summary['active'] ?? 0);
  }

  get summaryInactive(): number {
    return Number(this.summary['inactive'] ?? 0);
  }

  get summaryTcIssued(): number {
    return Number(this.summary['tcIssued'] ?? 0);
  }

  get summaryNewAdmissions(): number {
    return Number(this.summary['newAdmissions'] ?? 0);
  }

  get summaryBoys(): number {
    return Number(this.summary['boys'] ?? 0);
  }

  get summaryGirls(): number {
    return Number(this.summary['girls'] ?? 0);
  }

  get tableColumns(): SfColumn[] {
    const cols: SfColumn[] = this.displayColumns.map((col) => ({
      key: col.key,
      label: col.label,
      sortable: this.isSortableColumn(col.key),
      format: (row: any) => this.cell(row, col.key),
    }));
    cols.push({ key: 'actions', label: 'Actions' });
    return cols;
  }

  get emptyTableTitle(): string {
    if (this.trashMode) return 'Trash is empty';
    if (this.missingPhotoOnly) return 'Every student on this page has a photo';
    return 'No students match filters';
  }

  get emptyTableMessage(): string {
    if (this.trashMode) return 'Soft-deleted students will appear here.';
    if (this.missingPhotoOnly) return 'Clear the missing-photos filter to see the full roster.';
    return 'Try clearing filters or adding a student.';
  }

  summaryValue(key: string): string | number {
    if (key === 'trash') {
      return this.trashMode ? this.page.totalElements : '…';
    }
    const value = this.summary[key];
    return value == null || value === '' ? 0 : (value as string | number);
  }

  isSummaryActive(kind: 'all' | 'active' | 'inactive' | 'tc' | 'new' | 'trash'): boolean {
    if (kind === 'trash') return this.trashMode;
    if (kind === 'all') return !this.status && !this.trashMode;
    if (kind === 'active') return this.status === 'ACTIVE' && !this.trashMode;
    if (kind === 'inactive') return this.status === 'INACTIVE' && !this.trashMode;
    if (kind === 'tc') return this.status === 'TC_ISSUED' && !this.trashMode;
    return false;
  }

  onPageChange(page: number): void {
    this.search(page);
  }

  reload(): void {
    this.loading = true;
    this.error = '';
    this.loadClassSectionOptions();
    this.loadListConfig();
    const path = '/api/student/directory/bootstrap';
    const apply = (boot: any) => {
      this.featureEnabled = !!boot.featureEnabled;
      this.catalogColumns = (boot.columns || []) as CatalogListColumn[];
      this.quickActions = boot.quickActions || [];
      const opts = boot.pageSizeOptions as number[] | undefined;
      if (opts?.length && !opts.includes(this.page.size) && !this.listDefaultsFromConfig) {
        this.page = { ...this.page, size: boot.defaultPageSize || 50 };
      }
      this.refreshListChrome();
      this.loading = false;
      if (this.featureEnabled) {
        this.loadSummary();
        this.search(0);
      }
    };
    const peeked = this.modules.peek(path);
    if (peeked) {
      apply(peeked);
      return;
    }
    this.modules.load(path).subscribe({
      next: apply,
      error: (err) => {
        this.loading = false;
        this.error = ModuleBootstrapService.errorMessage(err, 'Student directory bootstrap failed');
        if (ModuleBootstrapService.isFeatureDisabled(err)) {
          this.featureEnabled = false;
        } else {
          // Do NOT imply plan feature is off on workflow/form/network errors
          this.featureEnabled = true;
        }
      },
    });
  }

  private loadListConfig(): void {
    this.listConfigSub?.unsubscribe();
    this.listConfigSub = this.listConfigApi.effective(PAGE_STUDENTS_DIRECTORY).subscribe((cfg) => {
      this.listConfig = cfg;
      this.applyListToolbarDefaults(false);
      this.refreshListChrome();
    });
  }

  private refreshListChrome(): void {
    this.columns = mergeCatalogColumnsWithEffective(this.catalogColumns, this.listConfig);
    this.listConfigApplied = !!this.listConfig?.columns?.length;
    this.showStatusFilter = isListFilterVisible(this.listConfig, 'status');
    this.showClassSectionFilter = isListFilterVisible(this.listConfig, 'classSection');
    this.showGenderFilter = isListFilterVisible(this.listConfig, 'gender');
    this.showTransportFilter = isListFilterVisible(this.listConfig, 'transport');
    this.showHostelFilter = isListFilterVisible(this.listConfig, 'hostel');
    this.canExportList =
      this.listConfig?.permissions?.export !== false &&
      isListActionVisible(this.listConfig, 'export');
    if (!this.showStatusFilter) {
      this.status = '';
    }
  }

  private applyListToolbarDefaults(force: boolean): void {
    if (!this.listConfig) {
      if (force) {
        this.sortBy = 'updatedAt';
        this.sortDir = 'DESC';
        this.page = { ...this.page, size: 50 };
        this.status = '';
        this.listDefaultsFromConfig = false;
      }
      return;
    }
    if (!force && this.listDefaultsFromConfig) {
      return;
    }
    const defaults = resolveListToolbarDefaults(this.listConfig, {
      sortBy: 'updatedAt',
      sortDir: 'DESC',
      pageSize: this.page.size || 50,
    });
    this.sortBy = defaults.sortBy;
    this.sortDir = defaults.sortDir;
    this.page = { ...this.page, size: defaults.pageSize };
    const statusVisible = isListFilterVisible(this.listConfig, 'status');
    this.status = statusVisible ? resolveFilterDefault(this.listConfig, 'status') : '';
    this.listDefaultsFromConfig = true;
  }

  onPersonalizeApplied(ev: ListPersonalizeApplyEvent): void {
    if (ev.sortBy) this.sortBy = ev.sortBy;
    const dir = String(ev.sortDir || '').toUpperCase();
    if (dir === 'ASC' || dir === 'DESC') this.sortDir = dir;
    if (ev.pageSize && ev.pageSize > 0) {
      this.page = { ...this.page, size: ev.pageSize };
    }
    if (ev.filters && typeof ev.filters['status'] === 'string') {
      this.status = String(ev.filters['status']);
    }
    if (ev.source === 'reset') {
      this.loadListConfig();
      this.search(0);
      return;
    }
    this.columns = ev.columns.map((c) => ({
      key: c.key,
      label: c.label,
      visible: c.visible,
      sortable: true,
    }));
    this.listConfigApplied = true;
    this.search(0);
  }

  loadSummary(): void {
    this.summaryLoading = true;
    this.api.get<any>('/api/student/directory/summary').subscribe({
      next: (s) => {
        // D7 — only real summary fields; bindDirectorySummary never invents fee KPIs.
        const bound = bindDirectorySummary(s || {});
        this.summary = {
          ...(s && typeof s === 'object' ? s : {}),
          ...Object.fromEntries(
            Object.entries(bound).filter(([, v]) => v != null),
          ),
        };
        this.summaryLoading = false;
      },
      error: () => {
        this.summary = {};
        this.summaryLoading = false;
      },
    });
  }

  /** Typing in the search box: debounced, skips repeats, then runs the normal search. */
  onQueryTyped(value: string): void {
    this.typedQuery$.next(value);
  }

  search(page = 0): void {
    this.pageRequests$.next(page);
  }

  private runSearch(page: number) {
    this.searching = true;
    this.error = '';
    this.lastSearchedQ = this.q.trim();
    const size = this.missingPhotoOnly ? 200 : this.page.size || 50;
    return this.api
      .getPage<any>('/api/student/directory/students', page, size, {
        ...this.filterParams(),
        sort: this.sortBy,
        dir: this.sortDir,
      })
      .pipe(
        timeout(8000),
        catchError(() => this.searchViaStudentMaster(page)),
        map((p) => {
          let items = sortRows(p.items || [], this.sortBy, this.sortDir, (row, key) => {
            if (key === 'fullName') return row.fullName || row.studentName;
            return row?.[key];
          });
          if (this.missingPhotoOnly) {
            items = items.filter((row) => !this.hasStudentPhoto(row));
          }
          this.page = {
            ...p,
            items,
            totalElements: this.missingPhotoOnly ? items.length : p.totalElements,
            hasNext: this.missingPhotoOnly ? false : p.hasNext,
          };
          this.rebuildClassSectionOptions();
          this.selectedIds = new Set();
          return p;
        }),
        catchError((err) => {
          this.error = err?.error?.message ?? err?.message ?? 'Search failed';
          return EMPTY;
        }),
        finalize(() => {
          this.searching = false;
        }),
      );
  }

  /**
   * Fallback when /directory/students hangs or fails — the student master list
   * endpoint is healthy and returns the same roster; we adapt + filter locally.
   */
  private searchViaStudentMaster(page: number) {
    return this.api.getPage<any>('/api/student/students', 0, 200, {
      q: this.q || undefined,
    }).pipe(
      map((p) => {
        let items = (p.items || []).map((row) => this.toDirectoryRow(row));
        items = items.filter((row) => this.matchesDirectoryFilters(row));
        items = sortRows(items, this.sortBy, this.sortDir, (row, key) => {
          if (key === 'fullName') return row.fullName || row.studentName;
          return row?.[key];
        });
        const size = this.page.size || 50;
        const start = page * size;
        const slice = items.slice(start, start + size);
        return {
          items: slice,
          page,
          size,
          totalElements: items.length,
          totalPages: Math.max(1, Math.ceil(items.length / size)),
          hasNext: start + size < items.length,
        };
      }),
    );
  }

  private toDirectoryRow(row: any): any {
    const answers = row?.answers ?? {};
    return {
      id: row?.id,
      admissionNo: row?.admissionNo ?? answers.admissionNo ?? '',
      fullName: answers.fullName ?? answers.studentName ?? '',
      studentName: answers.studentName ?? answers.fullName ?? '',
      classSection: answers.classSection || answers.classApplied || '',
      gender: answers.gender ?? '',
      status: row?.status ?? '',
      mobile: answers.mobile ?? '',
      email: answers.email ?? '',
      category: answers.category ?? '',
      house: answers.house ?? '',
      parentName: answers.parentName || answers.fatherName || '',
      transport: !!answers.transport,
      hostel: !!answers.hostel,
      scholarship: !!answers.scholarship,
      updatedAt: row?.updatedAt,
      deleted: !!row?.deleted,
    };
  }

  private matchesDirectoryFilters(row: any): boolean {
    if (this.trashMode) {
      if (!row.deleted) return false;
    } else if (row.deleted) {
      return false;
    }
    if (this.status && String(row.status || '').toUpperCase() !== this.status.toUpperCase()) {
      return false;
    }
    if (this.classSection.trim()) {
      const want = this.classSection.trim().toLowerCase();
      const have = String(row.classSection || '').trim().toLowerCase();
      if (have !== want) return false;
    }
    if (this.gender) {
      if (String(row.gender || '').toLowerCase() !== this.gender.toLowerCase()) return false;
    }
    if (this.transport && !row.transport) return false;
    if (this.hostel && !row.hostel) return false;
    if (this.q.trim()) {
      const q = this.q.trim().toLowerCase();
      const blob = [
        row.fullName,
        row.admissionNo,
        row.mobile,
        row.parentName,
        row.classSection,
        row.email,
      ]
        .map((v) => String(v || '').toLowerCase())
        .join(' ');
      if (!blob.includes(q)) return false;
    }
    return true;
  }

  private loadClassSectionOptions(): void {
    this.api.get<any[]>('/api/academic/sections').subscribe({
      next: (sections) => {
        this.officialClassSections = (sections ?? [])
          .map((section) =>
            String(section?.studentLabel || section?.name || section?.label || '').trim(),
          )
          .filter(Boolean);
        this.rebuildClassSectionOptions();
      },
      error: () => {
        this.officialClassSections = [];
        this.rebuildClassSectionOptions();
      },
    });
  }

  private rebuildClassSectionOptions(): void {
    const studentSections = (this.page.items ?? [])
      .map((student) => this.formatClass(student?.classSection))
      .filter((section) => section !== '—');
    const current = this.classSection.trim();
    const options = [
      ...new Set([
        ...this.officialClassSections,
        ...studentSections,
        ...(current ? [current] : []),
      ]),
    ];
    options.sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }),
    );
    this.classSectionOptions = options;
  }

  onPageSize(size: number): void {
    this.page = { ...this.page, size };
    this.search(0);
  }

  /** studentName is a legacy alias of fullName in some directory configs. */
  private sortKeyFor(columnKey: string): string {
    return columnKey === 'studentName' ? 'fullName' : columnKey;
  }

  isSortableColumn(key: string): boolean {
    const k = this.sortKeyFor(key);
    return this.sortOptions.some((option) => option.key === k);
  }

  sortByColumn(key: string): void {
    if (!this.isSortableColumn(key)) {
      return;
    }
    const next = nextHeaderSort(this.sortBy, this.sortDir, this.sortKeyFor(key));
    this.sortBy = next.sortBy;
    this.sortDir = next.sortDir;
    this.search(0);
  }

  sortIndicator(key: string): string {
    return headerSortIndicator(this.sortBy, this.sortDir, this.sortKeyFor(key));
  }

  isActiveSort(key: string): boolean {
    return this.sortBy === this.sortKeyFor(key);
  }

  clearFilters(): void {
    this.q = '';
    this.status = '';
    this.classSection = '';
    this.gender = '';
    this.transport = false;
    this.hostel = false;
    this.trashMode = false;
    this.applyListToolbarDefaults(true);
    this.search(0);
  }

  removeChip(key: string): void {
    switch (key) {
      case 'trash':
        this.trashMode = false;
        break;
      case 'q':
        this.q = '';
        break;
      case 'status':
        this.status = '';
        break;
      case 'classSection':
        this.classSection = '';
        break;
      case 'gender':
        this.gender = '';
        break;
      case 'transport':
        this.transport = false;
        break;
      case 'hostel':
        this.hostel = false;
        break;
    }
    this.search(0);
  }

  applySummaryFilter(kind: 'all' | 'active' | 'inactive' | 'tc' | 'new' | 'trash'): void {
    this.q = '';
    this.classSection = '';
    this.gender = '';
    this.transport = false;
    this.hostel = false;
    if (kind === 'trash') {
      this.trashMode = true;
      this.status = '';
    } else {
      this.trashMode = false;
      if (kind === 'active') {
        this.status = 'ACTIVE';
      } else if (kind === 'inactive') {
        this.status = 'INACTIVE';
      } else if (kind === 'tc') {
        this.status = 'TC_ISSUED';
      } else {
        this.status = '';
      }
    }
    if (this.isOverviewSlot) {
      // KPI filters belong on List; Overview is the summary pulse (D6a / S2).
      void this.router.navigate(['/admin/student-directory'], {
        queryParams: {
          slot: null,
          status: this.status || null,
        },
        queryParamsHandling: 'merge',
      });
    }
    this.search(0);
  }

  toggleMissingPhotos(): void {
    this.missingPhotoOnly = !this.missingPhotoOnly;
    this.search(0);
  }

  hasStudentPhoto(row: any): boolean {
    const url = String(row?.photoUrl ?? '');
    return url.startsWith('/api/') || url.startsWith('http') || url.startsWith('data:image/');
  }

  toggleTrash(): void {
    this.trashMode = !this.trashMode;
    if (this.trashMode) {
      this.status = '';
    }
    this.search(0);
  }

  toggleAll(checked: boolean): void {
    const next = new Set<string>();
    if (checked) {
      for (const row of this.page.items) {
        next.add(row.id);
      }
    }
    this.selectedIds = next;
  }

  toggleRow(id: string, checked: boolean): void {
    const next = new Set(this.selectedIds);
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    this.selectedIds = next;
  }

  isSelected(id: string): boolean {
    return this.selectedIds.has(id);
  }

  applyBulkStatus(): void {
    if (!this.selectedCount || this.bulkBusy || this.trashMode) return;
    this.bulkBusy = true;
    this.error = '';
    this.statusMsg = '';
    this.api
      .post<any>('/api/student/students/bulk-status', {
        studentIds: [...this.selectedIds],
        status: this.bulkStatus,
        reason: `Bulk status ${this.bulkStatus}`,
      })
      .subscribe({
        next: (res) => {
          this.bulkBusy = false;
          this.statusMsg = `Updated ${res?.updated ?? 0} of ${res?.requested ?? 0} students`;
          this.selectedIds = new Set();
          this.search(this.page.page);
        },
        error: (err) => {
          this.bulkBusy = false;
          this.error = err?.error?.message ?? 'Bulk status update failed';
        },
      });
  }

  toggleBulkEdit(): void {
    this.bulkEditMode = !this.bulkEditMode;
  }

  get linkableParents(): string[] {
    return linkableParentUsernames(this.parentPreview?.accounts);
  }

  previewParentAccounts(): void {
    this.runParentAccounts(true);
  }

  confirmParentAccounts(): void {
    this.runParentAccounts(false);
  }

  private runParentAccounts(dryRun: boolean): void {
    if (!this.selectedCount || this.bulkBusy || this.trashMode) return;
    this.bulkBusy = true;
    this.error = '';
    this.statusMsg = '';
    this.api
      .post<any>('/api/student/parent-accounts/generate', {
        studentIds: [...this.selectedIds],
        dryRun,
      })
      .subscribe({
        next: (res) => {
          this.bulkBusy = false;
          const secretPath = findParentGenerateSecretKey(res);
          if (secretPath) {
            this.error = `Generate response included a secret field (${secretPath}). Passwords must never be returned — use invite/reset only.`;
            this.parentPreview = null;
            return;
          }
          this.parentPreview = res;
          if (!dryRun) {
            const created = res?.created ?? 0;
            const linked = res?.linked ?? 0;
            this.statusMsg = `Created ${created} parent account(s); linked ${linked} child(ren). Invite links are ready below — no passwords were generated.`;
          }
        },
        error: (err) => {
          this.bulkBusy = false;
          this.error = err?.error?.message ?? 'Could not generate parent accounts';
        },
      });
  }

  linkHousehold(): void {
    const admissionNos = this.householdAdmissionNos
      .split(/[\s,]+/)
      .map((value) => value.trim())
      .filter(Boolean);
    if (admissionNos.length < 2) {
      this.error = 'Enter at least two admission numbers to link siblings.';
      return;
    }
    this.bulkBusy = true;
    this.error = '';
    this.statusMsg = '';
    this.api.post<any>('/api/student/households', { admissionNos }).subscribe({
      next: (res) => {
        this.bulkBusy = false;
        this.statusMsg = `Linked ${admissionNos.length} students as one household`;
        this.householdAdmissionNos = '';
        this.search(this.page.page);
        return res;
      },
      error: (err) => {
        this.bulkBusy = false;
        this.error = err?.error?.message ?? 'Could not link siblings';
      },
    });
  }

  openBulkDelete(): void {
    if (!this.selectedCount || this.trashMode) return;
    this.bulkReason = '';
    this.showBulkDeleteConfirm = true;
    this.error = '';
  }

  cancelBulkDelete(): void {
    this.showBulkDeleteConfirm = false;
    this.bulkReason = '';
  }

  confirmBulkSoftDelete(): void {
    if (!this.selectedCount || this.bulkBusy) return;
    const reason = this.bulkReason.trim();
    if (!reason) {
      this.error = 'Deletion reason is required for bulk soft-delete.';
      return;
    }
    this.bulkBusy = true;
    this.error = '';
    this.statusMsg = '';
    this.api
      .post<any>('/api/student/students/bulk-soft-delete', {
        studentIds: [...this.selectedIds],
        reason,
      })
      .subscribe({
        next: (res) => {
          this.bulkBusy = false;
          this.showBulkDeleteConfirm = false;
          this.bulkReason = '';
          this.statusMsg = `Soft-deleted ${res?.deleted ?? 0} of ${res?.requested ?? 0} students` +
            (res?.failed ? ` (${res.failed} failed)` : '') +
            '.';
          this.loadSummary();
          this.search(this.page.page);
        },
        error: (err) => {
          this.bulkBusy = false;
          this.error = err?.error?.message ?? 'Bulk soft-delete failed';
        },
      });
  }

  confirmBulkRestore(): void {
    if (!this.selectedCount || !this.trashMode || this.bulkBusy) return;
    this.bulkBusy = true;
    this.error = '';
    this.statusMsg = '';
    this.api
      .post<any>('/api/student/students/bulk-restore', {
        studentIds: [...this.selectedIds],
        reason: 'Bulk restore from directory trash',
        status: 'ACTIVE',
      })
      .subscribe({
        next: (res) => {
          this.bulkBusy = false;
          this.statusMsg = `Restored ${res?.restored ?? 0} of ${res?.requested ?? 0} students` +
            (res?.failed ? ` (${res.failed} failed)` : '') +
            '.';
          this.loadSummary();
          this.search(this.page.page);
        },
        error: (err) => {
          this.bulkBusy = false;
          this.error = err?.error?.message ?? 'Bulk restore failed';
        },
      });
  }

  exportCsv(): void {
    const qs = new URLSearchParams();
    const filters = this.filterParams();
    for (const [k, v] of Object.entries(filters)) {
      if (v !== null && v !== undefined && v !== '') {
        qs.set(k, String(v));
      }
    }
    this.api.getBlob(`/api/student/directory/export.csv?${qs.toString()}`).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'student-directory.csv';
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (err) => (this.error = err?.error?.message ?? 'Export failed'),
    });
  }

  exportUdise(): void {
    const qs = new URLSearchParams();
    const filters = this.filterParams();
    for (const [k, v] of Object.entries(filters)) {
      if (v !== null && v !== undefined && v !== '') {
        qs.set(k, String(v));
      }
    }
    this.api.getBlob(`/api/student/directory/export-udise.csv?${qs.toString()}`).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'udise-students.csv';
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (err) => (this.error = err?.error?.message ?? 'UDISE+ export failed'),
    });
  }

  exportExcel(): void {
    const qs = new URLSearchParams();
    const filters = this.filterParams();
    for (const [k, v] of Object.entries(filters)) {
      if (v !== null && v !== undefined && v !== '') {
        qs.set(k, String(v));
      }
    }
    qs.set('format', 'EXCEL');
    this.api.get<any>(`/api/student/directory/export?${qs.toString()}`).subscribe({
      next: (res) => {
        const b64 = String(res?.contentBase64 || '');
        if (!b64) {
          this.error = 'Excel export returned empty content';
          return;
        }
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], {
          type: res.contentType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = res.fileName || 'student-directory.xlsx';
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (err) => (this.error = err?.error?.message ?? 'Excel export failed'),
    });
  }

  displayName(row: any): string {
    return this.firstNonBlank(row?.fullName, row?.studentName, row?.admissionNo, '—');
  }

  cell(row: any, key: string): string {
    if (this.isNameKey(key)) {
      return this.displayName(row);
    }
    if (key === 'mobile') {
      return this.formatMobile(row?.mobile);
    }
    if (key === 'classSection') {
      return this.formatClass(row?.classSection);
    }
    const v = row?.[key];
    if (v === true) return 'Yes';
    if (v === false) return 'No';
    return v == null || v === '' ? '—' : String(v);
  }

  statusClass(status: unknown): string {
    const s = String(status || '')
      .trim()
      .toUpperCase();
    if (s === 'ACTIVE') return 'badge badge-active';
    if (s === 'TRANSFERRED' || s === 'TC_ISSUED') return 'badge badge-tc';
    if (s === 'INACTIVE' || s === 'DROPOUT' || s === 'DELETED') return 'badge badge-muted';
    if (s === 'ALUMNI') return 'badge badge-alumni';
    return 'badge';
  }

  isNameKey(key: string): boolean {
    return key === 'fullName' || key === 'studentName';
  }

  private formatMobile(raw: unknown): string {
    if (raw == null || String(raw).trim() === '') return '—';
    const digits = String(raw).replace(/\D/g, '');
    if (digits.length === 10) return digits;
    if (digits.length > 10) {
      // Smoke imports sometimes concatenate stamps; show last 10 when plausible.
      return digits.slice(-10);
    }
    return String(raw);
  }

  private formatClass(raw: unknown): string {
    const s = raw == null ? '' : String(raw).trim();
    if (!s) return '—';
    // Hide obvious smoke-test labels from class column readability.
    if (/^(ReportCard|Gradebook|Alert|Roster)-\d{10,}$/i.test(s)) {
      return '—';
    }
    return s;
  }

  private firstNonBlank(...vals: unknown[]): string {
    for (const v of vals) {
      if (v == null) continue;
      const s = String(v).trim();
      if (s && s !== '—') return s;
    }
    return '—';
  }

  private filterParams(): Record<string, string | boolean> {
    return {
      q: this.q,
      status: this.status,
      classSection: this.classSection,
      gender: this.gender,
      transport: this.transport ? 'true' : '',
      hostel: this.hostel ? 'true' : '',
      includeDeleted: this.trashMode ? 'true' : 'false',
    };
  }
}
