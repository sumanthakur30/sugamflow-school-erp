import { Component, HostListener, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { DialogService } from '../../shared/ui/dialog.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService, PageResult } from '../../core/api.service';
import { TenantContextService } from '../../core/tenant-context.service';
import { ModuleBootstrapService } from '../../core/module-bootstrap.service';
import { TerminologyService } from '../../core/terminology.service';
import { TermPipe } from '../../shared/terminology/term.pipe';
import { ListToolbarComponent } from '../../shared/list-toolbar/list-toolbar.component';
import { ListPagerComponent } from '../../shared/list-toolbar/list-pager.component';
import {
  DynamicAnswers,
  DynamicFormComponent,
  DynamicFormDefinition,
  DynamicFormValue,
  mergeAnswers,
  flattenFields,
} from '../../shared/dynamic-form';
import { isClassAppliedKey } from '../admission/admission-dynamic-form.util';
import {
  gradeChoicesFromAcademic,
  sectionLetterChoicesFromAcademic,
} from '../../shared/academic/academic-class-choices';
import { AddStudentPanelComponent, StudentCreated } from './add-student-panel.component';
import { StudentsWorkspaceComponent } from './students-workspace.component';
import {
  studentDynamicFormsEnabled,
  toStudentEditRuntimeDefinition,
} from './student-dynamic-form.util';
import {
  ListSortOption,
  ListStatusOption,
  headerSortIndicator,
  nextHeaderSort,
  pageMeta,
  sortRows,
} from '../../shared/list-toolbar/list-controls';
import { parseListViewParams } from '../../shared/list-toolbar/list-view-route';
import { documentVerifyHref } from '../id-cards/document-verify-href.util';
import {
  EffectiveListConfig,
  PAGE_STUDENTS_MASTER,
} from '../../shared/list-toolbar/list-config.models';
import { ListConfigService } from '../../shared/list-toolbar/list-config.service';
import { resolveListToolbarDefaults } from '../../shared/list-toolbar/list-config-consumer.util';
import {
  ListPersonalizeApplyEvent,
  ListPersonalizeComponent,
} from '../../shared/list-toolbar/list-personalize.component';
import {
  EffectiveFormLayout,
  FORM_STUDENT_MASTER,
} from '../../shared/form-layout/form-layout-config.models';
import { FormLayoutConfigService } from '../../shared/form-layout/form-layout-config.service';
import { validateFullFormDefinition } from '../../shared/form-layout/form-layout-validation.util';
import {
  applyStudentMasterFormLayout,
  studentMasterHostChromeVisible,
} from './student-master-form-layout.util';

@Component({
  selector: 'sf-students',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ListToolbarComponent,
    ListPagerComponent,
    ListPersonalizeComponent,
    AddStudentPanelComponent,
    StudentsWorkspaceComponent,
    DynamicFormComponent,
    TermPipe,
  ],
  templateUrl: './students.component.html',
  styleUrls: [
    '../../shared/admin-page.scss',
    '../../shared/list-toolbar/list-toolbar.component.scss',
    '../../shared/list-toolbar/sortable-table.scss',
    './students.component.scss',
  ],
})
export class StudentsComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly dialog = inject(DialogService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tenantContext = inject(TenantContextService);
  private readonly modules = inject(ModuleBootstrapService);
  private readonly terminology = inject(TerminologyService);
  private readonly listConfigApi = inject(ListConfigService);
  private readonly formLayoutApi = inject(FormLayoutConfigService);
  private routeSub?: Subscription;
  private campusReadySub?: Subscription;
  private listConfigSub?: Subscription;
  private formLayoutSub?: Subscription;
  listConfig: EffectiveListConfig | null = null;
  /** Effective form-layout for Student Master edit (Phase 6); null when API unavailable. */
  formLayout: EffectiveFormLayout | null = null;
  /** Phase 7 USER prefs. */
  formLayoutCompact = false;
  preferredMasterSectionId: string | null = null;
  private listDefaultsFromConfig = false;
  readonly pageKeyStudentsMaster = PAGE_STUDENTS_MASTER;

  @ViewChild(DynamicFormComponent) editDynamicForm?: DynamicFormComponent;

  loading = true;
  error = '';
  statusMsg = '';
  featureEnabled = false;
  formKey = 'student_master';
  parentFormKey = 'parent_master';
  guardiansAnswerKey = 'guardians';
  parentFields: Array<{ key: string; label: string; type: string; mandatory: boolean }> = [];
  masterFields: Array<{
    key: string;
    label: string;
    type: string;
    mandatory: boolean;
    sectionId?: string;
  }> = [];
  formSections: Array<{ id: string; title: string }> = [];
  activeEditSectionId = '';
  students: any[] = [];
  selected: any = null;
  selectedId: string | null = null;
  guardianDraft: Record<string, unknown> = {};
  savingGuardians = false;

  editOpen = false;
  showAdd = false;
  editAnswers: Record<string, unknown> = {};
  /** SPM-3 engine answers (subset of editAnswers as DynamicAnswers). */
  editDynamicAnswers: DynamicAnswers = {};
  /** Pre-layout definition for D10 full-field validation. */
  editBaseDefinition: DynamicFormDefinition | null = null;
  editRuntimeDefinition: DynamicFormDefinition | null = null;
  readonly useDynamicForms = studentDynamicFormsEnabled();
  private bootstrapForm: unknown = null;
  editReason = '';
  savingProfile = false;
  readonly houseOptions = ['Red', 'Blue', 'Green', 'Yellow'];

  deleteOpen = false;
  deleteReason = '';
  restoreReason = '';
  statusDraft = '';
  busyAction = false;

  auditItems: any[] = [];
  auditLoading = false;
  showAudit = false;
  documents: any[] = [];
  documentsLoading = false;
  attachments: any[] = [];
  attachmentsLoading = false;
  uploadingAttachment = false;
  identity = {
    enableAadhaar: true,
    enablePen: true,
    enableApaar: true,
    enableSamagra: false,
    enableSchoolStudentId: true,
    maskAadhaar: true,
    enableStudentPhoto: true,
    enableGuardianPhoto: true,
    enableDocumentVault: true,
    maxPhotoKb: 512,
    maxDocumentKb: 2048,
  };
  /** Academic ladder only — no static 1–10 / A–C seed (TERM-6). */
  gradeChoices: string[] = [];
  sectionChoices: string[] = [];
  editClassGrade = '';
  editClassSection = '';
  readonly documentTypeOptions = [
    { value: 'BIRTH_CERTIFICATE', label: 'Birth Certificate' },
    { value: 'TRANSFER_CERTIFICATE', label: 'Transfer Certificate' },
    { value: 'PREVIOUS_MARKSHEET', label: 'Previous Marksheet' },
    { value: 'AADHAAR_COPY', label: 'Aadhaar Copy' },
    { value: 'INCOME_CERTIFICATE', label: 'Income Certificate' },
    { value: 'CASTE_CERTIFICATE', label: 'Caste Certificate' },
    { value: 'MEDICAL_CERTIFICATE', label: 'Medical Certificate' },
    { value: 'PASSPORT_PHOTO', label: 'Passport Photo' },
    { value: 'OTHER', label: 'Other' },
  ];
  readonly guardianPhotoSlots = [
    { type: 'FATHER_PHOTO', label: 'Father photo' },
    { type: 'MOTHER_PHOTO', label: 'Mother photo' },
    { type: 'GUARDIAN_PHOTO', label: 'Guardian photo' },
  ];
  private readonly photoAttachmentTypes = new Set([
    'STUDENT_PHOTO',
    'FATHER_PHOTO',
    'MOTHER_PHOTO',
    'GUARDIAN_PHOTO',
  ]);
  documentUploadType = 'BIRTH_CERTIFICATE';

  listQ = '';
  listStatus = '';
  sortBy = 'updatedAt';
  sortDir: 'ASC' | 'DESC' = 'DESC';
  pageIndex = 0;
  pageSize = 50;
  searching = false;
  page: PageResult<any> = {
    items: [],
    page: 0,
    size: 50,
    totalElements: 0,
    totalPages: 0,
    hasNext: false,
  };
  readonly sortOptions: ListSortOption[] = [
    { key: 'updatedAt', label: 'Updated' },
    { key: 'fullName', label: 'Student Name' },
    { key: 'admissionNo', label: 'Admission No' },
    { key: 'classApplied', label: 'Class' },
    { key: 'status', label: 'Status' },
  ];
  readonly statusOptions: ListStatusOption[] = [
    { value: 'ACTIVE', label: 'ACTIVE' },
    { value: 'TRANSFERRED', label: 'TRANSFERRED' },
    { value: 'INACTIVE', label: 'INACTIVE' },
  ];

  /** Preferred student answer keys for structured detail (order matters). */
  private readonly preferredAnswerKeys = [
    'fullName',
    'admissionNo',
    'rollNo',
    'classApplied',
    'house',
    'age',
    'gender',
    'dateOfBirth',
    'mobile',
    'email',
    'aadhaar',
    'penNumber',
    'apaarId',
    'samagraId',
    'schoolStudentId',
    'fatherName',
    'parentName',
    'address',
    'bloodGroup',
  ];

  /**
   * Extra profile fields shown in Edit even when the configured student form
   * only has a subset (e.g. form may omit fatherName while the profile displays it).
   */
  private readonly editableExtraKeys = [
    'gender',
    'fatherName',
    'parentName',
    'rollNo',
    'house',
    'category',
    'classSection',
    'dateOfBirth',
    'address',
    'bloodGroup',
    'aadhaar',
    'penNumber',
    'apaarId',
    'samagraId',
    'schoolStudentId',
  ];
  readonly genderOptions = ['Male', 'Female', 'Other'];
  readonly bloodGroupOptions = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  houseInvalid = false;

  ngOnInit(): void {
    this.routeSub = this.route.queryParamMap.subscribe((params) => this.syncFromRoute(params));
    this.campusReadySub = this.tenantContext.whenCampusReady().subscribe(() => {
      this.loadListConfig();
      this.loadFormLayout();
      this.reload();
      this.loadClassOptions();
    });
  }

  ngOnDestroy(): void {
    this.routeSub?.unsubscribe();
    this.campusReadySub?.unsubscribe();
    this.listConfigSub?.unsubscribe();
    this.formLayoutSub?.unsubscribe();
    this.revokePhotoUrls();
  }

  private loadListConfig(): void {
    this.listConfigSub?.unsubscribe();
    this.listConfigSub = this.listConfigApi.effective(PAGE_STUDENTS_MASTER).subscribe((cfg) => {
      this.listConfig = cfg;
      this.applyListToolbarDefaults(false);
    });
  }

  private loadFormLayout(): void {
    this.formLayoutSub?.unsubscribe();
    const key = this.formKey || FORM_STUDENT_MASTER;
    this.formLayoutSub = this.formLayoutApi.effective(key).subscribe((cfg) => {
      this.formLayout = cfg;
      this.formLayoutCompact = !!cfg?.compact;
      this.preferredMasterSectionId = cfg?.lastActiveTabKey || null;
      this.rebuildEditDefinition();
    });
  }

  onMasterActiveSectionChange(index: number): void {
    const section = this.editRuntimeDefinition?.sections?.[index];
    const key = section?.id || null;
    if (!key) return;
    this.preferredMasterSectionId = key;
    this.formLayoutApi.scheduleSaveUserPrefs(this.formKey || FORM_STUDENT_MASTER, {
      lastActiveTabKey: key,
    });
  }

  setFormLayoutCompact(value: boolean): void {
    this.formLayoutCompact = !!value;
    this.formLayoutApi.scheduleSaveUserPrefs(this.formKey || FORM_STUDENT_MASTER, {
      compact: this.formLayoutCompact,
    });
  }

  private applyListToolbarDefaults(force: boolean): void {
    if (!this.listConfig) {
      if (force) {
        this.sortBy = 'updatedAt';
        this.sortDir = 'DESC';
        this.pageSize = 50;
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
      pageSize: this.pageSize || 50,
    });
    this.sortBy = defaults.sortBy;
    this.sortDir = defaults.sortDir;
    this.pageSize = defaults.pageSize;
    this.listDefaultsFromConfig = true;
  }

  onPersonalizeApplied(ev: ListPersonalizeApplyEvent): void {
    if (ev.sortBy) this.sortBy = ev.sortBy;
    const dir = String(ev.sortDir || '').toUpperCase();
    if (dir === 'ASC' || dir === 'DESC') this.sortDir = dir;
    if (ev.pageSize && ev.pageSize > 0) this.pageSize = ev.pageSize;
    if (ev.source === 'reset') {
      this.loadListConfig();
      this.pageIndex = 0;
      this.loadStudents();
      return;
    }
    this.pageIndex = 0;
    this.loadStudents();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.busyAction || this.savingProfile || this.savingGuardians) return;
    if (this.deleteOpen) {
      this.deleteOpen = false;
      return;
    }
    if (this.editOpen) {
      this.cancelEdit();
      return;
    }
    if (this.selected) {
      this.closeDetail();
    }
  }

  private syncFromRoute(params: import('@angular/router').ParamMap): void {
    const { mode, id } = parseListViewParams(params);
    if (mode === 'detail' && id) {
      if (this.selectedId !== id || !this.selected) {
        this.loadDetail(id);
      }
      return;
    }
    this.showAdd = params.get('add') === '1';
    if (!this.showAdd) {
      void this.router.navigate(['/admin/student-directory'], { replaceUrl: true });
      return;
    }
    this.selected = null;
    this.selectedId = null;
    this.editOpen = false;
    this.deleteOpen = false;
    this.showAudit = false;
    this.resetGuardianDraft();
    this.statusMsg = '';
  }

  private loadDetail(id: string): void {
    this.selectedId = id;
    this.error = '';
    this.statusMsg = '';
    this.editOpen = false;
    this.deleteOpen = false;
    this.api.get<any>(`/api/student/students/${id}`).subscribe({
      next: (full) => {
        this.selected = full;
        this.selectedId = full?.id ?? id;
        this.statusDraft = String(full?.status || 'ACTIVE');
        this.resetGuardianDraft();
        this.loadDocuments();
        this.loadAttachments();
        this.refreshPhotoViews();
        if (this.showAudit) {
          this.loadAudit();
        }
      },
      error: (err) => (this.error = err?.error?.message ?? 'Failed to load student'),
    });
  }

  openAdd(): void {
    this.showAdd = true;
    this.statusMsg = '';
    this.error = '';
  }

  closeAdd(): void {
    this.showAdd = false;
    void this.router.navigate(['/admin/student-directory']);
  }

  onStudentCreated(row: StudentCreated): void {
    this.showAdd = false;
    const number = row.admissionNo ? ` Admission number ${row.admissionNo}.` : '';
    const notice = `Student saved.${number}${row.note || ''}`;
    void this.router.navigate(['/admin/student-directory'], { state: { notice } });
  }

  reload(): void {
    this.loading = true;
    this.error = '';
    const path = '/api/student/bootstrap';
    const apply = (boot: any) => {
      this.featureEnabled = !!boot.featureEnabled;
      this.formKey = boot.formKey;
      this.parentFormKey = boot.parentFormKey ?? 'parent_master';
      this.guardiansAnswerKey = boot.guardiansAnswerKey ?? 'guardians';
      this.parentFields = this.extractFields(boot.parentForm);
      this.bootstrapForm = boot.form;
      this.formSections = this.extractSections(boot.form);
      this.masterFields = this.extractFields(boot.form).filter(
        (f) => f.key !== this.guardiansAnswerKey && f.key !== 'guardians',
      );
      this.loadFormLayout();
      this.rebuildEditDefinition();
      const visible = this.visibleEditSections();
      this.activeEditSectionId = visible[0]?.id || '';
      if (boot.identity && typeof boot.identity === 'object') {
        this.identity = { ...this.identity, ...boot.identity };
      }
      this.resetGuardianDraft();
      this.loading = false;
      this.loadStudents();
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
        // Keep featureEnabled unchanged on transport errors so we don't imply FEATURE_STUDENT_MASTER is off.
        this.error = ModuleBootstrapService.errorMessage(err, 'Student bootstrap failed');
        if (ModuleBootstrapService.isFeatureDisabled(err)) {
          this.featureEnabled = false;
        } else {
          // Do NOT imply plan feature is off on workflow/form/network errors
          this.featureEnabled = true;
        }
      },
    });
  }

  loadStudents(): void {
    this.searching = true;
    this.api
      .getPage<any>('/api/student/students', this.pageIndex, this.pageSize, {
        q: this.listQ || undefined,
      })
      .subscribe({
        next: (p) => {
          let items = p.items || [];
          if (this.listQ?.trim()) {
            const q = this.listQ.trim().toLowerCase();
            items = items.filter((row) => {
              const name = String(row.answers?.fullName ?? '').toLowerCase();
              const admissionNo = String(row.admissionNo ?? '').toLowerCase();
              const status = String(row.status ?? '').toLowerCase();
              const klass = String(row.answers?.classApplied ?? '').toLowerCase();
              return (
                name.includes(q) ||
                admissionNo.includes(q) ||
                status.includes(q) ||
                klass.includes(q)
              );
            });
          }
          if (this.listStatus) {
            const st = this.listStatus.toUpperCase();
            items = items.filter((row) => String(row.status || '').toUpperCase() === st);
          }
          items = sortRows(items, this.sortBy, this.sortDir, (row, key) => {
            if (key === 'fullName') return row.answers?.fullName;
            if (key === 'classApplied') return row.answers?.classApplied;
            if (key === 'updatedAt') return row.updatedAt || row.createdAt;
            return row?.[key];
          });
          this.page = { ...p, items };
          this.students = items;
          this.searching = false;
        },
        error: (err) => {
          this.searching = false;
          this.error = err?.error?.message ?? 'Failed to load students';
        },
      });
  }

  get showingFrom(): number {
    return pageMeta(this.page.page, this.page.size || this.pageSize, this.page.totalElements || 0)
      .from;
  }

  get showingTo(): number {
    return pageMeta(this.page.page, this.page.size || this.pageSize, this.page.totalElements || 0)
      .to;
  }

  get listClearEnabled(): boolean {
    return (
      !!this.listQ ||
      !!this.listStatus ||
      this.sortBy !== 'updatedAt' ||
      this.sortDir !== 'DESC' ||
      this.pageSize !== 50
    );
  }

  clearListFilters(): void {
    this.listQ = '';
    this.listStatus = '';
    this.sortBy = 'updatedAt';
    this.sortDir = 'DESC';
    this.pageSize = 50;
    this.pageIndex = 0;
    this.loadStudents();
  }

  onPageChange(index: number): void {
    this.pageIndex = index;
    this.loadStudents();
  }

  isSortableColumn(key: string): boolean {
    return this.sortOptions.some((option) => option.key === key);
  }

  sortByColumn(key: string): void {
    if (!this.isSortableColumn(key)) {
      return;
    }
    const next = nextHeaderSort(this.sortBy, this.sortDir, key);
    this.sortBy = next.sortBy;
    this.sortDir = next.sortDir;
    this.pageIndex = 0;
    this.loadStudents();
  }

  sortIndicator(key: string): string {
    return headerSortIndicator(this.sortBy, this.sortDir, key);
  }

  select(row: any): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { id: row.id },
    });
  }

  closeDetail(): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  guardians(): any[] {
    const fromDto = this.selected?.guardians;
    if (Array.isArray(fromDto)) {
      return fromDto;
    }
    const fromAnswers = this.selected?.answers?.[this.guardiansAnswerKey];
    return Array.isArray(fromAnswers) ? fromAnswers : [];
  }

  /** Structured student fields for the detail page (skips guardian blob). */
  studentFields(): Array<{ key: string; label: string; value: string }> {
    const answers = this.selected?.answers ?? {};
    // Skip hero duplicates + class part keys that only clutter the grid.
    const skip = new Set([
      this.guardiansAnswerKey,
      'guardians',
      'classGrade',
      'sectionLetter',
      'fullName',
      'admissionNo',
      'classApplied',
      'classSection',
      'house',
    ]);
    const out: Array<{ key: string; label: string; value: string }> = [];
    const seen = new Set<string>();

    const push = (key: string) => {
      if (seen.has(key) || skip.has(key)) return;
      const raw = answers[key];
      if (raw == null || typeof raw === 'object') return;
      const value =
        key === 'classApplied'
          ? this.formatGrade(raw)
          : key === 'classSection'
            ? this.formatClass(raw)
            : key === 'aadhaar' || key === 'aadhaarNumber'
              ? this.displayAadhaar(raw)
              : this.formatAnswerValue(raw);
      if (value === '—') return;
      seen.add(key);
      out.push({ key, label: this.prettyLabel(key), value });
    };

    for (const key of this.preferredAnswerKeys) {
      push(key);
    }
    for (const key of Object.keys(answers)) {
      push(key);
    }

    // Surface names from linked guardians when flat profile fields are empty.
    if (!seen.has('fatherName')) {
      const father = this.guardianNameByRelation('father', 'dad', 'papa');
      if (father) {
        seen.add('fatherName');
        out.push({ key: 'fatherName', label: this.prettyLabel('fatherName'), value: father });
      }
    }
    if (!seen.has('parentName')) {
      const parent =
        this.primaryGuardianName() ||
        this.guardianNameByRelation('father', 'parent') ||
        this.guardianNameByRelation('mother');
      if (parent) {
        seen.add('parentName');
        out.push({ key: 'parentName', label: this.prettyLabel('parentName'), value: parent });
      }
    }

    return out;
  }

  /** Profile body groups — one job per section. */
  profileFieldGroups(): Array<{
    id: string;
    title: string;
    fields: Array<{ key: string; label: string; value: string }>;
  }> {
    const all = this.studentFields();
    const byKey = new Map(all.map((f) => [f.key, f]));
    // Always surface Blood Group under Personal (even when unset) so clerks can open Edit.
    if (!byKey.has('bloodGroup')) {
      byKey.set('bloodGroup', {
        key: 'bloodGroup',
        label: this.prettyLabel('bloodGroup'),
        value: '—',
      });
    }
    const buckets: Record<string, Set<string>> = {
      personal: new Set(['gender', 'dateOfBirth', 'age', 'bloodGroup', 'category']),
      contact: new Set(['mobile', 'email', 'address']),
      family: new Set(['fatherName', 'parentName', 'motherName']),
      ids: new Set([
        'aadhaar',
        'aadhaarNumber',
        'penNumber',
        'apaarId',
        'samagraId',
        'schoolStudentId',
        'rollNo',
      ]),
    };
    const used = new Set<string>();
    const pick = (keys: Set<string>) => {
      const fields = [...keys]
        .map((key) => byKey.get(key))
        .filter((f): f is { key: string; label: string; value: string } => !!f);
      fields.forEach((f) => used.add(f.key));
      return fields;
    };
    const groups = [
      { id: 'personal', title: 'Personal', fields: pick(buckets['personal']) },
      { id: 'contact', title: 'Contact', fields: pick(buckets['contact']) },
      { id: 'family', title: 'Family', fields: pick(buckets['family']) },
      { id: 'ids', title: 'IDs & records', fields: pick(buckets['ids']) },
    ];
    const other = all.filter((f) => !used.has(f.key));
    if (other.length) {
      groups.push({ id: 'other', title: 'Other', fields: other });
    }
    return groups.filter((g) => g.fields.length > 0);
  }

  displayHouse(row: any): string {
    const h = String(row?.answers?.house ?? '').trim();
    return h || '';
  }

  houseTone(house: string): string {
    const h = house.trim().toLowerCase();
    if (h === 'red') return 'house-red';
    if (h === 'blue') return 'house-blue';
    if (h === 'green') return 'house-green';
    if (h === 'yellow') return 'house-yellow';
    return 'house-neutral';
  }

  studentInitials(row: any): string {
    const name = this.studentName(row).trim();
    if (!name || name === '—') return '?';
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  issuedDocuments(): any[] {
    return (this.documents || []).filter((d) => String(d?.status || '').toUpperCase() === 'ISSUED');
  }

  addGuardian(): void {
    if (!this.selected?.id || this.savingGuardians) {
      return;
    }
    const draft = this.normalizeGuardian(this.guardianDraft);
    const name = String(draft['fullName'] ?? '').trim();
    if (!name) {
      this.error = 'Guardian full name is required.';
      return;
    }
    this.error = '';
    const next = [...this.guardians(), draft];
    this.saveGuardians(next, true);
  }

  removeGuardian(index: number): void {
    if (!this.selected?.id || this.savingGuardians || this.selected?.deleted) {
      return;
    }
    const next = this.guardians().filter((_: any, i: number) => i !== index);
    this.saveGuardians(next, false);
  }

  /** Fields available in the Edit form (configured form + common profile extras). */
  editFields(): Array<{
    key: string;
    label: string;
    type: string;
    mandatory: boolean;
    sectionId?: string;
  }> {
    const seen = new Set(this.masterFields.map((f) => f.key));
    const extras: Array<{
      key: string;
      label: string;
      type: string;
      mandatory: boolean;
      sectionId?: string;
    }> = [];
    for (const key of this.editableExtraKeys) {
      if (seen.has(key)) continue;
      if (this.isClassPartField(key)) continue;
      seen.add(key);
      extras.push({
        key,
        label: this.prettyLabel(key),
        type:
          key === 'hostel' || key === 'transport' || key === 'scholarship'
            ? 'CHECKBOX'
            : key === 'gender' || key === 'house' || key === 'bloodGroup'
              ? 'DROPDOWN'
              : 'TEXTBOX',
        mandatory: key === 'house',
        sectionId: '_more',
      });
    }
    return [...this.masterFields, ...extras];
  }

  selectEditSection(id: string): void {
    this.activeEditSectionId = id;
    const key =
      this.formLayout?.tabs?.find(
        (t) => t.key === id || (t.sectionIds || []).includes(id),
      )?.key || id;
    this.preferredMasterSectionId = key;
    this.formLayoutApi.scheduleSaveUserPrefs(this.formKey || FORM_STUDENT_MASTER, {
      lastActiveTabKey: key,
    });
  }

  visibleEditSections(): Array<{ id: string; title: string }> {
    const sections = this.formSections.filter((s) => this.editFieldsForSection(s.id).length > 0);
    if (this.editFieldsForSection('_more').length > 0) {
      sections.push({ id: '_more', title: 'More' });
    }
    return sections;
  }

  editFieldsForSection(sectionId: string): Array<{
    key: string;
    label: string;
    type: string;
    mandatory: boolean;
    sectionId?: string;
  }> {
    return this.editFields().filter((f) => {
      if (this.isClassPartField(f.key)) return false;
      const sid = f.sectionId || 'main';
      return sid === sectionId;
    });
  }

  isClassPartField(key: string): boolean {
    const normalized = key.replace(/[^a-z0-9]/gi, '').toLowerCase();
    return (
      normalized === 'classgrade' ||
      normalized === 'grade' ||
      normalized === 'sectionletter' ||
      normalized === 'section' ||
      normalized === 'sectionname'
    );
  }

  startEdit(): void {
    if (!this.selected || this.selected.deleted) return;
    this.rebuildEditDefinition();
    const draft: Record<string, unknown> = { ...(this.selected.answers || {}) };
    if (this.selected.admissionNo && draft['admissionNo'] == null) {
      draft['admissionNo'] = this.selected.admissionNo;
    }
    for (const f of this.editFields()) {
      if (draft[f.key] === undefined) {
        draft[f.key] = f.type === 'CHECKBOX' ? false : f.type === 'NUMBER' ? 0 : '';
      }
    }
    this.hydrateProfileNamesFromGuardians(draft);
    this.hydrateClassPicker(draft);
    this.editAnswers = draft;
    this.syncEditDynamicAnswers();
    this.editReason = '';
    this.editOpen = true;
    this.error = '';
    const visible = this.visibleEditSections();
    const preferred = this.formLayout?.lastActiveTabKey;
    const preferredSection =
      (preferred &&
        (visible.find((s) => s.id === preferred) ||
          visible.find((s) =>
            (this.formLayout?.tabs || [])
              .find((t) => t.key === preferred)
              ?.sectionIds?.includes(s.id),
          ))) ||
      null;
    this.activeEditSectionId = preferredSection?.id || visible[0]?.id || '';
    this.preferredMasterSectionId = preferred || this.activeEditSectionId || null;
  }

  private rebuildEditDefinition(): void {
    if (!this.useDynamicForms) {
      this.editBaseDefinition = null;
      this.editRuntimeDefinition = null;
      return;
    }
    const base = toStudentEditRuntimeDefinition(this.bootstrapForm, {
      houseOptions: this.houseOptions,
      genderOptions: this.genderOptions,
      bloodGroupOptions: this.bloodGroupOptions,
      editableExtraKeys: this.editableExtraKeys,
      guardiansAnswerKey: this.guardiansAnswerKey,
    });
    this.editBaseDefinition = base;
    // D8 — effective form-layout wins over forced Form Builder / util TABS defaults.
    // UI may hide tabs; D10 still validates editBaseDefinition on save.
    this.editRuntimeDefinition = applyStudentMasterFormLayout(base, this.formLayout);
  }

  private syncEditDynamicAnswers(): void {
    if (!this.editRuntimeDefinition) {
      this.editDynamicAnswers = {};
      return;
    }
    const fields = flattenFields(this.editRuntimeDefinition.sections);
    const coerced: DynamicAnswers = {};
    for (const field of fields) {
      const raw = this.editAnswers[field.key];
      if (typeof raw === 'boolean' || typeof raw === 'number') {
        coerced[field.key] = raw;
      } else if (Array.isArray(raw)) {
        coerced[field.key] = raw.map(String);
      } else if (raw == null) {
        coerced[field.key] = field.type === 'CHECKBOX' ? false : '';
      } else {
        coerced[field.key] = String(raw) as DynamicFormValue;
      }
    }
    this.editDynamicAnswers = mergeAnswers(fields, coerced);
  }

  onEditDynamicAnswersChange(next: DynamicAnswers): void {
    this.editDynamicAnswers = next;
    for (const [key, value] of Object.entries(next)) {
      this.editAnswers[key] = value;
    }
  }

  /** Host class picker when student_master includes classApplied / classSection. */
  showEditClassPicker(): boolean {
    return (
      this.editFields().some((f) => isClassAppliedKey(f.key)) &&
      studentMasterHostChromeVisible('class_picker', this.formLayout)
    );
  }

  /** Required host house strip — form-level chrome (Phase 6). */
  showEditHouseStrip(): boolean {
    return studentMasterHostChromeVisible('house', this.formLayout);
  }

  selectEditClassGrade(grade: string): void {
    this.editClassGrade = grade;
    this.syncEditClassApplied();
  }

  selectEditClassSection(section: string): void {
    if (!this.editClassGrade) return;
    this.editClassSection = section;
    this.syncEditClassApplied();
  }

  private syncEditClassApplied(): void {
    if (!this.editClassGrade || !this.editClassSection) {
      return;
    }
    const label = this.terminology.classAppliedLabel(this.editClassGrade, this.editClassSection);
    this.editAnswers['classApplied'] = label;
    this.editAnswers['classSection'] = label;
    this.editAnswers['classGrade'] = this.editClassGrade;
    this.editAnswers['sectionLetter'] = this.editClassSection;
    this.editDynamicAnswers = {
      ...this.editDynamicAnswers,
      classApplied: label,
      classSection: label,
      classGrade: this.editClassGrade,
      sectionLetter: this.editClassSection,
    };
  }

  private hydrateClassPicker(draft: Record<string, unknown>): void {
    const raw = String(draft['classApplied'] ?? draft['classSection'] ?? '');
    const m = raw.match(/(?:(?:grade|class|std|standard|division)\s*)?(\d{1,2})\s*[-–]?\s*([A-Za-z])/i);
    if (m) {
      this.editClassGrade = String(Number(m[1]));
      this.editClassSection = m[2].toUpperCase();
    } else {
      this.editClassGrade = '';
      this.editClassSection = '';
    }
  }

  private loadClassOptions(): void {
    forkJoin({
      sections: this.api.get<any[]>('/api/academic/sections').pipe(catchError(() => of([]))),
      classes: this.api.get<any[]>('/api/academic/classes').pipe(catchError(() => of([]))),
    }).subscribe(({ sections, classes }) => {
      this.gradeChoices = gradeChoicesFromAcademic(sections, classes);
      this.sectionChoices = sectionLetterChoicesFromAcademic(sections);
    });
  }

  displayAadhaar(raw: unknown): string {
    const digits = String(raw ?? '').replace(/\D/g, '');
    if (digits.length < 4) return digits ? '****' : '—';
    return `********${digits.slice(-4)}`;
  }

  photoView: Record<string, 'none' | 'loading' | 'ready' | 'error'> = {};
  photoSrc: Record<string, string> = {};
  private photoObjectUrls: string[] = [];
  private photoLoadGen = 0;

  studentPhotoUrl(): string {
    return this.rawPhotoRef('STUDENT_PHOTO');
  }

  photoState(type: string): 'none' | 'loading' | 'ready' | 'error' {
    return this.photoView[type] || 'none';
  }

  photoObject(type: string): string {
    return this.photoSrc[type] || '';
  }

  attachmentFor(type: string): any | null {
    return this.attachments.find((a) => a.attachmentType === type) || null;
  }

  attachmentUrl(type: string): string {
    return this.attachmentFor(type)?.contentUrl || '';
  }

  loadAttachments(): void {
    if (!this.selected?.id) {
      this.attachments = [];
      return;
    }
    this.attachmentsLoading = true;
    this.api.get<any[]>(`/api/student/students/${this.selected.id}/attachments`).subscribe({
      next: (rows) => {
        this.attachments = rows ?? [];
        this.attachmentsLoading = false;
        this.refreshPhotoViews();
      },
      error: () => {
        this.attachments = [];
        this.attachmentsLoading = false;
        this.refreshPhotoViews();
      },
    });
  }

  onPhotoSelected(ev: Event, type = 'STUDENT_PHOTO'): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.selected?.id) return;
    const photo = this.photoAttachmentTypes.has(type);
    if (photo && !this.isAllowedPhotoFile(file)) {
      this.error = 'Photo must be JPG, JPEG, PNG, or WEBP';
      return;
    }
    const maxKb = photo ? this.identity.maxPhotoKb : this.identity.maxDocumentKb;
    const prepared = photo ? this.preparePhoto(file) : Promise.resolve(file);
    prepared
      .then((ready) => {
        if (ready.size > maxKb * 1024) {
          this.error = `File exceeds ${maxKb} KB limit`;
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          const contentBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
          this.uploadAttachment({
            type,
            fileName: ready.name,
            contentType: ready.type || file.type || 'application/octet-stream',
            contentBase64,
          });
        };
        reader.readAsDataURL(ready);
      })
      .catch(() => {
        this.error = 'Photo must be a valid JPG, JPEG, PNG, or WEBP image';
      });
  }

  onDocumentSelected(ev: Event): void {
    this.onPhotoSelected(ev, this.documentUploadType || 'OTHER');
  }

  uploadAttachment(body: Record<string, unknown>): void {
    if (!this.selected?.id) return;
    this.uploadingAttachment = true;
    this.error = '';
    this.api.post<any>(`/api/student/students/${this.selected.id}/attachments`, body).subscribe({
      next: () => {
        this.uploadingAttachment = false;
        this.statusMsg = 'Attachment uploaded';
        this.loadAttachments();
        this.loadDetail(this.selected.id);
      },
      error: (err) => {
        this.uploadingAttachment = false;
        this.error = err?.error?.message ?? 'Upload failed';
      },
    });
  }

  async removeAttachment(att: any): Promise<void> {
    if (!att?.id) return;
    const studentPhoto = att.attachmentType === 'STUDENT_PHOTO';
    const message = studentPhoto
      ? "Remove this student's photo?"
      : `Remove ${att.fileName || att.attachmentType}?`;
    if (
      !(await this.dialog.confirm(message, {
        title: studentPhoto ? 'Remove photo' : 'Remove attachment',
        confirmLabel: 'Remove',
        tone: 'danger',
      }))
    )
      return;
    this.api.delete(`/api/student/attachments/${att.id}`).subscribe({
      next: () => {
        this.statusMsg = 'Attachment removed';
        this.loadAttachments();
        if (this.selected?.id) this.loadDetail(this.selected.id);
      },
      error: (err) => (this.error = err?.error?.message ?? 'Remove failed'),
    });
  }

  openAttachment(att: { contentUrl?: string }): void {
    const path = this.apiPath(String(att?.contentUrl || ''));
    if (!path) {
      this.error = 'Could not open this file';
      return;
    }
    this.api.getBlob(path).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: () => (this.error = 'Could not open this file'),
    });
  }

  private refreshPhotoViews(): void {
    const gen = ++this.photoLoadGen;
    this.revokePhotoUrls();
    const view: Record<string, 'none' | 'loading' | 'ready' | 'error'> = {};
    const src: Record<string, string> = {};
    for (const type of this.photoAttachmentTypes) {
      const raw = this.rawPhotoRef(type);
      if (!raw) {
        view[type] = 'none';
        continue;
      }
      if (raw.startsWith('data:image/')) {
        view[type] = 'ready';
        src[type] = raw;
        continue;
      }
      const path = this.apiPath(raw);
      if (!path) {
        view[type] = 'error';
        continue;
      }
      view[type] = 'loading';
      this.api.getBlob(path).subscribe({
        next: (blob) => {
          if (gen !== this.photoLoadGen) return;
          if (!blob.type.startsWith('image/')) {
            this.photoView = { ...this.photoView, [type]: 'error' };
            return;
          }
          const url = URL.createObjectURL(blob);
          this.photoObjectUrls.push(url);
          this.photoSrc = { ...this.photoSrc, [type]: url };
          this.photoView = { ...this.photoView, [type]: 'ready' };
        },
        error: () => {
          if (gen !== this.photoLoadGen) return;
          this.photoView = { ...this.photoView, [type]: 'error' };
        },
      });
    }
    this.photoView = view;
    this.photoSrc = src;
  }

  private rawPhotoRef(type: string): string {
    if (type === 'STUDENT_PHOTO') {
      const answers = this.selected?.answers ?? {};
      const fromAnswers = String(answers.photoUrl || answers.photo || '').trim();
      if (
        fromAnswers.startsWith('/api/') ||
        fromAnswers.startsWith('data:image/') ||
        fromAnswers.startsWith('http')
      ) {
        return fromAnswers;
      }
    }
    return String(this.attachmentUrl(type) || '').trim();
  }

  private apiPath(raw: string): string {
    const value = raw.trim();
    if (value.startsWith('/api/')) return value;
    if (value.startsWith('http://') || value.startsWith('https://')) {
      try {
        const url = new URL(value);
        return `${url.pathname}${url.search}`;
      } catch {
        return '';
      }
    }
    return '';
  }

  private revokePhotoUrls(): void {
    for (const url of this.photoObjectUrls) {
      URL.revokeObjectURL(url);
    }
    this.photoObjectUrls = [];
  }

  private isAllowedPhotoFile(file: File): boolean {
    const type = (file.type || '').toLowerCase();
    if (type === 'image/jpeg' || type === 'image/jpg' || type === 'image/png' || type === 'image/webp') {
      return true;
    }
    return /\.(jpe?g|png|webp)$/i.test(file.name);
  }

  private preparePhoto(file: File): Promise<File> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const maxSide = 1200;
        const tooWide = img.width > maxSide || img.height > maxSide;
        if (!tooWide && file.size <= 350_000 && file.type !== 'image/png') {
          resolve(file);
          return;
        }
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            const name = file.name.replace(/\.\w+$/, '') + '.jpg';
            resolve(new File([blob], name, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.86,
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('invalid image'));
      };
      img.src = url;
    });
  }

  attachmentLabel(type: unknown): string {
    const t = String(type || '');
    const found = this.documentTypeOptions.find((o) => o.value === t);
    if (found) return found.label;
    return t.replace(/_/g, ' ');
  }

  cancelEdit(): void {
    this.editOpen = false;
    this.editReason = '';
    this.houseInvalid = false;
  }

  saveEdit(): void {
    if (!this.selected?.id || this.savingProfile) return;
    this.houseInvalid = false;
    const house = String(this.editAnswers['house'] ?? '').trim();
    if (!house) {
      this.houseInvalid = true;
      this.error = 'Select a house before saving the student profile.';
      this.focusHouseField();
      return;
    }
    if (!this.availableHouseOptions().includes(house)) {
      this.houseInvalid = true;
      this.error = 'Select a valid school house.';
      this.focusHouseField();
      return;
    }
    const aadhaar = String(this.editAnswers['aadhaar'] ?? '').replace(/\D/g, '');
    if (aadhaar && aadhaar.length !== 12) {
      this.error = 'Aadhaar must be exactly 12 digits';
      return;
    }
    if (aadhaar) this.editAnswers['aadhaar'] = aadhaar;
    this.syncEditClassApplied();
    // D10 — validate full pre-layout definition (hidden tabs still enforce required fields).
    if (this.useDynamicForms) {
      this.editDynamicForm?.runValidation();
      const fullErrors = validateFullFormDefinition(
        this.editBaseDefinition,
        this.editDynamicAnswers,
      );
      const merged = { ...(this.editDynamicForm?.errors || {}), ...fullErrors };
      if (Object.keys(merged).length) {
        this.error = 'Check the highlighted fields before saving.';
        return;
      }
    }
    this.savingProfile = true;
    this.error = '';
    this.statusMsg = 'Saving student profile…';
    const payload: Record<string, unknown> = {
      answers: this.editAnswers,
      reason: this.editReason?.trim() || 'Student profile correction',
    };
    this.api.put<any>(`/api/student/students/${this.selected.id}`, payload).subscribe({
      next: (full) => {
        this.savingProfile = false;
        this.editOpen = false;
        this.houseInvalid = false;
        this.selected = full;
        this.statusDraft = String(full?.status || 'ACTIVE');
        this.statusMsg = 'Student profile updated.';
        this.dialog.toast('Student profile updated successfully.', 'success');
        this.loadStudents();
        if (this.showAudit) this.loadAudit();
      },
      error: (err) => {
        this.savingProfile = false;
        this.statusMsg = '';
        this.error = err?.error?.message ?? 'Failed to update student';
        this.dialog.toast(this.error, 'error', 6000);
      },
    });
  }

  /** Jump to the tab that contains House and scroll it into view. */
  private focusHouseField(): void {
    const houseField = this.editFields().find((f) => f.key === 'house');
    const sectionId = houseField?.sectionId || '_more';
    this.activeEditSectionId = sectionId;
    queueMicrotask(() => {
      const el = document.getElementById('edit-house-field');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  onHouseChange(): void {
    this.houseInvalid = false;
    if (this.error?.includes('house')) {
      this.error = '';
    }
  }

  availableHouseOptions(): string[] {
    const current = String(this.editAnswers['house'] ?? this.selected?.answers?.house ?? '').trim();
    return current && !this.houseOptions.includes(current)
      ? [current, ...this.houseOptions]
      : this.houseOptions;
  }

  openDelete(): void {
    if (!this.selected || this.selected.deleted) return;
    this.deleteReason = '';
    this.deleteOpen = true;
  }

  confirmSoftDelete(): void {
    if (!this.selected?.id || this.busyAction) return;
    const reason = this.deleteReason.trim();
    if (!reason) {
      this.error = 'Deletion reason is required.';
      return;
    }
    this.busyAction = true;
    this.error = '';
    this.api
      .post<any>(`/api/student/students/${this.selected.id}/soft-delete`, { reason })
      .subscribe({
        next: (full) => {
          this.busyAction = false;
          this.deleteOpen = false;
          this.selected = full;
          this.statusMsg = 'Student soft-deleted.';
          this.loadStudents();
        },
        error: (err) => {
          this.busyAction = false;
          this.error = err?.error?.message ?? 'Soft delete failed';
        },
      });
  }

  restoreStudent(): void {
    if (!this.selected?.id || !this.selected.deleted || this.busyAction) return;
    this.busyAction = true;
    this.error = '';
    this.api
      .post<any>(`/api/student/students/${this.selected.id}/restore`, {
        reason: this.restoreReason?.trim() || 'Student restored',
        status: 'ACTIVE',
      })
      .subscribe({
        next: (full) => {
          this.busyAction = false;
          this.selected = full;
          this.statusDraft = String(full?.status || 'ACTIVE');
          this.statusMsg = 'Student restored.';
          this.loadStudents();
        },
        error: (err) => {
          this.busyAction = false;
          this.error = err?.error?.message ?? 'Restore failed';
        },
      });
  }

  applyStatus(): void {
    if (!this.selected?.id || this.selected.deleted || this.busyAction) return;
    const status = String(this.statusDraft || '').trim().toUpperCase();
    if (!status || status === String(this.selected.status || '').toUpperCase()) return;
    this.busyAction = true;
    this.error = '';
    this.api
      .post<any>(`/api/student/students/${this.selected.id}/status`, {
        status,
        reason: `Status set to ${status}`,
      })
      .subscribe({
        next: (full) => {
          this.busyAction = false;
          this.selected = full;
          this.statusDraft = String(full?.status || status);
          this.statusMsg = `Status updated to ${status}.`;
          this.loadStudents();
        },
        error: (err) => {
          this.busyAction = false;
          this.error = err?.error?.message ?? 'Status change failed';
        },
      });
  }

  toggleAudit(): void {
    this.showAudit = !this.showAudit;
    if (this.showAudit) {
      this.loadAudit();
    }
  }

  loadAudit(): void {
    if (!this.selected?.id) return;
    this.auditLoading = true;
    this.api.getPage<any>(`/api/student/students/${this.selected.id}/audit`, 0, 50).subscribe({
      next: (p) => {
        this.auditItems = p.items || [];
        this.auditLoading = false;
      },
      error: () => {
        this.auditLoading = false;
        this.auditItems = [];
      },
    });
  }

  historyChanges(h: any): Array<{ field: string; from: unknown; to: unknown }> {
    return Array.isArray(h?.changes) ? h.changes : [];
  }

  studentName(row: any): string {
    const name = this.answer(row, 'fullName');
    return name === '—' ? String(row?.admissionNo || row?.id || '—') : name;
  }

  answer(row: any, key: string): string {
    const v = row?.answers?.[key] ?? (key === 'admissionNo' ? row?.admissionNo : undefined);
    if (key === 'classApplied') {
      return this.formatClass(v);
    }
    return this.formatAnswerValue(v);
  }

  displayClass(row: any): string {
    return this.formatClass(row?.answers?.classApplied ?? row?.classSection);
  }

  statusClass(status: unknown): string {
    const s = String(status || '')
      .trim()
      .toUpperCase();
    if (s === 'ACTIVE' || s === 'ENROLLED' || s === 'APPROVED' || s === 'PROMOTED')
      return 'badge badge-ok';
    if (
      s === 'INACTIVE' ||
      s === 'WITHDRAWN' ||
      s === 'REJECTED' ||
      s === 'DELETED' ||
      s === 'EXPELLED'
    )
      return 'badge badge-bad';
    if (s === 'PENDING' || s === 'IN_PROGRESS' || s === 'SUSPENDED' || s === 'TRANSFERRED')
      return 'badge badge-progress';
    return 'badge';
  }

  documentLabel(type: unknown): string {
    const t = String(type || '').toUpperCase();
    if (t === 'ID_CARD') return 'ID card';
    if (t === 'BONAFIDE') return 'Bonafide certificate';
    if (t === 'CHARACTER_CERTIFICATE') return 'Character certificate';
    return String(type || 'Document');
  }

  loadDocuments(): void {
    if (!this.selected?.id) {
      this.documents = [];
      return;
    }
    this.documentsLoading = true;
    this.api.get<any[]>(`/api/student/students/${this.selected.id}/documents`).subscribe({
      next: (rows) => {
        this.documents = rows ?? [];
        this.documentsLoading = false;
      },
      error: () => {
        this.documents = [];
        this.documentsLoading = false;
      },
    });
  }

  issueDocument(type: 'ID_CARD' | 'BONAFIDE' | 'CHARACTER_CERTIFICATE'): void {
    if (!this.selected?.id || this.busyAction || this.selected.deleted) {
      return;
    }
    this.busyAction = true;
    this.error = '';
    this.statusMsg = `Issuing ${this.documentLabel(type)}…`;
    this.api.post<any>(`/api/student/students/${this.selected.id}/documents`, { type }).subscribe({
      next: (doc) => {
        this.busyAction = false;
        this.statusMsg = `${this.documentLabel(type)} issued (${doc.referenceNo}).`;
        this.loadDocuments();
        if (doc?.id) {
          this.downloadDocument(doc);
        }
      },
      error: (err) => {
        this.busyAction = false;
        this.statusMsg = '';
        this.error = err?.error?.message ?? 'Document issue failed';
      },
    });
  }

  verifyHref(doc: { verificationToken?: string | null; verifyUrl?: string | null }): string {
    return documentVerifyHref(doc);
  }

  downloadDocument(doc: any): void {
    if (!doc?.id) return;
    this.api.getBlob(`/api/student/documents/${doc.id}/pdf`).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = doc.fileName || `student-document-${doc.id}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (err) => (this.error = err?.error?.message ?? 'PDF download failed'),
    });
  }

  revokeDocument(doc: any): void {
    if (!doc?.id || this.busyAction) return;
    this.busyAction = true;
    this.api
      .post<any>(`/api/student/documents/${doc.id}/revoke`, { reason: 'Revoked from student profile' })
      .subscribe({
        next: () => {
          this.busyAction = false;
          this.statusMsg = `Document ${doc.referenceNo} revoked.`;
          this.loadDocuments();
        },
        error: (err) => {
          this.busyAction = false;
          this.error = err?.error?.message ?? 'Revoke failed';
        },
      });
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

  private saveGuardians(guardians: any[], clearDraft: boolean): void {
    this.savingGuardians = true;
    this.error = '';
    this.statusMsg = 'Saving guardians…';
    this.api
      .put<any>(`/api/student/students/${this.selected.id}/guardians`, { guardians })
      .subscribe({
        next: (full) => {
          this.savingGuardians = false;
          this.selected = full;
          this.statusMsg = clearDraft ? 'Guardian added.' : 'Guardian removed.';
          if (clearDraft) {
            this.resetGuardianDraft();
          }
          this.loadStudents();
        },
        error: (err) => {
          this.savingGuardians = false;
          this.statusMsg = '';
          this.error = err?.error?.message ?? 'Failed to save guardians';
        },
      });
  }

  private resetGuardianDraft(): void {
    const draft: Record<string, unknown> = {};
    for (const f of this.parentFields) {
      draft[f.key] = f.type === 'CHECKBOX' ? false : '';
    }
    if (draft['isPrimary'] === false && this.guardians().length === 0) {
      draft['isPrimary'] = true;
    }
    this.guardianDraft = draft;
  }

  /** Prefer linked Father guardian when the flat fatherName answer was never filled. */
  private hydrateProfileNamesFromGuardians(draft: Record<string, unknown>): void {
    const blank = (key: string) => !String(draft[key] ?? '').trim();
    if (blank('fatherName')) {
      const father = this.guardianNameByRelation('father', 'dad', 'papa');
      if (father) draft['fatherName'] = father;
    }
    if (blank('motherName')) {
      const mother = this.guardianNameByRelation('mother', 'mom', 'mummy');
      if (mother) draft['motherName'] = mother;
    }
    if (blank('parentName')) {
      const parent =
        this.primaryGuardianName() ||
        this.guardianNameByRelation('father', 'parent') ||
        this.guardianNameByRelation('mother');
      if (parent) draft['parentName'] = parent;
    }
  }

  private primaryGuardianName(): string {
    const primary = this.guardians().find((g) => !!g?.isPrimary) || this.guardians()[0];
    return String(primary?.fullName || primary?.name || '').trim();
  }

  private guardianNameByRelation(...patterns: string[]): string {
    for (const g of this.guardians()) {
      const relation = String(g?.relation || '').toLowerCase();
      if (!relation) continue;
      if (patterns.some((p) => relation.includes(p))) {
        const name = String(g?.fullName || g?.name || '').trim();
        if (name) return name;
      }
    }
    return '';
  }

  private normalizeGuardian(raw: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const f of this.parentFields) {
      let v = raw[f.key];
      if (f.type === 'CHECKBOX') {
        v = !!v;
      }
      out[f.key] = v;
    }
    return out;
  }

  private formatAnswerValue(v: unknown): string {
    if (v === true) return 'Yes';
    if (v === false) return 'No';
    if (v == null || String(v).trim() === '') return '—';
    return String(v);
  }

  /** Hide smoke-test class labels (ReportCard-…, Gradebook-…, etc.). */
  private formatClass(raw: unknown): string {
    const s = raw == null ? '' : String(raw).trim();
    if (!s) return '—';
    if (/^(ReportCard|Gradebook|Alert|Roster)-\d{10,}$/i.test(s)) {
      return '—';
    }
    return s;
  }

  /**
   * Grade level without the section suffix, e.g. "Grade 8-A" -> "Grade 8".
   * Used for the "Class" field so it does not duplicate "Class section".
   */
  private formatGrade(raw: unknown): string {
    const s = this.formatClass(raw);
    if (s === '—') return s;
    const match = s.match(/^(.*?)[\s\-/]+([A-Za-z]|\d{1,2})$/);
    return match ? match[1].trim() : s;
  }

  private prettyLabel(key: string): string {
    const map: Record<string, string> = {
      fullName: 'Full name',
      admissionNo: 'Admission No',
      classApplied: 'Class',
      classSection: 'Class section',
      dateOfBirth: 'Date of birth',
      bloodGroup: 'Blood Group',
      house: 'House',
      gender: 'Gender',
      category: 'Category',
      fatherName: 'Father name',
      parentName: 'Parent / mother name',
      rollNo: 'Roll no',
      aadhaar: 'Aadhaar',
      penNumber: 'PEN number',
      apaarId: 'APAAR ID',
      samagraId: 'Samagra ID',
      schoolStudentId: 'School student ID',
    };
    if (map[key]) return map[key];
    return key
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, (c) => c.toUpperCase())
      .trim();
  }

  private extractSections(form: any): Array<{ id: string; title: string }> {
    const sections = form?.sections ?? [];
    return sections.map((section: any, index: number) => ({
      id: String(section.id ?? `section-${index}`),
      title: String(section.title ?? `Section ${index + 1}`),
    }));
  }

  private extractFields(
    form: any,
  ): Array<{ key: string; label: string; type: string; mandatory: boolean; sectionId?: string }> {
    const fields: Array<{
      key: string;
      label: string;
      type: string;
      mandatory: boolean;
      sectionId?: string;
    }> = [];
    const sections = form?.sections ?? [];
    sections.forEach((section: any, index: number) => {
      const sectionId = String(section.id ?? `section-${index}`);
      for (const field of section.fields ?? []) {
        fields.push({
          key: field.key,
          label: field.label ?? field.key,
          type: String(field.type ?? 'TEXTBOX').toUpperCase(),
          mandatory: !!field.mandatory,
          sectionId,
        });
      }
    });
    return fields;
  }
}
