import {
  ChangeDetectorRef,
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, forkJoin, of, timer } from 'rxjs';
import { catchError } from 'rxjs/operators';
import {
  AcademicClassOption,
  AcademicSectionOption,
  appliedClassSectionLabel,
  classOnlyEnrollmentHelp,
  classOptionsFromAcademic,
  reconcileAdmissionClassPicker,
  resolveClassOptionName,
  sectionOptionsForClass,
  sectionRequiredForClassEnrollment,
  validateClassSectionEnrollment,
} from '../../shared/academic/academic-class-choices';
import { canManageAdmissions } from '../../core/admission-access.util';
import { ApiService, PageResult } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { TenantContextService } from '../../core/tenant-context.service';
import { AdmissionBootstrapService } from '../../core/admission-bootstrap.service';
import { TerminologyService } from '../../core/terminology.service';
import { TermPipe } from '../../shared/terminology/term.pipe';
import { ListToolbarComponent } from '../../shared/list-toolbar/list-toolbar.component';
import { ListPagerComponent } from '../../shared/list-toolbar/list-pager.component';
import {
  ListSortOption,
  ListStatusOption,
  headerSortIndicator,
  nextHeaderSort,
  pageMeta,
} from '../../shared/list-toolbar/list-controls';
import { parseListViewParams } from '../../shared/list-toolbar/list-view-route';
import {
  EffectiveListConfig,
  PAGE_ADMISSION_APPLICATIONS,
} from '../../shared/list-toolbar/list-config.models';
import { ListConfigService } from '../../shared/list-toolbar/list-config.service';
import {
  ListPersonalizeApplyEvent,
  ListPersonalizeComponent,
} from '../../shared/list-toolbar/list-personalize.component';
import {
  DynamicAnswers,
  DynamicFormComponent,
  DynamicFormDefinition,
  blankAnswersFromDefinition,
  compactAnswers,
  flattenFields,
  mergeAnswers,
} from '../../shared/dynamic-form';
import {
  EffectiveFormLayout,
  FORM_ADMISSION_APPLICATION,
} from '../../shared/form-layout/form-layout-config.models';
import { FormLayoutConfigService } from '../../shared/form-layout/form-layout-config.service';
import { validateFullFormDefinition } from '../../shared/form-layout/form-layout-validation.util';
import {
  isClassAppliedKey,
  isClassPartKey,
  parseClassLabel,
  resolveFormVersion,
  toAdmissionRuntimeDefinition,
  toDynamicFormDefinition,
} from './admission-dynamic-form.util';
import {
  admissionHostChromeVisible,
  applyAdmissionFormLayout,
} from './admission-form-layout.util';
import {
  ListingColumn,
  VisibleRowActions,
  isAdmissionNoListingKey,
  isClassListingKey,
  isMobileListingKey,
  isNameListingKey,
  isSectionListingKey,
  listingColSpan,
  resolveListingColumns,
  resolveStatusFilterDefault,
  resolveStatusFilterVisible,
  resolveVisibleRowActions,
} from './admission-listing.util';
import {
  ChecklistDocMeta,
  attachmentDisplayName,
  documentsFromAnswers,
  missingRequiredLabels,
  resolveChecklistStatus,
} from './admission-documents.util';
import { AdmissionsWorkspaceComponent } from './admissions-workspace.component';

type FormField = {
  key: string;
  label: string;
  type: string;
  mandatory: boolean;
  options: string[];
  sectionId: string;
  enabled?: boolean;
};

@Component({
  selector: 'sf-admission',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ListToolbarComponent,
    ListPagerComponent,
    ListPersonalizeComponent,
    DynamicFormComponent,
    TermPipe,
    AdmissionsWorkspaceComponent,
  ],
  templateUrl: './admission.component.html',
  styleUrls: [
    '../../shared/admin-page.scss',
    '../../shared/list-toolbar/list-toolbar.component.scss',
    '../../shared/list-toolbar/sortable-table.scss',
    './admission.component.scss',
  ],
})
export class AdmissionComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly tenantContext = inject(TenantContextService);
  private readonly admissionBootstrap = inject(AdmissionBootstrapService);
  private readonly terminology = inject(TerminologyService);
  private readonly listConfigApi = inject(ListConfigService);
  private readonly formLayoutApi = inject(FormLayoutConfigService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private routeSub?: Subscription;
  private bootstrapSub?: Subscription;
  private listConfigSub?: Subscription;
  private formLayoutSub?: Subscription;
  /** Effective list-config from settings-service (Phase 2+); null when API unavailable. */
  listConfig: EffectiveListConfig | null = null;
  /** Effective form-layout for Admission Application (Phase 5); null when API unavailable. */
  formLayout: EffectiveFormLayout | null = null;
  /** Phase 7 USER prefs. */
  formLayoutCompact = false;
  preferredAdmissionSectionId: string | null = null;
  /** Apply sort/pageSize from effective config once per campus session. */
  private listDefaultsFromConfig = false;
  private statusDefaultFromConfig = false;

  @ViewChild(DynamicFormComponent) dynamicForm?: DynamicFormComponent;

  loading = true;
  error = '';
  statusMsg = '';
  featureEnabled = false;
  /** True when bootstrap failed for a non-feature reason (form/workflow missing, etc.). */
  bootstrapBlocked = false;
  formKey = 'admission_form';
  formVersion: number | null = null;
  workflowKey = 'admission';
  /** Full form definition (AM-4 → sf-dynamic-form). */
  formDefinition: DynamicFormDefinition | null = null;
  /** Runtime definition with class-picker fields hidden. */
  runtimeDefinition: DynamicFormDefinition | null = null;
  fields: FormField[] = [];
  formSections: Array<{ id: string; title: string }> = [];
  answers: DynamicAnswers = {};
  fieldErrors: Record<string, string> = {};
  readonly houseOptions = ['Red', 'Blue', 'Green', 'Yellow'];
  /**
   * Class Applied dropdown data from `/api/academic/classes` + `/api/academic/sections`.
   * No static Nursery/1–12 / A–C seed (TERM-6) — whatever the tenant configured.
   */
  academicClasses: AcademicClassOption[] = [];
  private academicSectionsRaw: any[] = [];
  classOptionsLoading = false;
  classOptionsError = '';
  classQuery = '';
  classGrade = '';
  classSectionLetter = '';
  applications: any[] = [];
  /** AM-5 — metadata columns from published form listColumns + Status/Step/Updated. */
  listColumns: ListingColumn[] = resolveListingColumns(null);
  /** Phase 5 — row actions from effective config (permissions still win). */
  rowActions: VisibleRowActions = {
    open: true,
    edit: true,
    print: true,
    download: true,
  };
  /** Phase 5 — status toolbar filter visibility from effective.filters. */
  showStatusFilter = true;
  /** Header register export — manage admissions + effective permissions.export. */
  canExportRegister = false;
  /** Phase 7 — columns exposed to the in-list personalize picker. */
  get personalizeColumns() {
    return (this.listConfig?.columns?.length
      ? this.listConfig.columns
      : this.listColumns.map((c, i) => ({
          key: c.key,
          label: c.label,
          visible: true,
          sequence: (i + 1) * 10,
          mandatory: c.kind !== 'meta',
        }))) as EffectiveListConfig['columns'];
  }
  selectedId: string | null = null;
  selected: any = null;
  /** List-first: form/detail driven by ?new=1 / ?id= / ?id=&edit=1 */
  formOpen = false;
  /** When set, form page saves via PUT (edit) instead of POST (new). */
  editingId: string | null = null;
  actionComment = '';
  submitting = false;
  activeFormSectionId = '';
  /** Sync lock — blocks double-click before Angular re-renders disabled state. */
  private submitLocked = false;
  private lastSubmitFingerprint = '';
  private lastSubmitAt = 0;
  private listLoadSub?: Subscription;
  /** Bumps on each list fetch so late responses from a prior tenant/branch race are ignored. */
  private listLoadGeneration = 0;

  listQ = '';
  listStatus = '';
  sortBy = 'updatedAt';
  sortDir: 'ASC' | 'DESC' = 'DESC';
  pageIndex = 0;
  pageSize = 50;
  searching = false;
  /** Desktop inbox ACTIONS overflow menu (≤1366) — open row id, or null. */
  openActionsId: string | null = null;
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
    { key: 'status', label: 'Status' },
  ];
  readonly statusOptions: ListStatusOption[] = [
    { value: 'IN_PROGRESS', label: 'Under review' },
    { value: 'INFO_REQUESTED', label: 'More info needed' },
    { value: 'APPROVED', label: 'Approved' },
    { value: 'REJECTED', label: 'Rejected' },
  ];

  ngOnInit(): void {
    this.routeSub = this.route.queryParamMap.subscribe((params) => this.syncFromRoute(params));
    // Shell remounts this page on campus/session switch (reloadActiveView); whenCampusReady
    // covers the first post-login sync so Class Applied always hits the current tenant headers.
    this.bootstrapSub = this.tenantContext.whenCampusReady().subscribe(() => {
      this.reload();
      this.loadClassOptions();
    });
  }

  ngOnDestroy(): void {
    this.routeSub?.unsubscribe();
    this.bootstrapSub?.unsubscribe();
    this.listConfigSub?.unsubscribe();
    this.formLayoutSub?.unsubscribe();
    this.listLoadSub?.unsubscribe();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.openActionsId) {
      this.closeActionsMenu();
      return;
    }
    if (this.submitting) return;
    if (this.formOpen) {
      this.closeForm();
      return;
    }
    if (this.selected) {
      this.closeDetail();
    }
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    if (this.openActionsId) {
      this.closeActionsMenu();
    }
  }

  toggleActionsMenu(app: { id?: unknown }, event?: Event): void {
    event?.stopPropagation();
    const id = app?.id != null ? String(app.id) : null;
    if (!id) return;
    this.openActionsId = this.openActionsId === id ? null : id;
  }

  closeActionsMenu(): void {
    this.openActionsId = null;
  }

  runRowAction(
    action: 'open' | 'edit' | 'print' | 'download',
    app: any,
    event?: Event,
  ): void {
    event?.stopPropagation();
    this.closeActionsMenu();
    if (action === 'open') {
      this.openView(app);
      return;
    }
    if (action === 'edit') {
      this.openEdit(app, event);
      return;
    }
    if (action === 'print') {
      this.printAdmissionForm(app, event);
      return;
    }
    this.downloadAdmissionForm(app, event);
  }

  openForm(): void {
    this.editingId = null;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { new: '1' },
    });
  }

  /** View-only detail (Open). */
  openView(app: any): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { id: app.id },
    });
  }

  /** Editable form prefilled from existing application (Edit). */
  openEdit(app: any, event?: Event): void {
    event?.stopPropagation();
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { id: app.id, edit: '1' },
    });
  }

  closeForm(): void {
    if (this.submitting) return;
    this.editingId = null;
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  closeDetail(): void {
    this.actionComment = '';
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  private syncFromRoute(params: import('@angular/router').ParamMap): void {
    const { mode, id } = parseListViewParams(params);
    const editMode = params.get('edit') === '1' || params.get('edit') === 'true';
    if (mode === 'new') {
      this.formOpen = true;
      this.editingId = null;
      this.selected = null;
      this.selectedId = null;
      this.error = '';
      this.statusMsg = '';
      this.fieldErrors = {};
      this.resetAnswers();
      this.resetClassPicker();
      const visible = this.visibleFormSections();
      this.activeFormSectionId = visible[0]?.id || '';
      return;
    }
    if (mode === 'detail' && id && editMode) {
      this.formOpen = false;
      this.selected = null;
      this.loadDetailForEdit(id);
      return;
    }
    this.formOpen = false;
    this.editingId = null;
    if (mode === 'detail' && id) {
      if (this.selectedId !== id || !this.selected) {
        this.loadDetail(id);
      }
      return;
    }
    this.selected = null;
    this.selectedId = null;
    this.actionComment = '';
  }

  private loadDetail(id: string): void {
    this.selectedId = id;
    this.api.get<any>(`/api/admission/applications/${id}`).subscribe({
      next: (full) => (this.selected = full),
      error: (err) => (this.error = err?.error?.message ?? 'Failed to load application'),
    });
  }

  private loadDetailForEdit(id: string): void {
    this.selectedId = id;
    this.error = '';
    this.statusMsg = '';
    this.api.get<any>(`/api/admission/applications/${id}`).subscribe({
      next: (full) => {
        this.selected = full;
        this.editingId = id;
        this.formOpen = true;
        this.populateAnswersFromApp(full);
        const visible = this.visibleFormSections();
        this.activeFormSectionId = visible[0]?.id || '';
      },
      error: (err) => (this.error = err?.error?.message ?? 'Failed to load application for edit'),
    });
  }

  private populateAnswersFromApp(app: any): void {
    this.fieldErrors = {};
    const src = (app?.answers ?? {}) as Record<string, unknown>;
    this.answers = mergeAnswers(flattenFields(this.formDefinition?.sections), src);
    for (const [k, v] of Object.entries(src)) {
      if (this.answers[k] === undefined) {
        this.answers[k] = v as any;
      }
    }
    // AM-7 — restore fileName markers from stored checklist metadata for edit UX.
    for (const row of resolveChecklistStatus(
      this.formDefinition,
      app?.documentChecklist,
      app?.documents,
    )) {
      const current = this.answers[row.fieldKey];
      if ((current == null || String(current).trim() === '') && row.fileName) {
        this.answers = { ...this.answers, [row.fieldKey]: row.fileName };
      }
    }
    if (app?.formVersion != null) {
      this.formVersion = resolveFormVersion(null, app.formVersion) ?? this.formVersion;
    }
    this.hydrateClassPickerFromAnswers(src);
    this.syncAgeFromDob();
  }

  /** Restore Class Applied dropdowns from saved answers (supports Nursery + numbered). */
  private hydrateClassPickerFromAnswers(src: Record<string, unknown>): void {
    const classApplied = String(src['classApplied'] ?? src['classSection'] ?? '').trim();
    const gradePart = String(src['classGrade'] ?? src['grade'] ?? '').trim();
    const sectionPart = String(src['sectionLetter'] ?? src['section'] ?? src['sectionName'] ?? '').trim();

    const byLabel = this.academicSectionsRaw.find(
      (row) => String(row?.studentLabel || '').trim() === classApplied,
    );
    if (byLabel) {
      const classId = byLabel.classId ? String(byLabel.classId) : '';
      const cls = this.academicClasses.find((row) => row.id === classId);
      this.classGrade =
        cls?.name ||
        resolveClassOptionName(this.academicClasses, gradePart, classApplied) ||
        gradePart;
      this.classSectionLetter = String(byLabel.name || sectionPart).trim();
      this.syncClassAppliedAnswer();
      return;
    }

    const parsed = parseClassLabel(classApplied);
    const resolvedName = resolveClassOptionName(
      this.academicClasses,
      gradePart || parsed?.grade || '',
      classApplied,
    );
    this.classGrade = resolvedName || gradePart || parsed?.grade || '';
    this.classSectionLetter = sectionPart || parsed?.section || '';
    if (this.classGrade || this.classSectionLetter) {
      this.syncClassAppliedAnswer();
    }
  }

  /** True when the form includes a DOB field (age should be derived, not typed). */
  hasDobField(): boolean {
    return this.fields.some((f) => this.isDobKey(f.key));
  }

  isDobKey(key: string): boolean {
    const k = key.toLowerCase().replace(/[_\s-]/g, '');
    return k === 'dateofbirth' || k === 'dob' || k === 'birthdate';
  }

  isAgeKey(key: string): boolean {
    const k = key.toLowerCase();
    return k === 'age' || k === 'ageyears' || k.endsWith('ageyears');
  }

  onDynamicAnswersChange(next: DynamicAnswers): void {
    this.answers = next;
    this.syncAgeFromDob();
  }

  onDynamicErrorsChange(errors: Record<string, string>): void {
    this.fieldErrors = { ...errors };
  }

  /** Class Applied is still host-owned (grade × section picker). */
  showClassPicker(): boolean {
    return (
      this.fields.some((f) => isClassAppliedKey(f.key) && f.enabled !== false) &&
      this.showHostClassPicker()
    );
  }

  /** Host admission paper — adjacent to Documents tab chrome (Phase 5). */
  showHostPaper(): boolean {
    return admissionHostChromeVisible('paper', this.formLayout);
  }

  /** Host class picker — adjacent to Applicant tab chrome (Phase 5). */
  showHostClassPicker(): boolean {
    return admissionHostChromeVisible('class_picker', this.formLayout);
  }

  /**
   * Completed years from DOB as of today. Clears age when DOB is empty/invalid.
   * Keeps admission rules that still read `application.age` in sync with calendar DOB.
   */
  syncAgeFromDob(): void {
    const dobKey = this.fields.find((f) => this.isDobKey(f.key))?.key;
    const ageKey = this.fields.find((f) => this.isAgeKey(f.key))?.key;
    if (!dobKey || !ageKey) return;

    const raw = String(this.answers[dobKey] ?? '').trim();
    if (!raw) {
      this.answers = { ...this.answers, [ageKey]: '' };
      this.clearFieldError(ageKey);
      return;
    }

    const age = this.ageYearsFromDob(raw);
    if (age == null) {
      this.answers = { ...this.answers, [ageKey]: '' };
      this.fieldErrors = {
        ...this.fieldErrors,
        [dobKey]: 'Enter a valid date of birth',
      };
      return;
    }

    this.answers = { ...this.answers, [ageKey]: age };
    this.clearFieldError(dobKey);
    this.clearFieldError(ageKey);
  }

  /** Whole years between DOB and today; null if invalid or future date. */
  private ageYearsFromDob(isoDate: string): number | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const dob = new Date(y, mo - 1, d);
    if (dob.getFullYear() !== y || dob.getMonth() !== mo - 1 || dob.getDate() !== d) {
      return null;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    dob.setHours(0, 0, 0, 0);
    if (dob > today) return null;

    let age = today.getFullYear() - dob.getFullYear();
    const hadBirthday =
      today.getMonth() > dob.getMonth() ||
      (today.getMonth() === dob.getMonth() && today.getDate() >= dob.getDate());
    if (!hadBirthday) age -= 1;
    if (age < 0 || age > 120) return null;
    return age;
  }

  /** YYYY-MM-DD for date input max= (blocks future DOB in the picker). */
  todayIsoDate(): string {
    const t = new Date();
    const mm = String(t.getMonth() + 1).padStart(2, '0');
    const dd = String(t.getDate()).padStart(2, '0');
    return `${t.getFullYear()}-${mm}-${dd}`;
  }

  sectionFields(sectionId: string): FormField[] {
    // Detail view: skip disabled fields unless the stored application already has a value.
    return this.fields.filter((f) => {
      if (f.sectionId !== sectionId) return false;
      if (f.enabled === false) {
        const v = this.selected?.answers?.[f.key];
        return v != null && String(v).trim() !== '' && v !== false;
      }
      return true;
    });
  }

  applicantFields(): FormField[] {
    return this.fields.filter((f) => !this.isGuardianKey(f.key));
  }

  guardianFields(): FormField[] {
    return this.fields.filter((f) => this.isGuardianKey(f.key));
  }

  private isGuardianKey(key: string): boolean {
    const k = key.toLowerCase();
    return k.includes('guardian') || k === 'relation';
  }

  reload(): void {
    this.loading = true;
    this.error = '';
    this.bootstrapBlocked = false;
    this.clearApplicationsList();
    this.loadListConfig();

    // Instant paint if shell already warmed bootstrap while user was on dashboard.
    const peeked = this.admissionBootstrap.peek();
    if (peeked) {
      this.applyBootstrap(peeked);
      this.loading = false;
      // Campus already synced — no forced second list fetch (that was adding ~1s delay).
      this.loadApplications({ settleRetry: false });
      return;
    }

    const runBootstrap = (settleRetry: boolean) => {
      this.admissionBootstrap.load(settleRetry === false).subscribe({
        next: (boot) => {
          this.applyBootstrap(boot);
          this.loading = false;
          // Campus gate already synced headers — don't add a forced ~1s second list fetch.
          this.loadApplications({ settleRetry: false });
        },
        error: (err) => {
          if (settleRetry) {
            this.admissionBootstrap.invalidate();
            timer(900).subscribe(() => runBootstrap(false));
            return;
          }
          this.loading = false;
          this.clearApplicationsList();
          const body = err?.error;
          const code = String(body?.data?.code ?? body?.code ?? '').toUpperCase();
          this.error = body?.message ?? err?.message ?? 'Admission bootstrap failed';
          if (code === 'FEATURE_DISABLED') {
            this.featureEnabled = false;
            this.bootstrapBlocked = false;
          } else {
            // Do NOT imply FEATURE_ADMISSION is off on workflow/form/network errors
            this.featureEnabled = true;
            this.bootstrapBlocked = true;
            if (code === 'FORM_MISSING') {
              this.error =
                (body?.message || 'Admission form is missing.') +
                ' Ensure form-builder-service is running and forms are seeded, then refresh.';
            } else if (code === 'WORKFLOW_MISSING') {
              this.error =
                (body?.message || 'Admission workflow is missing.') +
                ' Ensure workflow-service is running and system workflows are seeded, then refresh.';
            }
          }
          // Bootstrap failed twice — still try list once with a settle retry.
          this.loadApplications({ settleRetry: true });
        },
      });
    };
    // First attempt uses cache/in-flight warm; retry path forces a fresh fetch.
    runBootstrap(true);
  }

  private applyBootstrap(boot: any): void {
    this.featureEnabled = !!boot.featureEnabled;
    this.bootstrapBlocked = false;
    this.formKey = boot.formKey || FORM_ADMISSION_APPLICATION;
    this.workflowKey = boot.workflowKey;
    this.formVersion = resolveFormVersion(boot.form, boot.formVersion);
    this.formDefinition = toDynamicFormDefinition(boot.form, {
      formKey: this.formKey,
      formVersion: this.formVersion,
    });
    this.refreshListChrome();
    this.rebuildRuntimeFromLayout();
    this.loadFormLayout();
    this.fields = this.extractFields(boot.form);
    this.formSections = this.extractSections(boot.form);
    const visible = this.visibleFormSections();
    this.activeFormSectionId = visible[0]?.id || '';
    if (!Object.keys(this.answers || {}).length) {
      this.answers = blankAnswersFromDefinition(this.formDefinition);
    } else {
      this.answers = mergeAnswers(flattenFields(this.formDefinition.sections), this.answers);
    }
  }

  private loadFormLayout(): void {
    this.formLayoutSub?.unsubscribe();
    const key = this.formKey || FORM_ADMISSION_APPLICATION;
    this.formLayoutSub = this.formLayoutApi.effective(key).subscribe((cfg) => {
      this.formLayout = cfg;
      this.formLayoutCompact = !!cfg?.compact;
      this.preferredAdmissionSectionId = cfg?.lastActiveTabKey || null;
      this.rebuildRuntimeFromLayout();
      this.cdr.markForCheck();
    });
  }

  onAdmissionActiveSectionChange(index: number): void {
    const section = this.runtimeDefinition?.sections?.[index];
    const key = section?.id || null;
    if (!key) return;
    this.preferredAdmissionSectionId = key;
    this.formLayoutApi.scheduleSaveUserPrefs(this.formKey || FORM_ADMISSION_APPLICATION, {
      lastActiveTabKey: key,
    });
  }

  setFormLayoutCompact(value: boolean): void {
    this.formLayoutCompact = !!value;
    this.formLayoutApi.scheduleSaveUserPrefs(this.formKey || FORM_ADMISSION_APPLICATION, {
      compact: this.formLayoutCompact,
    });
  }

  /** Stamp effective TABS onto Form Builder sections (layout wins for registered forms — D8). */
  private rebuildRuntimeFromLayout(): void {
    if (!this.formDefinition) {
      this.runtimeDefinition = null;
      return;
    }
    const laid = applyAdmissionFormLayout(this.formDefinition, this.formLayout);
    this.runtimeDefinition = toAdmissionRuntimeDefinition(laid, {
      houseOptions: this.houseOptions,
    });
    // Soft-injected form fields (e.g. bloodGroup) must refresh Columns & Views.
    if (this.listConfig) {
      this.refreshListChrome();
    }
  }

  private loadListConfig(): void {
    this.listConfigSub?.unsubscribe();
    this.listConfigSub = this.listConfigApi.effective(PAGE_ADMISSION_APPLICATIONS).subscribe((cfg) => {
      this.listConfig = cfg;
      this.applyListToolbarDefaults(false);
      this.refreshListChrome();
      this.cdr.markForCheck();
    });
  }

  private refreshListColumns(): void {
    // Prefer runtime (soft-injects bloodGroup etc.) so Columns & Views can toggle new form fields.
    this.listColumns = resolveListingColumns(
      this.runtimeDefinition ?? this.formDefinition,
      this.listConfig,
    );
  }

  /** Columns + filters + actions + export gate from effective config (Phase 5). */
  private refreshListChrome(): void {
    this.refreshListColumns();
    this.rowActions = resolveVisibleRowActions(this.listConfig, {
      canManageAdmissions: this.canManageAdmissions,
    });
    this.showStatusFilter = resolveStatusFilterVisible(this.listConfig);
    this.canExportRegister =
      this.canManageAdmissions && this.listConfig?.permissions?.export !== false;
    if (!this.showStatusFilter) {
      this.listStatus = '';
    }
  }

  /** Phase 7 — column picker / saved view applied on Applications. */
  onPersonalizeApplied(ev: ListPersonalizeApplyEvent): void {
    if (ev.sortBy) {
      this.sortBy = ev.sortBy;
    }
    const dir = String(ev.sortDir || '').toUpperCase();
    if (dir === 'ASC' || dir === 'DESC') {
      this.sortDir = dir;
    }
    if (ev.pageSize && ev.pageSize > 0) {
      this.pageSize = ev.pageSize;
      this.page = { ...this.page, size: ev.pageSize };
    }
    if (ev.filters && typeof ev.filters['status'] === 'string') {
      this.listStatus = String(ev.filters['status']);
    }
    if (ev.source === 'reset') {
      this.listConfigSub?.unsubscribe();
      this.loadListConfig();
      this.pageIndex = 0;
      this.loadApplications();
      return;
    }
    if (this.listConfig?.columns?.length) {
      const vis = new Map(ev.columns.map((c) => [c.key, c.visible]));
      const seq = new Map(ev.columns.map((c, i) => [c.key, c.sequence ?? (i + 1) * 10]));
      this.listConfig = {
        ...this.listConfig,
        columns: this.listConfig.columns.map((c) => ({
          ...c,
          visible: c.mandatory ? true : (vis.has(c.key) ? !!vis.get(c.key) : c.visible),
          sequence: seq.get(c.key) ?? c.sequence,
        })),
      };
    }
    this.refreshListChrome();
    this.pageIndex = 0;
    this.loadApplications();
    this.cdr.markForCheck();
  }

  /** Apply sort/pageSize/status defaults from effective config once (or force on Clear filters). */
  private applyListToolbarDefaults(force: boolean): void {
    const cfg = this.listConfig;
    if (!cfg) {
      if (force) {
        this.sortBy = 'updatedAt';
        this.sortDir = 'DESC';
        this.pageSize = 50;
        this.listStatus = '';
        this.statusDefaultFromConfig = false;
      }
      return;
    }
    if (!force && this.listDefaultsFromConfig) {
      return;
    }
    if (cfg.sortBy) {
      this.sortBy = cfg.sortBy;
    }
    const dir = String(cfg.sortDir || '').toUpperCase();
    if (dir === 'ASC' || dir === 'DESC') {
      this.sortDir = dir;
    }
    if (cfg.pageSize && cfg.pageSize > 0) {
      this.pageSize = cfg.pageSize;
      this.page = { ...this.page, size: cfg.pageSize };
    }
    if (force || !this.statusDefaultFromConfig) {
      const statusDefault = resolveStatusFilterDefault(cfg);
      if (resolveStatusFilterVisible(cfg)) {
        this.listStatus = statusDefault;
      } else {
        this.listStatus = '';
      }
      this.statusDefaultFromConfig = true;
    }
    this.listDefaultsFromConfig = true;
  }

  listColSpan(): number {
    return listingColSpan(this.listColumns);
  }

  /** Cell text for a metadata / system listing column. */
  listCellValue(app: any, col: ListingColumn): string {
    if (col.kind === 'status') {
      return this.statusLabel(app?.status, app?.statusLabel);
    }
    if (col.kind === 'step') {
      return String(app?.currentStepName || '—');
    }
    if (col.kind === 'updatedAt') {
      return this.formatListDate(app?.updatedAt || app?.createdAt);
    }
    if (isNameListingKey(col.key)) {
      return this.applicantName(app);
    }
    if (isClassListingKey(col.key)) {
      return this.formatClass(app);
    }
    if (isSectionListingKey(col.key)) {
      return this.firstAnswer(app, 'sectionLetter', 'section', 'sectionName');
    }
    if (isMobileListingKey(col.key)) {
      return this.formatMobile(app);
    }
    if (isAdmissionNoListingKey(col.key)) {
      const enrolled = String(app?.enrolledAdmissionNo || '').trim();
      if (enrolled) return enrolled;
      return this.firstAnswer(app, 'admissionNo');
    }
    return this.firstAnswer(app, col.key);
  }

  /** AM-8 — open report-builder admission_form PDF in a print dialog. */
  printAdmissionForm(app: any, event?: Event): void {
    event?.stopPropagation();
    const id = String(app?.id || '').trim();
    if (!id) return;
    this.fetchAdmissionFormPdf(id, (blob) => {
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank');
      if (!win) {
        this.error = 'Pop-up blocked — allow pop-ups to print, or use Download.';
        URL.revokeObjectURL(url);
        return;
      }
      const revoke = () => URL.revokeObjectURL(url);
      win.addEventListener('load', () => {
        try {
          win.focus();
          win.print();
        } finally {
          setTimeout(revoke, 60_000);
        }
      });
      // Fallback revoke if load never fires (some browsers).
      setTimeout(revoke, 120_000);
      this.statusMsg = 'Admission form opened for print';
    });
  }

  /** AM-8 — download report-builder admission_form PDF. */
  downloadAdmissionForm(app: any, event?: Event): void {
    event?.stopPropagation();
    const id = String(app?.id || '').trim();
    if (!id) return;
    this.fetchAdmissionFormPdf(id, (blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `admission-form-${id}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      this.statusMsg = 'Admission form downloaded';
    });
  }

  private fetchAdmissionFormPdf(id: string, onOk: (blob: Blob) => void): void {
    this.error = '';
    this.api.getBlob(`/api/admission/applications/${encodeURIComponent(id)}/admission-form`).subscribe({
      next: (blob) => onOk(blob),
      error: (err) =>
        (this.error = err?.error?.message ?? 'Admission form PDF failed — check report-builder.'),
    });
  }

  loadApplications(options?: { settleRetry?: boolean }): void {
    const generation = ++this.listLoadGeneration;
    const settleRetry = !!options?.settleRetry;
    this.searching = true;
    this.error = '';
    this.closeActionsMenu();
    // Drop any previous tenant's rows immediately so the UI never flashes mixed data.
    this.clearApplicationsList();
    this.listLoadSub?.unsubscribe();

    const request = () =>
      this.api.getPage<any>('/api/admission/applications', this.pageIndex, this.pageSize, {
        q: this.listQ || undefined,
        status: this.listStatus || undefined,
        sortBy: this.sortBy || undefined,
        sortDir: this.sortDir || undefined,
      });

    const apply = (p: PageResult<any>) => {
      if (generation !== this.listLoadGeneration) {
        return;
      }
      this.page = p;
      this.applications = p.items || [];
      this.searching = false;
      this.cdr.markForCheck();
    };

    this.listLoadSub = request().subscribe({
      next: (p) => {
        apply(p);
        if (!settleRetry || generation !== this.listLoadGeneration) {
          return;
        }
        // One delayed refresh after headers/branch catch up (same idea as dashboard KPI retry).
        this.listLoadSub = timer(900).subscribe(() => {
          if (generation !== this.listLoadGeneration) {
            return;
          }
          this.searching = true;
          this.cdr.markForCheck();
          this.listLoadSub = request().subscribe({
            next: (p2) => apply(p2),
            error: () => {
              if (generation !== this.listLoadGeneration) {
                return;
              }
              this.searching = false;
              this.cdr.markForCheck();
            },
          });
        });
      },
      error: (err) => {
        if (generation !== this.listLoadGeneration) {
          return;
        }
        this.searching = false;
        this.error = err?.error?.message ?? 'Failed to load applications';
        this.cdr.markForCheck();
        if (!settleRetry) {
          return;
        }
        this.listLoadSub = timer(900).subscribe(() => {
          if (generation !== this.listLoadGeneration) {
            return;
          }
          this.searching = true;
          this.cdr.markForCheck();
          this.listLoadSub = request().subscribe({
            next: (p2) => apply(p2),
            error: (err2) => {
              if (generation !== this.listLoadGeneration) {
                return;
              }
              this.searching = false;
              this.error = err2?.error?.message ?? this.error;
              this.cdr.markForCheck();
            },
          });
        });
      },
    });
  }

  private clearApplicationsList(): void {
    this.applications = [];
    this.page = {
      items: [],
      page: this.pageIndex,
      size: this.pageSize,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
    };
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

  get hasActiveFilters(): boolean {
    return !!this.listQ?.trim() || !!this.listStatus;
  }

  clearListFilters(): void {
    this.listQ = '';
    this.listStatus = '';
    this.applyListToolbarDefaults(true);
    this.pageIndex = 0;
    this.loadApplications();
  }

  onPageChange(index: number): void {
    this.pageIndex = index;
    this.loadApplications();
  }

  isSortableColumn(key: string): boolean {
    const col = this.listColumns.find((c) => c.key === key);
    if (col?.sortable) {
      return true;
    }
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
    this.loadApplications();
  }

  sortIndicator(key: string): string {
    return headerSortIndicator(this.sortBy, this.sortDir, key);
  }

  submit(): void {
    if (this.submitLocked || this.submitting) {
      return;
    }

    this.error = '';
    this.statusMsg = '';
    this.fieldErrors = {};

    if (!this.validateForm()) {
      this.error = 'Please fix the highlighted fields before submitting.';
      return;
    }

    const answers = this.normalizeAnswers();
    const fingerprint = this.fingerprint(answers);
    const now = Date.now();
    if (
      !this.editingId &&
      fingerprint === this.lastSubmitFingerprint &&
      now - this.lastSubmitAt < 15000
    ) {
      this.error =
        'This application was already submitted a moment ago. Check the inbox to avoid duplicates.';
      return;
    }

    this.submitLocked = true;
    this.submitting = true;
    this.statusMsg = this.editingId
      ? 'Saving changes… please wait.'
      : 'Saving application… please wait. Do not click Submit again.';

    const checklistDocs = documentsFromAnswers(this.formDefinition, answers);
    const documents: Array<Record<string, unknown>> = [...checklistDocs];
    if (this.paperName) {
      documents.push({
        fileName: this.paperName,
        mediaType: this.paperType || 'text/plain',
      });
    }
    const payload = {
      formKey: this.formKey,
      formVersion: this.formVersion,
      workflowKey: this.workflowKey,
      answers,
      documents,
      clientRequestId: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
    };

    const req = this.editingId
      ? this.api.put<any>(`/api/admission/applications/${this.editingId}`, payload)
      : this.api.post<any>('/api/admission/applications', payload);

    req.subscribe({
      next: (app) => {
        this.lastSubmitFingerprint = fingerprint;
        this.lastSubmitAt = Date.now();
        const wasEdit = !!this.editingId;
        // Clear busy UI before any navigation so Processing banners do not stick.
        this.submitting = false;
        this.submitLocked = false;
        this.editingId = null;
        this.formOpen = false;
        this.resetAnswers();
        this.statusMsg = wasEdit
          ? 'Application details updated successfully.'
          : `Application saved successfully${app?.id ? ` (${app.id})` : ''}.`;
        this.cdr.detectChanges();
        this.pageIndex = 0;
        this.loadApplications();
        const target = app?.id ? { id: app.id } : {};
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: target,
          replaceUrl: true,
        });
      },
      error: (err) => {
        this.submitting = false;
        this.submitLocked = false;
        this.statusMsg = '';
        const message =
          err?.error?.message ?? (this.editingId ? 'Update failed' : 'Submit failed');
        this.error = message;
        this.applyServerValidationToFields(message);
        this.cdr.detectChanges();
      },
    });
  }

  /** Map server "Mandatory field missing: Full Name" onto the matching form field. */
  private applyServerValidationToFields(message: string): void {
    const m = /Mandatory field missing:\s*(.+)$/i.exec(String(message || '').trim());
    if (!m) return;
    const label = m[1].trim().toLowerCase();
    const field = this.fields.find(
      (f) =>
        f.label.trim().toLowerCase() === label ||
        f.key.toLowerCase() === label.replace(/\s+/g, ''),
    );
    if (!field) return;
    this.fieldErrors = {
      ...this.fieldErrors,
      [field.key]: `${field.label} is required`,
    };
  }

  select(app: any): void {
    this.closeActionsMenu();
    this.openView(app);
  }

  /** AM-9 / D8 — create, edit, act, register export need MANAGE_ADMISSIONS (or campus admin). */
  get canManageAdmissions(): boolean {
    return canManageAdmissions(this.auth.getRole(), this.auth.getPermissions());
  }

  canEditApp(app: any): boolean {
    // Applicant details can be corrected for any status when the staffer may manage admissions.
    if (!app?.id || !this.canManageAdmissions) {
      return false;
    }
    return app.editable !== false;
  }

  canRunAction(action: 'APPROVE' | 'REJECT' | 'REQUEST_INFO' | 'RESUME'): boolean {
    if (!this.canManageAdmissions) {
      return false;
    }
    if (!this.selected || this.submitting || this.submitLocked) {
      return false;
    }
    if (this.selected.terminal) {
      return false;
    }
    const allowed: string[] = this.selected.allowedActions ?? [];
    if (allowed.length) {
      return allowed.includes(action);
    }
    return !!this.selected.canAct;
  }

  act(action: 'APPROVE' | 'REJECT' | 'REQUEST_INFO' | 'RESUME'): void {
    if (!this.selectedId || !this.canRunAction(action)) {
      return;
    }
    if (action === 'APPROVE') {
      const missing = missingRequiredLabels(this.selectedChecklist());
      if (missing.length) {
        this.error =
          'Required documents missing before approve: ' + missing.join(', ') + '. Edit the application to upload them.';
        return;
      }
    }
    this.submitting = true;
    this.submitLocked = true;
    const labels: Record<string, string> = {
      APPROVE: 'Approving',
      REJECT: 'Rejecting',
      REQUEST_INFO: 'Requesting info',
      RESUME: 'Resuming',
    };
    this.statusMsg = `${labels[action] ?? 'Processing'}… please wait.`;
    this.error = '';
    this.api
      .post<any>(`/api/admission/applications/${this.selectedId}/actions`, {
        action,
        comment: this.actionComment || undefined,
      })
      .subscribe({
        next: (app) => {
          this.submitting = false;
          this.submitLocked = false;
          this.statusMsg = `Action ${action} completed.`;
          this.selected = app;
          this.actionComment = '';
          this.loadApplications();
        },
        error: (err) => {
          this.submitting = false;
          this.submitLocked = false;
          this.statusMsg = '';
          this.error = err?.error?.message ?? 'Action failed';
        },
      });
  }

  /** AM-7 — checklist rows for the open application (form metadata + stored docs). */
  selectedChecklist(): ChecklistDocMeta[] {
    return resolveChecklistStatus(
      this.formDefinition,
      this.selected?.documentChecklist,
      this.selected?.documents,
    );
  }

  checklistComplete(): boolean {
    return missingRequiredLabels(this.selectedChecklist()).length === 0;
  }

  downloadChecklistDoc(row: ChecklistDocMeta): void {
    if (!this.selectedId || !row?.fieldKey) return;
    const path =
      row.downloadPath ||
      `/api/admission/applications/${this.selectedId}/documents/${row.fieldKey}`;
    this.api.getBlob(path).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = row.fileName || `${row.fieldKey}`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (err) => (this.error = err?.error?.message ?? 'Document download failed'),
    });
  }

  attachmentLabel(value: unknown): string {
    return attachmentDisplayName(value);
  }

  downloadOfferLetter(): void {
    if (!this.selectedId) {
      return;
    }
    this.api.getBlob(`/api/admission/applications/${this.selectedId}/offer-letter`).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `offer-letter-${this.selectedId}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (err) => (this.error = err?.error?.message ?? 'Offer letter download failed'),
    });
  }

  downloadRegister(format: 'PDF' | 'EXCEL' | 'CSV' = 'PDF'): void {
    const qs = new URLSearchParams();
    if (this.listStatus) qs.set('status', this.listStatus);
    if (this.listQ) qs.set('q', this.listQ);
    qs.set('format', format);
    this.api.get<any>(`/api/admission/register?${qs.toString()}`).subscribe({
      next: (res) => {
        const b64 = String(res?.contentBase64 || '');
        if (!b64) {
          this.error = 'Register export returned empty content';
          return;
        }
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: res.contentType || 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download =
          res.fileName ||
          `admission-register.${format === 'EXCEL' ? 'xlsx' : format.toLowerCase()}`;
        a.click();
        URL.revokeObjectURL(url);
        this.statusMsg = `Admission register (${format}) downloaded`;
      },
      error: (err) => (this.error = err?.error?.message ?? 'Register export failed'),
    });
  }

  selectFormSection(id: string): void {
    this.activeFormSectionId = id;
  }

  visibleFormSections(): Array<{ id: string; title: string }> {
    return this.formSections.filter((s) => this.sectionFields(s.id).length > 0);
  }

  latestApproveDelivery(): any[] {
    const intents = this.selected?.notificationIntents ?? [];
    for (let i = intents.length - 1; i >= 0; i--) {
      if (intents[i]?.intent === 'ADMISSION_APPROVED') {
        return intents[i].delivery ?? [];
      }
    }
    return [];
  }

  answer(app: any, key: string): string {
    return this.formatAnswer(app?.answers?.[key]);
  }

  imagePreview(key: string): string {
    return this.imagePreviewFrom({ answers: this.answers }, key);
  }

  imagePreviewFrom(app: any, key: string): string {
    const value = String(app?.answers?.[key] ?? '');
    return value.startsWith('data:image/') ? value : '';
  }

  imageHelp(field: FormField): string {
    const key = field.key.toLowerCase();
    if (key === 'photo' || key === 'studentphoto' || field.label.toLowerCase().includes('photo')) {
      return "Upload a recent passport-size photograph. This photo will be used for the student's ID Card, Admit Card and other school documents.";
    }
    return 'JPG, JPEG, PNG, or WebP. Large photos are resized to fit the student record.';
  }

  onImageSelected(field: FormField, ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const type = (file.type || '').toLowerCase();
    const namedOk = /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(type) && !namedOk) {
      this.fieldErrors = { ...this.fieldErrors, [field.key]: 'Use JPG, JPEG, PNG, or WebP' };
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      this.fieldErrors = { ...this.fieldErrors, [field.key]: 'Photo must be 8 MB or smaller' };
      return;
    }
    void this.readStudentPhoto(file)
      .then((dataUrl) => {
        this.answers[field.key] = dataUrl;
        const next = { ...this.fieldErrors };
        delete next[field.key];
        this.fieldErrors = next;
        this.cdr.markForCheck();
      })
      .catch((message: string) => {
        this.fieldErrors = { ...this.fieldErrors, [field.key]: message };
        this.cdr.markForCheck();
      });
  }

  /** Fit the photograph under the student vault limit without stretching it. */
  private readStudentPhoto(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        if (img.width < 120 || img.height < 120) {
          reject('Photo must be at least 120 pixels on each side');
          return;
        }
        const maxSide = 800;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject('Could not read that image');
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        if (dataUrl.length > 700_000) {
          const smaller = canvas.toDataURL('image/jpeg', 0.62);
          if (smaller.length > 700_000) {
            reject('Photo is still too large after compression. Use a smaller image.');
            return;
          }
          resolve(smaller);
          return;
        }
        resolve(dataUrl);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject('Could not read that image');
      };
      img.src = url;
    });
  }

  clearImage(field: FormField): void {
    this.answers[field.key] = '';
    const next = { ...this.fieldErrors };
    delete next[field.key];
    this.fieldErrors = next;
  }

  /** Normalize class labels for the list (Grade 10-B, Grade 9, IV, …). */
  formatClass(app: any): string {
    const fromPartsGrade = this.formatAnswer(app?.answers?.classGrade ?? app?.answers?.grade);
    const fromPartsSection = this.formatAnswer(
      app?.answers?.sectionLetter ?? app?.answers?.section ?? app?.answers?.sectionName,
    );
    if (fromPartsGrade !== '—' && fromPartsSection !== '—') {
      return this.classAppliedLabel(fromPartsGrade, fromPartsSection);
    }
    if (fromPartsGrade !== '—') {
      return `${this.terminology.term('class')} ${fromPartsGrade}`;
    }

    const raw = this.formatAnswer(app?.answers?.classApplied ?? app?.answers?.classSection);
    if (raw === '—') return '—';

    const parsed = parseClassLabel(raw);
    if (parsed) {
      return this.classAppliedLabel(parsed.grade, parsed.section);
    }
    if (/^\d{1,2}$/.test(raw.trim())) {
      return `${this.terminology.term('class')} ${raw.trim()}`;
    }
    // Roman / free-text class names (e.g. IV, Nursery)
    return raw;
  }

  /** Compact mobile for table: 88007 06661 */
  formatMobile(app: any): string {
    const raw = this.answer(app, 'mobile').replace(/\D/g, '');
    if (!raw || raw === '') {
      const fallback = this.answer(app, 'mobile');
      return fallback === '—' ? '—' : fallback;
    }
    if (raw.length === 10) {
      return `${raw.slice(0, 5)} ${raw.slice(5)}`;
    }
    return this.answer(app, 'mobile');
  }

  firstAnswer(app: any, ...keys: string[]): string {
    for (const key of keys) {
      const raw = app?.answers?.[key];
      if (raw === true) return 'Yes';
      if (raw === false) continue;
      if (raw != null && String(raw).trim() !== '') {
        return this.formatAnswer(raw);
      }
    }
    return '—';
  }

  private formatAnswer(v: unknown): string {
    if (v === true) return 'Yes';
    if (v === false) return 'No';
    if (v == null || String(v).trim() === '') return '—';
    const text = String(v);
    if (text.startsWith('data:image/')) return 'Photo uploaded';
    return text;
  }

  applicantName(app: any): string {
    const name = this.firstAnswer(app, 'fullName', 'studentName');
    return name === '—' ? String(app?.id || '—') : name;
  }

  statusLabel(status: unknown, fallbackLabel?: unknown): string {
    if (fallbackLabel != null && String(fallbackLabel).trim()) {
      return String(fallbackLabel);
    }
    const s = String(status || '')
      .trim()
      .toUpperCase();
    if (s === 'APPROVED') return 'Approved';
    if (s === 'REJECTED') return 'Rejected';
    if (s === 'IN_PROGRESS') return 'Under review';
    if (s === 'INFO_REQUESTED') return 'More information needed';
    return String(status || '—');
  }

  statusClass(status: unknown): string {
    const s = String(status || '')
      .trim()
      .toUpperCase();
    if (s === 'APPROVED') return 'badge badge-ok';
    if (s === 'REJECTED') return 'badge badge-bad';
    if (s === 'IN_PROGRESS') return 'badge badge-progress';
    if (s === 'INFO_REQUESTED') return 'badge badge-warn';
    return 'badge';
  }

  formatWhen(raw: unknown): string {
    if (!raw) return '—';
    const d = new Date(String(raw));
    if (Number.isNaN(d.getTime())) return String(raw);
    // Compact, stable list format: 24 Jul 2026, 00:38
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }

  formatListDate(raw: unknown): string {
    if (!raw) return '—';
    const d = new Date(String(raw));
    if (Number.isNaN(d.getTime())) return String(raw);
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  fieldInvalid(key: string): boolean {
    return !!this.fieldErrors[key];
  }

  clearFieldError(key: string): void {
    if (this.fieldErrors[key]) {
      const next = { ...this.fieldErrors };
      delete next[key];
      this.fieldErrors = next;
    }
  }

  isClassField(key: string): boolean {
    return isClassAppliedKey(key);
  }

  /** Filtered class list for the searchable Class dropdown. */
  get filteredClassOptions(): AcademicClassOption[] {
    const q = this.classQuery.trim().toLowerCase();
    const list = !q
      ? this.academicClasses
      : this.academicClasses.filter((row) => row.name.toLowerCase().includes(q));
    // Keep the current selection visible even if it falls outside the active search filter.
    if (
      this.classGrade &&
      !list.some((row) => row.name.toLowerCase() === this.classGrade.toLowerCase())
    ) {
      const selected = this.academicClasses.find(
        (row) => row.name.toLowerCase() === this.classGrade.toLowerCase(),
      );
      if (selected) return [selected, ...list];
    }
    return list;
  }

  /** Sections available for the currently selected class only. */
  get sectionChoicesForSelectedClass(): AcademicSectionOption[] {
    return sectionOptionsForClass(this.academicSectionsRaw, this.academicClasses, this.classGrade);
  }

  get classFieldMandatory(): boolean {
    const classField = this.fields.find((f) => isClassAppliedKey(f.key) && f.enabled !== false);
    return !!classField?.mandatory;
  }

  /** D2a — section required when selected class has ≥1 ACTIVE section and Class Applied is mandatory. */
  get sectionFieldMandatory(): boolean {
    return (
      this.classFieldMandatory &&
      sectionRequiredForClassEnrollment(
        this.academicSectionsRaw,
        this.academicClasses,
        this.classGrade,
      )
    );
  }

  /** D2a — selected class has 0 ACTIVE sections → direct class enrollment. */
  get classOnlyEnrollment(): boolean {
    return (
      !!String(this.classGrade || '').trim() &&
      !sectionRequiredForClassEnrollment(
        this.academicSectionsRaw,
        this.academicClasses,
        this.classGrade,
      )
    );
  }

  /** CSR-6 — shared D2a help copy for the section picker empty/optional state. */
  classOnlyEnrollmentHint(): string {
    return classOnlyEnrollmentHelp(this.terminology.term('class'), this.terminology.term('section'));
  }

  selectClassGrade(grade: string): void {
    const next = String(grade || '').trim();
    const changed = next !== this.classGrade;
    this.classGrade = next;
    if (changed) {
      // Dependent field: always reset section when class changes.
      this.classSectionLetter = '';
      this.clearFieldError('sectionLetter');
    }
    this.syncClassAppliedAnswer();
  }

  selectClassSection(section: string): void {
    if (!this.classGrade) {
      return;
    }
    this.classSectionLetter = String(section || '').trim();
    this.syncClassAppliedAnswer();
  }

  classAppliedLabel(grade = this.classGrade, section = this.classSectionLetter): string {
    const sections = sectionOptionsForClass(this.academicSectionsRaw, this.academicClasses, grade);
    const matched = sections.find(
      (row) => row.name.toLowerCase() === String(section || '').trim().toLowerCase(),
    );
    const allowClassOnly =
      !!String(grade || '').trim() &&
      !sectionRequiredForClassEnrollment(this.academicSectionsRaw, this.academicClasses, grade);
    return appliedClassSectionLabel(grade, section, {
      studentLabel: matched?.studentLabel,
      classNoun: this.terminology.term('class'),
      allowClassOnly,
    });
  }

  private syncClassAppliedAnswer(): void {
    const label = this.classAppliedLabel();
    this.answers = { ...this.answers };
    for (const f of this.fields) {
      if (!this.isClassField(f.key)) continue;
      this.answers[f.key] = label;
      this.clearFieldError(f.key);
    }
    this.answers['classGrade'] = this.classGrade;
    if (this.classSectionLetter) {
      this.answers['sectionLetter'] = this.classSectionLetter;
      this.answers['section'] = this.classSectionLetter;
    } else {
      // CSR-2 / D2a — persist empty/NULL section for class-only enrollment.
      delete this.answers['sectionLetter'];
      delete this.answers['section'];
    }
    this.clearFieldError('classGrade');
    this.clearFieldError('sectionLetter');
    this.clearFieldError('classApplied');
  }

  /** Grade/section part keys are written by the class picker — hide as standalone inputs. */
  isClassPartField(key: string): boolean {
    return isClassPartKey(key);
  }

  private resetClassPicker(): void {
    this.classGrade = '';
    this.classSectionLetter = '';
    this.classQuery = '';
    this.answers = { ...this.answers };
    for (const f of this.fields) {
      if (this.isClassField(f.key)) {
        this.answers[f.key] = '';
      }
    }
  }

  private loadClassOptions(): void {
    this.classOptionsLoading = true;
    this.classOptionsError = '';
    let loadFailed = false;
    forkJoin({
      sections: this.api.get<any[]>('/api/academic/sections').pipe(
        catchError(() => {
          loadFailed = true;
          return of([]);
        }),
      ),
      classes: this.api.get<any[]>('/api/academic/classes').pipe(
        catchError(() => {
          loadFailed = true;
          return of([]);
        }),
      ),
    }).subscribe({
      next: ({ sections, classes }) => {
        this.academicSectionsRaw = Array.isArray(sections) ? sections : [];
        this.academicClasses = classOptionsFromAcademic(classes);
        this.classOptionsLoading = false;
        if (loadFailed) {
          this.classOptionsError =
            'Could not load Class Applied options. Retry to refresh classes and sections.';
        } else if (!this.academicClasses.length) {
          this.classOptionsError = 'No classes are configured for this campus yet.';
        } else {
          this.classOptionsError = '';
        }
        // Re-resolve selection once options arrive (edit / race with form hydrate / campus reload).
        if (this.classGrade || this.answers['classApplied'] || this.answers['classGrade']) {
          this.hydrateClassPickerFromAnswers(this.answers as Record<string, unknown>);
        }
        // CSM-4 / D4: after reload, drop deactivated class/section from the picker.
        const reconciled = reconcileAdmissionClassPicker({
          classGrade: this.classGrade,
          sectionLetter: this.classSectionLetter,
          classes: this.academicClasses,
          sections: this.academicSectionsRaw,
        });
        if (reconciled.changed) {
          this.classGrade = reconciled.classGrade;
          this.classSectionLetter = reconciled.sectionLetter;
          this.syncClassAppliedAnswer();
        }
      },
      error: () => {
        this.classOptionsLoading = false;
        this.classOptionsError = 'Could not load Class Applied options. Retry to try again.';
      },
    });
  }

  retryClassOptions(): void {
    this.loadClassOptions();
  }

  currentRole(): string {
    return (this.auth.getRole() || '').toUpperCase();
  }

  private validateForm(): boolean {
    // Keep age in sync before mandatory/range checks (rules still use application.age).
    this.syncAgeFromDob();

    const errors: Record<string, string> = {};

    // Host-owned class picker (hidden from sf-dynamic-form). CSR-2 / D2a:
    // require section only when the selected class has ≥1 ACTIVE section.
    if (this.showClassPicker()) {
      const classField = this.fields.find((f) => isClassAppliedKey(f.key) && f.enabled !== false);
      const enrollment = validateClassSectionEnrollment({
        className: this.classGrade,
        sectionName: this.classSectionLetter,
        classMandatory: !!classField?.mandatory,
        sections: this.academicSectionsRaw,
        classes: this.academicClasses,
        classNoun: this.terminology.term('class'),
        sectionNoun: this.terminology.term('section'),
      });
      if (enrollment.classError) {
        errors['classGrade'] = enrollment.classError;
        if (classField) {
          errors[classField.key] = `${classField.label} is required`;
          errors['classApplied'] = errors[classField.key];
        }
      } else if (enrollment.sectionError) {
        errors['sectionLetter'] = enrollment.sectionError;
        if (classField) {
          errors[classField.key] = `${classField.label} is required`;
          errors['classApplied'] = errors[classField.key];
        }
      }
    }

    // Visible tabs via engine; D10 also validates the full pre-layout definition.
    const engineOk = this.dynamicForm?.runValidation() ?? true;
    if (this.dynamicForm) {
      Object.assign(errors, this.dynamicForm.errors || {});
    }
    Object.assign(errors, validateFullFormDefinition(this.formDefinition, this.answers));

    // Extra DOB / age range checks kept from the desk UX.
    for (const f of this.fields) {
      if (f.enabled === false) continue;
      const raw = this.answers[f.key];
      const value = raw == null ? '' : String(raw).trim();
      if (!value) continue;
      if (this.isDobKey(f.key)) {
        const age = this.ageYearsFromDob(value);
        if (age == null) {
          errors[f.key] = 'Enter a valid date of birth (not in the future)';
        }
      }
      if (f.type === 'NUMBER' && this.isAgeKey(f.key)) {
        const n = Number(value);
        if (!Number.isNaN(n) && (n < 3 || n > 25)) {
          errors[f.key] = 'Age must be between 3 and 25';
        }
      }
    }

    this.fieldErrors = errors;
    return engineOk && Object.keys(errors).length === 0;
  }

  private fingerprint(answers: Record<string, unknown>): string {
    const keys = ['fullName', 'mobile', 'email', 'classApplied', 'age', 'dateOfBirth'];
    return keys.map((k) => String(answers[k] ?? '').trim().toLowerCase()).join('|');
  }

  paperName = '';
  paperType = '';
  suggestions: Record<string, string> = {};
  suggestionNote = '';

  onAdmissionPaper(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    this.paperName = file.name;
    this.paperType = file.type || 'application/octet-stream';
    this.suggestions = {};
    this.suggestionNote = 'Reading the paper. Nothing is saved until you submit.';
    const finish = (text: string) => {
      this.api
        .post<any>('/api/admission/applications/suggest-fields', { fileName: file.name, text })
        .subscribe({
          next: (result) => {
            this.suggestions = result?.fields || {};
            this.suggestionNote = Object.keys(this.suggestions).length
              ? 'Suggestions are ready. They are not stored until you submit the application.'
              : 'No fields were recognised. The file stays attached when you submit.';
          },
          error: () => {
            this.suggestions = {};
            this.suggestionNote = 'The paper is attached. Suggestions could not be read. Nothing is saved until you submit.';
          },
        });
    };
    if (file.type.startsWith('text/') || /\.txt$/i.test(file.name)) {
      const reader = new FileReader();
      reader.onload = () => finish(String(reader.result || '').slice(0, 4000));
      reader.onerror = () => finish('');
      reader.readAsText(file);
      return;
    }
    finish('');
  }

  suggestionKeys(): string[] {
    return Object.keys(this.suggestions);
  }

  useSuggestions(): void {
    const next = { ...this.answers };
    for (const [key, value] of Object.entries(this.suggestions)) {
      const current = next[key];
      if (current == null || String(current).trim() === '') {
        next[key] = value;
      }
    }
    this.answers = next;
    this.suggestionNote = 'Suggestions copied into empty fields. Submit the application to store them with the paper.';
  }

  private resetAnswers(): void {
    this.paperName = '';
    this.paperType = '';
    this.suggestions = {};
    this.suggestionNote = '';
    this.answers = blankAnswersFromDefinition(this.formDefinition);
    this.fieldErrors = {};
    this.classGrade = '';
    this.classSectionLetter = '';
    this.classQuery = '';
  }

  private normalizeAnswers(): Record<string, unknown> {
    this.syncAgeFromDob();
    this.syncClassAppliedAnswer();
    const fields = flattenFields(this.formDefinition?.sections);
    const compacted = compactAnswers(fields, this.answers);
    const out: Record<string, unknown> = { ...compacted };
    for (const f of fields) {
      let v = out[f.key] ?? this.answers[f.key];
      if (f.type === 'NUMBER' && v !== '' && v != null && v !== undefined) {
        v = Number(v);
      }
      if (f.type === 'CHECKBOX') {
        v = !!v;
      }
      if (typeof v === 'string') {
        v = v.trim();
      }
      if ((f.key === 'aadhaar' || f.key === 'aadhaarNumber') && typeof v === 'string') {
        v = v.replace(/\D/g, '');
      }
      if (v !== undefined) {
        out[f.key] = v;
      }
    }
    // Always persist grade/section parts even if form keys were added after answers init.
    if (this.classGrade) out['classGrade'] = this.classGrade;
    if (this.classSectionLetter) {
      out['sectionLetter'] = this.classSectionLetter;
      out['section'] = this.classSectionLetter;
    } else {
      // CSR-2 / D2a — omit empty section so backend stores NULL / absent.
      delete out['sectionLetter'];
      delete out['section'];
    }
    return out;
  }

  private extractSections(form: any): Array<{ id: string; title: string }> {
    const sections = form?.sections ?? [];
    return sections.map((section: any, index: number) => ({
      id: String(section.id ?? `section-${index}`),
      title: String(section.title ?? `Section ${index + 1}`),
    }));
  }

  private extractFields(form: any): FormField[] {
    const fields: FormField[] = [];
    const sections = form?.sections ?? [];
    sections.forEach((section: any, index: number) => {
      const sectionId = String(section.id ?? `section-${index}`);
      for (const field of section.fields ?? []) {
        const optionsRaw = field.options ?? field.choices ?? [];
        const options = Array.isArray(optionsRaw)
          ? optionsRaw.map((o: unknown) => String(o)).filter(Boolean)
          : [];
        fields.push({
          key: field.key,
          label: field.label ?? field.key,
          type: String(field.type ?? 'TEXTBOX').toUpperCase(),
          mandatory: !!field.mandatory,
          options,
          sectionId,
          enabled: field?.enabled !== false,
        });
      }
    });
    return fields;
  }
}
