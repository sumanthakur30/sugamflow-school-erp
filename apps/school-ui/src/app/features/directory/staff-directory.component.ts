import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
} from '@angular/core';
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
} from 'rxjs';
import { ApiService, PageResult } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { TenantContextService } from '../../core/tenant-context.service';
import { ModuleBootstrapService } from '../../core/module-bootstrap.service';
import {
  AccountInviteService,
  RoleTemplate,
  StaffLoginInviteResponse,
} from '../../core/account-invite.service';
import { ListToolbarComponent } from '../../shared/list-toolbar/list-toolbar.component';
import { ListSortOption, pageMeta, sortRows } from '../../shared/list-toolbar/list-controls';
import {
  EffectiveListConfig,
  PAGE_STAFF_DIRECTORY,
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
import { HrWorkspaceComponent } from './hr-workspace.component';

@Component({
  selector: 'sf-staff-directory',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ListToolbarComponent,
    ListPersonalizeComponent,
    HrWorkspaceComponent,
  ],
  templateUrl: './staff-directory.component.html',
  styleUrls: [
    '../../shared/admin-page.scss',
    '../../shared/list-toolbar/list-toolbar.component.scss',
    '../../shared/list-toolbar/sortable-table.scss',
    './student-directory.component.scss',
    './staff-directory.component.scss',
  ],
})
export class StaffDirectoryComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthSessionService);
  private readonly accountInvite = inject(AccountInviteService);
  private readonly tenantContext = inject(TenantContextService);
  private readonly modules = inject(ModuleBootstrapService);
  private readonly listConfigApi = inject(ListConfigService);
  private readonly destroyRef = inject(DestroyRef);
  private campusReadySub?: Subscription;
  private listConfigSub?: Subscription;
  private readonly pageRequests$ = new Subject<number>();
  private readonly typedQuery$ = new Subject<string>();
  private lastSearchedQ = '';
  /** Shell Module › Slot crumbs come from sf-hr-workspace (PRE-HR). */
  listConfig: EffectiveListConfig | null = null;
  private listDefaultsFromConfig = false;
  private catalogColumns: CatalogListColumn[] = [];
  readonly pageKeyStaff = PAGE_STAFF_DIRECTORY;

  loading = true;
  searching = false;
  saving = false;
  error = '';
  statusMsg = '';
  featureEnabled = false;
  columns: Array<{ key: string; label: string; visible?: boolean }> = [];
  showStatusFilter = true;
  showDepartmentFilter = true;
  showDesignationFilter = true;
  showEmploymentTypeFilter = true;
  canExportList = true;
  canInviteAction = true;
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
  department = '';
  designation = '';
  employmentType = '';
  gender = '';
  staffGroup = '';
  joinedWithinDays: number | null = null;
  activeSummary: 'all' | 'active' | 'inactive' | 'teachers' | 'nonTeaching' | 'new' = 'all';
  showAdvancedFilters = false;
  sortBy = 'updatedAt';
  sortDir: 'ASC' | 'DESC' = 'DESC';
  readonly sortOptions: ListSortOption[] = [
    { key: 'updatedAt', label: 'Updated' },
    { key: 'fullName', label: 'Full Name' },
    { key: 'employeeNo', label: 'Employee No' },
    { key: 'department', label: 'Department' },
    { key: 'designation', label: 'Designation' },
    { key: 'employmentType', label: 'Employment Type' },
    { key: 'status', label: 'Status' },
    { key: 'mobile', label: 'Mobile' },
    { key: 'branchId', label: 'Branch' },
  ];
  readonly departmentOptions = [
    'Academics',
    'Administration',
    'Finance & Accounts',
    'Human Resources',
    'Information Technology',
    'Library',
    'Transport',
    'Hostel',
    'Operations',
    'Security',
    'Maintenance',
  ];
  readonly designationOptions = [
    'Teacher',
    'Senior Teacher',
    'Head of Department',
    'Academic Coordinator',
    'Principal',
    'Vice Principal',
    'Administrator',
    'Accountant',
    'HR Manager',
    'Receptionist',
    'Librarian',
    'Transport Manager',
    'Driver',
    'Hostel Warden',
    'Security Guard',
    'Office Staff',
    'IT Support',
    'Maintenance Staff',
  ];

  showCreate = false;
  showInvite = false;
  /** When set, the form edits an existing staff member instead of creating. */
  editingId: string | null = null;
  /** When set, the same form is shown read-only as the staff profile. */
  viewingId: string | null = null;
  deletingId: string | null = null;
  statusBusyId: string | null = null;
  openMenuId: string | null = null;
  openMenuRow: any = null;
  menuTop = 0;
  menuLeft = 0;
  pendingDelete: { id: string; name: string } | null = null;
  pendingCampus: { id: string; name: string } | null = null;
  campusOptions: Array<{ branchKey: string; name: string }> = [];
  campusesLoaded = false;
  targetBranchId = '';
  campusBusy = false;
  private menuAnchor: HTMLElement | null = null;
  private readonly onAnyScroll = (): void => {
    if (this.openMenuId && this.menuAnchor) {
      this.positionMenu(this.menuAnchor);
    }
  };

  @ViewChild('rowMenu') rowMenu?: ElementRef<HTMLElement>;
  @ViewChild('deleteDialog') deleteDialog?: ElementRef<HTMLElement>;
  draft: Record<string, unknown> = {
    fullName: '',
    mobile: '',
    email: '',
    department: '',
    designation: '',
    employmentType: 'Permanent',
    gender: '',
    joiningDate: '',
    status: 'ACTIVE',
  };
  /** UI display value for joining date in DD/MM/YYYY. */
  joiningDateDisplay = '';

  roleTemplates: RoleTemplate[] = [];
  roleTemplatesLoading = false;
  selectedTemplateCode = 'TEACHER';
  inviteDraft = {
    name: '',
    username: '',
    email: '',
    phone: '',
  };
  inviting = false;
  inviteResult: {
    setPasswordUrl: string;
    username: string;
    email: string;
    expiresAt: string;
    role: string;
  } | null = null;
  copyHint = '';

  get showForm(): boolean {
    return this.showCreate || !!this.editingId || !!this.viewingId;
  }

  get canInviteLogin(): boolean {
    if (!this.canInviteAction) {
      return false;
    }
    const role = (this.auth.getRole() || '').toUpperCase();
    return ['SHOP_OWNER', 'SUPER_ADMIN', 'ADMIN', 'PRINCIPAL'].includes(role);
  }

  get selectedTemplate(): RoleTemplate | null {
    return this.roleTemplates.find((t) => t.code === this.selectedTemplateCode) ?? null;
  }

  get pageTitle(): string {
    if (this.showInvite) return 'Invite staff login';
    if (this.viewingId) return 'Staff profile';
    if (this.editingId) return 'Edit staff member';
    if (this.showCreate) return 'Add staff member';
    return 'Staff';
  }

  get pageSubtitle(): string {
    if (this.showInvite) {
      return 'Create a login and send a set-password link to teachers, principals, and other staff.';
    }
    if (this.viewingId) return 'Review this employee’s details.';
    if (this.editingId) return 'Update employee details and save changes.';
    if (this.showCreate) return 'Create a teaching or non-teaching employee profile.';
    return 'Manage teaching and non-teaching employees from one directory.';
  }

  idCardBusyId: string | null = null;

  get canManageCertificates(): boolean {
    return this.auth.hasPermission('MANAGE_CERTIFICATES');
  }

  ngOnInit(): void {
    const status = (this.route.snapshot.queryParamMap.get('status') || '').trim();
    if (status) {
      this.status = status.toUpperCase();
      if (this.status === 'INACTIVE') {
        this.activeSummary = 'inactive';
      } else if (this.status === 'ACTIVE') {
        this.activeSummary = 'active';
      }
    }
    const staffGroup = (this.route.snapshot.queryParamMap.get('staffGroup') || '').trim().toUpperCase();
    if (staffGroup === 'TEACHER') {
      this.staffGroup = 'TEACHER';
      this.activeSummary = 'teachers';
    } else if (staffGroup === 'NON_TEACHING') {
      this.staffGroup = 'NON_TEACHING';
      this.activeSummary = 'nonTeaching';
    }
    const path = this.router.url.split('?')[0];
    this.showCreate = path.endsWith('/staff-directory/add');
    this.showInvite = path.endsWith('/staff-directory/invite');
    this.resetDraft();
    const navState = history.state as {
      createdEmployee?: string;
      invitePrefill?: { name?: string; username?: string; email?: string; phone?: string };
      templateCode?: string;
    } | null;
    const createdEmployee = navState?.createdEmployee;
    if (createdEmployee && !this.showCreate && !this.showInvite) {
      this.statusMsg = `Staff member ${createdEmployee} created successfully`;
    }
    if (this.showInvite) {
      if (navState?.invitePrefill) {
        this.inviteDraft = {
          name: String(navState.invitePrefill.name || '').trim(),
          username: String(navState.invitePrefill.username || '').trim(),
          email: String(navState.invitePrefill.email || '').trim(),
          phone: String(navState.invitePrefill.phone || '').replace(/\D/g, ''),
        };
      }
      if (navState?.templateCode) {
        this.selectedTemplateCode = navState.templateCode;
      }
      this.loadRoleTemplates();
    }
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
    document.addEventListener('scroll', this.onAnyScroll, true);
  }

  ngOnDestroy(): void {
    this.campusReadySub?.unsubscribe();
    this.listConfigSub?.unsubscribe();
    document.removeEventListener('scroll', this.onAnyScroll, true);
    const menu = this.rowMenu?.nativeElement;
    if (menu?.parentElement === document.body) {
      menu.remove();
    }
    const backdrop = this.deleteDialog?.nativeElement.parentElement;
    if (backdrop?.parentElement === document.body) {
      backdrop.remove();
    }
  }

  reload(): void {
    this.loading = true;
    this.error = '';
    this.loadListConfig();
    const path = '/api/staff/directory/bootstrap';
    const apply = (boot: any) => {
      this.featureEnabled = !!boot.featureEnabled;
      this.catalogColumns = (boot.columns || []) as CatalogListColumn[];
      this.refreshListChrome();
      this.loading = false;
      if (this.featureEnabled && !this.showInvite) {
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
        this.error = ModuleBootstrapService.errorMessage(err, 'Staff directory bootstrap failed');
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
    this.listConfigSub = this.listConfigApi.effective(PAGE_STAFF_DIRECTORY).subscribe((cfg) => {
      this.listConfig = cfg;
      this.applyListToolbarDefaults(false);
      this.refreshListChrome();
    });
  }

  private refreshListChrome(): void {
    this.columns = mergeCatalogColumnsWithEffective(this.catalogColumns, this.listConfig);
    this.showStatusFilter = isListFilterVisible(this.listConfig, 'status');
    this.showDepartmentFilter = isListFilterVisible(this.listConfig, 'department');
    this.showDesignationFilter = isListFilterVisible(this.listConfig, 'designation');
    this.showEmploymentTypeFilter = isListFilterVisible(this.listConfig, 'employmentType');
    this.canExportList =
      this.listConfig?.permissions?.export !== false &&
      isListActionVisible(this.listConfig, 'export');
    this.canInviteAction = isListActionVisible(this.listConfig, 'invite');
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

  loadRoleTemplates(): void {
    this.roleTemplatesLoading = true;
    this.accountInvite.listSchoolRoleTemplates().subscribe({
      next: (templates) => {
        this.roleTemplates = (templates || [])
          .filter((t) => t.code !== 'OWNER')
          .sort((a, b) => a.sortOrder - b.sortOrder);
        if (!this.roleTemplates.length) {
          this.roleTemplates = this.accountInvite.localSchoolTemplates();
        }
        if (!this.roleTemplates.some((t) => t.code === this.selectedTemplateCode)) {
          this.selectedTemplateCode = this.roleTemplates[0]?.code ?? 'TEACHER';
        }
        this.roleTemplatesLoading = false;
      },
      error: () => {
        this.roleTemplates = this.accountInvite.localSchoolTemplates();
        this.selectedTemplateCode = this.roleTemplates[0]?.code ?? 'TEACHER';
        this.roleTemplatesLoading = false;
      },
    });
  }

  loadSummary(): void {
    this.api.get<any>('/api/staff/directory/summary').subscribe({
      next: (s) => (this.summary = s || {}),
      error: () => (this.summary = {}),
    });
  }

  get showingFrom(): number {
    return pageMeta(this.page.page, this.page.size || 50, this.page.totalElements || 0).from;
  }

  get showingTo(): number {
    return pageMeta(this.page.page, this.page.size || 50, this.page.totalElements || 0).to;
  }

  get clearEnabled(): boolean {
    return (
      !!this.q.trim() ||
      !!this.status ||
      !!this.department.trim() ||
      !!this.designation.trim() ||
      !!this.employmentType ||
      !!this.gender ||
      !!this.staffGroup ||
      this.joinedWithinDays != null ||
      this.activeSummary !== 'all' ||
      this.sortBy !== 'updatedAt' ||
      this.sortDir !== 'DESC' ||
      this.page.size !== 50
    );
  }

  /** Typing in the search box: debounced, skips repeats, then runs the normal search. */
  onQueryTyped(value: string): void {
    this.typedQuery$.next(value);
  }

  search(page = 0): void {
    this.closeRowMenu(false);
    this.pageRequests$.next(page);
  }

  private runSearch(page: number) {
    this.searching = true;
    this.error = '';
    this.lastSearchedQ = this.q.trim();
    return this.api
      .getPage<any>('/api/staff/directory/staff', page, this.page.size || 50, this.filterParams())
      .pipe(
        map((p) => {
          this.page = {
            ...p,
            items: sortRows(p.items || [], this.sortBy, this.sortDir, (row, key) => {
              if (key === 'fullName') return row.fullName || row.name;
              return row?.[key];
            }),
          };
          return p;
        }),
        catchError((err) => {
          this.error = err?.error?.message ?? 'Search failed';
          return EMPTY;
        }),
        finalize(() => {
          this.searching = false;
        }),
      );
  }

  onPageSize(size: number): void {
    this.page = { ...this.page, size };
    this.search(0);
  }

  clearFilters(): void {
    this.q = '';
    this.status = '';
    this.department = '';
    this.designation = '';
    this.employmentType = '';
    this.gender = '';
    this.staffGroup = '';
    this.joinedWithinDays = null;
    this.activeSummary = 'all';
    this.applyListToolbarDefaults(true);
    this.search(0);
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
    this.search(0);
  }

  applySummaryFilter(kind: 'all' | 'active' | 'inactive' | 'teachers' | 'nonTeaching' | 'new'): void {
    this.q = '';
    this.department = '';
    this.designation = '';
    this.employmentType = '';
    this.gender = '';
    this.activeSummary = kind;
    this.staffGroup = '';
    this.joinedWithinDays = null;
    if (kind === 'active') {
      this.status = 'ACTIVE';
    } else if (kind === 'inactive') {
      this.status = 'INACTIVE';
    } else if (kind === 'teachers') {
      this.status = '';
      this.staffGroup = 'TEACHER';
    } else if (kind === 'nonTeaching') {
      this.status = '';
      this.staffGroup = 'NON_TEACHING';
    } else if (kind === 'new') {
      this.status = '';
      this.joinedWithinDays = 30;
    } else {
      this.status = '';
    }
    this.search(0);
  }

  isSortableColumn(key: string): boolean {
    return this.sortOptions.some((option) => option.key === key);
  }

  sortByColumn(key: string): void {
    if (!this.isSortableColumn(key)) {
      return;
    }
    if (this.sortBy === key) {
      this.sortDir = this.sortDir === 'ASC' ? 'DESC' : 'ASC';
    } else {
      this.sortBy = key;
      this.sortDir = 'ASC';
    }
    this.search(0);
  }

  sortIndicator(key: string): string {
    if (this.sortBy !== key) {
      return '↕';
    }
    return this.sortDir === 'ASC' ? '↑' : '↓';
  }

  createStaff(): void {
    this.saveStaff();
  }

  saveStaff(): void {
    const fullName = String(this.draft['fullName'] || '').trim();
    const department = String(this.draft['department'] || '').trim();
    const designation = String(this.draft['designation'] || '').trim();
    if (!fullName || !department || !designation) {
      this.error = 'Full name, department, and designation are required';
      return;
    }
    const mobile = String(this.draft['mobile'] || '').replace(/\D/g, '');
    if (mobile && mobile.length !== 10) {
      this.error = 'Mobile number must be 10 digits';
      return;
    }
    const email = String(this.draft['email'] || '').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.error = 'Enter a valid email address';
      return;
    }
    const joiningIso = this.parseJoiningDateToIso(this.joiningDateDisplay);
    if (this.joiningDateDisplay.trim() && !joiningIso) {
      this.error = 'Joining date must be in DD/MM/YYYY format';
      return;
    }
    this.draft['mobile'] = mobile;
    this.draft['email'] = email;
    this.draft['joiningDate'] = joiningIso || '';

    this.saving = true;
    this.error = '';
    this.statusMsg = '';

    const body = {
      answers: this.draft,
      status: String(this.draft['status'] || 'ACTIVE'),
    };

    if (this.editingId) {
      this.api.put<any>(`/api/staff/staff/${this.editingId}`, body).subscribe({
        next: (updated) => {
          this.saving = false;
          this.editingId = null;
          this.resetDraft();
          this.statusMsg = `Updated ${updated.employeeNo || updated.id || 'staff member'}`;
          this.loadSummary();
          this.search(this.page.page);
        },
        error: (err) => {
          this.saving = false;
          this.error = err?.error?.message ?? 'Update failed';
        },
      });
      return;
    }

    this.api.post<any>('/api/staff/staff', body).subscribe({
      next: (created) => {
        this.saving = false;
        this.resetDraft();
        void this.router.navigate(['/admin/staff-directory'], {
          state: { createdEmployee: created.employeeNo || created.id },
        });
      },
      error: (err) => {
        this.saving = false;
        this.error = err?.error?.message ?? 'Create failed';
      },
    });
  }

  sendLoginInvite(): void {
    const name = this.inviteDraft.name.trim();
    const username = this.inviteDraft.username.trim();
    const email = this.inviteDraft.email.trim();
    const phone = this.inviteDraft.phone.replace(/\D/g, '');
    const template = this.selectedTemplate;

    if (!name || !username || !email) {
      this.error = 'Name, username, and email are required for a login invite';
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.error = 'Enter a valid email address';
      return;
    }
    if (phone && phone.length !== 10) {
      this.error = 'Mobile number must be 10 digits';
      return;
    }
    if (!template) {
      this.error = 'Select a staff role template';
      return;
    }

    this.inviting = true;
    this.error = '';
    this.statusMsg = '';
    this.inviteResult = null;

    this.accountInvite
      .inviteStaff({
        name,
        username,
        email,
        phone,
        // account-service MemberInviteRequest requires @NotBlank address
        address: 'Campus',
        role: template.authRole || 'SHOP_EMPLOYEE',
        templateCode: template.code,
        businessType: 'SCHOOL',
      })
      .subscribe({
        next: (res) => this.onInviteSuccess(res),
        error: (err) => {
          this.inviting = false;
          this.error =
            err?.error?.message ??
            err?.message ??
            'Invite failed. School owners can invite staff; ensure you are signed in as owner.';
        },
      });
  }

  startInviteFromRow(row: any): void {
    this.closeRowMenu(false);
    if (!this.canInviteLogin) {
      return;
    }
    const designation = String(row?.designation || '').toLowerCase();
    let templateCode = 'TEACHER';
    if (designation.includes('principal')) {
      templateCode = 'PRINCIPAL';
    } else if (designation.includes('account')) {
      templateCode = 'ACCOUNTANT';
    } else if (designation.includes('reception')) {
      templateCode = 'RECEPTION';
    } else if (designation.includes('class')) {
      templateCode = 'CLASS_TEACHER';
    } else if (designation.includes('teacher')) {
      templateCode = 'TEACHER';
    }
    void this.router.navigate(['/admin/staff-directory/invite'], {
      state: {
        invitePrefill: {
          name: String(row?.fullName || row?.name || '').trim(),
          username: '',
          email: String(row?.email || '').trim(),
          phone: String(row?.mobile || '').replace(/\D/g, ''),
        },
        templateCode,
      },
    });
  }

  async copyInviteLink(): Promise<void> {
    const url = this.inviteResult?.setPasswordUrl;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      this.copyHint = 'Copied set-password link';
      window.setTimeout(() => (this.copyHint = ''), 2500);
    } catch {
      this.copyHint = 'Copy failed — select the link and copy manually';
    }
  }

  startEdit(row: any): void {
    this.loadStaffRecord(row, 'edit');
  }

  viewStaff(row: any): void {
    this.loadStaffRecord(row, 'view');
  }

  beginEditFromProfile(): void {
    if (!this.viewingId) return;
    this.editingId = this.viewingId;
    this.viewingId = null;
  }

  staffLabel(row: any): string {
    return String(row?.fullName || row?.employeeNo || 'staff member');
  }

  isInactiveStaff(row: any): boolean {
    return String(row?.status || '').toUpperCase() === 'INACTIVE';
  }

  toggleRowMenu(event: Event, row: any): void {
    event.stopPropagation();
    const id = String(row?.id || '').trim();
    const button = event.currentTarget as HTMLElement | null;
    if (!id || !button) return;
    if (this.openMenuId === id) {
      this.closeRowMenu(true);
      return;
    }
    this.openRowMenu(button, row);
  }

  onRowMenuButtonKeydown(event: KeyboardEvent, row: any): void {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    event.stopPropagation();
    const id = String(row?.id || '').trim();
    const button = event.currentTarget as HTMLElement | null;
    if (!id || !button) return;
    if (this.openMenuId !== id) {
      this.openRowMenu(button, row);
    }
    const focusLast = event.key === 'ArrowUp';
    window.setTimeout(() => this.focusMenuItem(focusLast ? -1 : 0));
  }

  onMenuKeydown(event: KeyboardEvent): void {
    const items = this.menuItems();
    if (!items.length) return;
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(current + 1 + items.length) % items.length].focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(current - 1 + items.length) % items.length].focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0].focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1].focus();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      this.closeRowMenu(true);
    }
  }

  onDeleteKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab' || !this.deleteDialog) return;
    const buttons = Array.from(this.deleteDialog.nativeElement.querySelectorAll<HTMLButtonElement>('button'));
    if (buttons.length < 2) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  askDelete(row: any): void {
    const id = String(row?.id || '').trim();
    if (!id) return;
    this.closeRowMenu(false);
    this.pendingDelete = { id, name: this.staffLabel(row) };
    window.setTimeout(() => {
      const dialog = this.deleteDialog?.nativeElement;
      const backdrop = dialog?.parentElement;
      if (backdrop && backdrop.parentElement !== document.body) {
        document.body.appendChild(backdrop);
      }
      dialog?.querySelector<HTMLButtonElement>('[data-cancel]')?.focus();
    });
  }

  startCampusTransfer(row: any): void {
    this.closeRowMenu(false);
    this.pendingCampus = { id: row.id, name: this.staffLabel(row) };
    this.targetBranchId = '';
    this.campusBusy = false;
    this.campusesLoaded = false;
    this.campusOptions = [];
    const current = String(row.branchId || this.auth.getBranchId() || '');
    this.api.get<any>('/api/config/branches/bootstrap').subscribe({
      next: (boot) => {
        this.campusOptions = (boot?.branches ?? [])
          .map((b: any) => ({
            branchKey: String(b.branchKey || ''),
            name: String(b.name || b.branchKey || ''),
          }))
          .filter((b: { branchKey: string }) => b.branchKey && b.branchKey !== current);
        this.targetBranchId = this.campusOptions[0]?.branchKey || '';
        this.campusesLoaded = true;
      },
      error: () => {
        this.campusesLoaded = true;
      },
    });
  }

  cancelCampusTransfer(): void {
    this.pendingCampus = null;
    this.campusBusy = false;
  }

  confirmCampusTransfer(): void {
    if (!this.pendingCampus || !this.targetBranchId) return;
    this.campusBusy = true;
    this.error = '';
    this.api
      .post(`/api/staff/staff/${this.pendingCampus.id}/campus-transfer`, {
        targetBranchId: this.targetBranchId,
      })
      .subscribe({
        next: () => {
          this.pendingCampus = null;
          this.campusBusy = false;
          this.search(this.page.page);
        },
        error: (err) => {
          this.campusBusy = false;
          this.error = err?.error?.message ?? 'Could not move this staff member';
        },
      });
  }

  cancelDelete(): void {
    this.pendingDelete = null;
    this.menuAnchor?.focus();
  }

  confirmDelete(): void {
    if (!this.pendingDelete || this.deletingId) return;
    const { id, name } = this.pendingDelete;
    this.pendingDelete = null;
    this.deleteStaffById(id, name);
  }

  /** IC-5: issue staff CR80 ID card on the shared certificate spine. */
  issueIdCard(row: any): void {
    const id = String(row?.id || '').trim();
    if (!id || this.idCardBusyId || !this.canManageCertificates) return;
    this.closeRowMenu(false);
    const name = this.staffLabel(row);
    this.idCardBusyId = id;
    this.error = '';
    this.statusMsg = '';
    this.api
      .post<any>(`/api/student/staff/${id}/documents`, {
        type: 'ID_CARD',
        templateKey: 'staff_id_card',
      })
      .subscribe({
        next: (doc) => {
          this.idCardBusyId = null;
          this.statusMsg = `Issued ID card ${doc?.referenceNo || ''} for ${name}`.trim();
          if (doc?.id) {
            this.api.getBlob(`/api/student/documents/${doc.id}/pdf`).subscribe({
              next: (blob) => {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = doc.fileName || `staff-id-${doc.referenceNo || doc.id}.pdf`;
                a.click();
                URL.revokeObjectURL(url);
              },
              error: () => {
                /* issue succeeded; download optional */
              },
            });
          }
        },
        error: (err) => {
          this.idCardBusyId = null;
          this.error = err?.error?.message ?? 'Could not issue staff ID card';
        },
      });
  }

  toggleStaffStatus(row: any): void {
    const id = String(row?.id || '').trim();
    if (!id || this.saving || this.statusBusyId) return;
    this.closeRowMenu(false);
    const next = this.isInactiveStaff(row) ? 'ACTIVE' : 'INACTIVE';
    const name = this.staffLabel(row);
    this.statusBusyId = id;
    this.error = '';
    this.statusMsg = '';
    this.api.put<any>(`/api/staff/staff/${id}`, { status: next }).subscribe({
      next: () => {
        this.statusBusyId = null;
        this.statusMsg = next === 'ACTIVE' ? `Activated ${name}` : `Deactivated ${name}`;
        this.loadSummary();
        this.search(this.page.page);
      },
      error: (err) => {
        this.statusBusyId = null;
        this.error = err?.error?.message ?? 'Could not update staff status';
      },
    });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.openMenuId) return;
    const target = event.target as Node | null;
    if (target && this.rowMenu?.nativeElement.contains(target)) return;
    if (target && this.menuAnchor?.contains(target)) return;
    this.closeRowMenu(false);
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return;
    if (this.pendingDelete) {
      event.preventDefault();
      this.cancelDelete();
      return;
    }
    if (this.openMenuId) {
      event.preventDefault();
      this.closeRowMenu(true);
    }
  }

  @HostListener('window:resize')
  onViewportResize(): void {
    if (this.openMenuId && this.menuAnchor) {
      this.positionMenu(this.menuAnchor);
    }
  }

  private openRowMenu(button: HTMLElement, row: any): void {
    const id = String(row?.id || '').trim();
    if (!id) return;
    this.menuAnchor = button;
    this.openMenuRow = row;
    this.openMenuId = id;
    this.positionMenu(button);
    window.setTimeout(() => {
      if (this.openMenuId !== id) return;
      const menu = this.rowMenu?.nativeElement;
      if (menu && menu.parentElement !== document.body) {
        document.body.appendChild(menu);
      }
      this.positionMenu(button);
      this.focusMenuItem(0);
    });
  }

  private closeRowMenu(restoreFocus: boolean): void {
    const anchor = this.menuAnchor;
    this.openMenuId = null;
    this.openMenuRow = null;
    if (restoreFocus) {
      anchor?.focus();
    }
  }

  private positionMenu(button: HTMLElement): void {
    const rect = button.getBoundingClientRect();
    if (!this.isButtonVisible(button, rect)) {
      this.closeRowMenu(false);
      return;
    }
    const menu = this.rowMenu?.nativeElement;
    const width = menu?.offsetWidth || 220;
    const height = menu?.offsetHeight || (this.canInviteLogin ? 228 : 188);
    let left = rect.right - width;
    if (left < 8) left = 8;
    if (left + width > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - width - 8);
    }
    let top = rect.bottom + 4;
    if (top + height > window.innerHeight - 8) {
      top = Math.max(8, rect.top - height - 4);
    }
    this.menuTop = top;
    this.menuLeft = left;
  }

  private isButtonVisible(button: HTMLElement, rect: DOMRect): boolean {
    if (rect.bottom <= 0 || rect.top >= window.innerHeight || rect.right <= 0 || rect.left >= window.innerWidth) {
      return false;
    }
    let parent = button.parentElement;
    while (parent) {
      const style = getComputedStyle(parent);
      const overflow = `${style.overflow}${style.overflowX}${style.overflowY}`;
      if (/(auto|scroll|hidden|clip)/.test(overflow)) {
        const box = parent.getBoundingClientRect();
        if (rect.bottom <= box.top || rect.top >= box.bottom || rect.right <= box.left || rect.left >= box.right) {
          return false;
        }
      }
      parent = parent.parentElement;
    }
    return true;
  }

  private focusMenuItem(index: number): void {
    const items = this.menuItems();
    if (!items.length) return;
    const next = index < 0 ? items.length - 1 : Math.min(index, items.length - 1);
    items[next].focus();
  }

  private menuItems(): HTMLButtonElement[] {
    const root = this.rowMenu?.nativeElement;
    if (!root) return [];
    return Array.from(root.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'));
  }

  private loadStaffRecord(row: any, mode: 'edit' | 'view'): void {
    this.closeRowMenu(false);
    const id = String(row?.id || '').trim();
    if (!id) return;
    this.error = '';
    this.statusMsg = '';
    this.saving = true;
    this.api.get<any>(`/api/staff/staff/${id}`).subscribe({
      next: (staff) => {
        this.saving = false;
        this.showCreate = false;
        this.showInvite = false;
        this.editingId = mode === 'edit' ? id : null;
        this.viewingId = mode === 'view' ? id : null;
        const answers = (staff?.answers || {}) as Record<string, unknown>;
        const joiningIso =
          this.parseJoiningDateToIso(String(answers['joiningDate'] || '')) ||
          String(answers['joiningDate'] || staff?.joiningDate || '').trim();
        this.draft = {
          fullName: answers['fullName'] ?? staff?.fullName ?? '',
          mobile: answers['mobile'] ?? staff?.mobile ?? '',
          email: answers['email'] ?? staff?.email ?? '',
          department: answers['department'] ?? staff?.department ?? '',
          designation: answers['designation'] ?? staff?.designation ?? '',
          employmentType: answers['employmentType'] ?? staff?.employmentType ?? 'Permanent',
          gender: answers['gender'] ?? staff?.gender ?? '',
          joiningDate: joiningIso,
          status: staff?.status || answers['status'] || 'ACTIVE',
          employeeNo: staff?.employeeNo || answers['employeeNo'] || '',
        };
        this.joiningDateDisplay = joiningIso.includes('-')
          ? this.formatIsoToDisplay(joiningIso)
          : this.formatIsoToDisplay(this.parseJoiningDateToIso(joiningIso) || '');
        if (!this.joiningDateDisplay && joiningIso) {
          this.joiningDateDisplay = String(joiningIso);
        }
      },
      error: (err) => {
        this.saving = false;
        this.error = err?.error?.message ?? 'Could not load staff member';
      },
    });
  }

  private deleteStaffById(id: string, name: string): void {
    this.deletingId = id;
    this.error = '';
    this.statusMsg = '';
    this.api.delete<any>(`/api/staff/staff/${id}`).subscribe({
      next: () => {
        this.deletingId = null;
        if (this.editingId === id || this.viewingId === id) {
          this.editingId = null;
          this.viewingId = null;
          this.resetDraft();
        }
        this.statusMsg = `Deleted ${name}`;
        this.loadSummary();
        this.search(this.page.page);
      },
      error: (err) => {
        this.deletingId = null;
        this.error = err?.error?.message ?? 'Delete failed';
      },
    });
  }

  normalizeJoiningDateDisplay(): void {
    const iso = this.parseJoiningDateToIso(this.joiningDateDisplay);
    if (iso) {
      this.joiningDateDisplay = this.formatIsoToDisplay(iso);
      this.draft['joiningDate'] = iso;
    }
  }

  /** Opens the native calendar; the visible field stays in DD/MM/YYYY. */
  openJoiningCalendar(picker: HTMLInputElement): void {
    picker.value = this.parseJoiningDateToIso(this.joiningDateDisplay) || this.localDateIso(new Date());
    if (typeof picker.showPicker === 'function') {
      picker.showPicker();
    } else {
      picker.focus();
      picker.click();
    }
  }

  onJoiningCalendarPicked(iso: string): void {
    if (!iso) return;
    this.draft['joiningDate'] = iso;
    this.joiningDateDisplay = this.formatIsoToDisplay(iso);
  }

  cancelCreate(): void {
    this.editingId = null;
    this.viewingId = null;
    this.showInvite = false;
    this.inviteResult = null;
    this.resetDraft();
    this.resetInviteDraft();
    if (this.showCreate || this.router.url.includes('/staff-directory/invite')) {
      void this.router.navigate(['/admin/staff-directory']);
      return;
    }
    this.error = '';
  }

  exportCsv(): void {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(this.filterParams())) {
      if (v !== null && v !== undefined && v !== '') {
        qs.set(k, String(v));
      }
    }
    this.api.getBlob(`/api/staff/directory/export.csv?${qs.toString()}`).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'staff-directory.csv';
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (err) => (this.error = err?.error?.message ?? 'Export failed'),
    });
  }

  cell(row: any, key: string): string {
    const v = row?.[key];
    return v == null || v === '' ? '—' : String(v);
  }

  private onInviteSuccess(res: StaffLoginInviteResponse): void {
    this.inviting = false;
    this.inviteResult = {
      setPasswordUrl: this.accountInvite.buildSetPasswordUrl(res.token),
      username: res.username,
      email: res.email,
      expiresAt: res.inviteExpiresAt,
      role: res.role,
    };
    this.statusMsg = `Invite ready for ${res.email}. Copy the set-password link and send it to the staff member.`;
  }

  private filterParams(): Record<string, string> {
    const params: Record<string, string> = {
      q: this.q,
      status: this.status,
      department: this.department,
      designation: this.designation,
      employmentType: this.employmentType,
      gender: this.gender,
    };
    if (this.staffGroup) {
      params['staffGroup'] = this.staffGroup;
    }
    if (this.joinedWithinDays != null) {
      params['joinedWithinDays'] = String(this.joinedWithinDays);
    }
    return params;
  }

  private resetDraft(): void {
    const todayIso = this.localDateIso(new Date());
    this.draft = {
      fullName: '',
      mobile: '',
      email: '',
      department: '',
      designation: '',
      employmentType: 'Permanent',
      gender: '',
      joiningDate: todayIso,
      status: 'ACTIVE',
    };
    this.joiningDateDisplay = this.formatIsoToDisplay(todayIso);
  }

  private resetInviteDraft(): void {
    this.inviteDraft = { name: '', username: '', email: '', phone: '' };
    this.selectedTemplateCode = 'TEACHER';
  }

  private localDateIso(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private formatIsoToDisplay(iso: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
    if (!m) return '';
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  /** Accepts DD/MM/YYYY or DD-MM-YYYY and returns yyyy-mm-dd, or '' if invalid. */
  private parseJoiningDateToIso(raw: string): string {
    const s = String(raw || '').trim();
    if (!s) return '';
    const m = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(s);
    if (!m) return '';
    const dd = Number(m[1]);
    const mm = Number(m[2]);
    const yyyy = Number(m[3]);
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31 || yyyy < 1900 || yyyy > 2100) {
      return '';
    }
    const dt = new Date(yyyy, mm - 1, dd);
    if (dt.getFullYear() !== yyyy || dt.getMonth() !== mm - 1 || dt.getDate() !== dd) {
      return '';
    }
    return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  }
}
