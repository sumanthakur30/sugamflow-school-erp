import { Component, ElementRef, EventEmitter, OnDestroy, OnInit, Output, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription, forkJoin, Observable, of } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { EntitlementsService } from '../../core/entitlements.service';
import {
  DynamicAnswers,
  DynamicFormComponent,
  DynamicFormDefinition,
  flattenFields,
  mergeAnswers,
} from '../../shared/dynamic-form';
import {
  EffectiveFormLayout,
  FORM_STUDENTS_ADMIT,
  FormLayoutConfigService,
} from '../../shared/form-layout';
import { TransportPickerComponent } from '../transport/transport-picker.component';
import { TransportRouteChoicesService } from '../transport/transport-route-choices.service';
import {
  EMPTY_TRANSPORT_SELECTION,
  RouteChoice,
  TransportSelection,
  toAnswers,
} from '../transport/transport-link.util';
import { matchFeeStructure } from '../settings-hub/fee-structure-match';
import { CustomFieldInputComponent } from '../custom-fields/custom-field-input.component';
import {
  CustomFieldDef,
  CustomFieldValue,
  buildCustomPayload,

  isVisible,
  validateCustomValue,
  validateCustomValues,
} from '../custom-fields/custom-field.util';
import {
  ADMIT_MODES,
  AdmitMode,
  AdmitSection,
  DRAFT_FIELDS,
  StudentDraft,
  WIZARD_STEPS,
  draftHasContent,
  draftKey,
  errorsForStep,
  expandAdmitHighlightErrors,
  firstStepWithErrors,
  isAdmitMode,
  parseDraft,
  pickDraftFields,
  quickCoversErrors,
  sectionVisible,
  serializeDraft,
} from './student-wizard.util';
import {
  admitDefinitionFieldKeys,
  applyAnswersToRecord,
  buildStudentAdmitDefinition,
  collectAdmitAnswersFromRecord,
  studentDynamicFormsEnabled,
  syncSameAddressAnswers,
} from './student-dynamic-form.util';
import {
  AdmitWizardStepView,
  applyAdmitFormLayout,
  resolveAdmitWizardSteps,
  sectionVisibleForAdmitLayout,
} from './student-form-layout.util';
import {
  stepFromTabKey,
  tabKeyFromStep,
} from '../../shared/form-layout/form-layout-user-prefs.util';
import { validateFullFormDefinition } from '../../shared/form-layout/form-layout-validation.util';
import {
  AcademicClassChoiceLike,
  AcademicSectionLike,
  classOnlyEnrollmentHelp,
  sectionOptionsForClass,
  sectionRequiredForClassEnrollment,
  validateClassSectionEnrollment,
} from '../../shared/academic/academic-class-choices';
import { isActiveAcademicStatus } from '../../shared/academic/academic-class-order';

const MODE_PREF_KEY = 'sf.admit-mode';

export interface StudentCreated {
  id: string;
  admissionNo: string;
  note?: string;
}

interface NamedRow {
  id: string;
  name: string;
  classId?: string;
  suggested?: boolean;
  sequenceNo?: number;
  status?: string;
}

interface Choice {
  key: string;
  label: string;
}

interface PendingFile {
  type: string;
  fileName: string;
  contentType: string;
  contentBase64: string;
}

@Component({
  selector: 'sf-add-student-panel',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    CustomFieldInputComponent,
    TransportPickerComponent,
    DynamicFormComponent,
  ],
  templateUrl: './add-student-panel.component.html',
  styleUrls: ['../../shared/admin-page.scss', './add-student-panel.component.scss'],
})
export class AddStudentPanelComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly entitlements = inject(EntitlementsService);
  private readonly transportChoices = inject(TransportRouteChoicesService);
  private readonly formLayoutApi = inject(FormLayoutConfigService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private formLayoutSub: Subscription | null = null;
  /** Effective form layout from settings-service; null = fail-soft legacy path. */
  formLayout: EffectiveFormLayout | null = null;
  /** Phase 7 — denser spacing from USER /me prefs. */
  formLayoutCompact = false;
  /** Phase 7 — preferred engine section id for full/TABS mode. */
  preferredAdmitSectionId: string | null = null;
  private admitPrefsRestored = false;

  @ViewChild(DynamicFormComponent) dynamicForm?: DynamicFormComponent;

  @Output() readonly closed = new EventEmitter<void>();
  @Output() readonly created = new EventEmitter<StudentCreated>();

  /** SPM-3: shared Dynamic Form Engine (kill-switch `sf.student-dynamic-forms=0`). */
  readonly useDynamicForms = studentDynamicFormsEnabled();
  admitDefinition: DynamicFormDefinition | null = null;
  admitAnswers: DynamicAnswers = {};

  genders = ['Male', 'Female', 'Other'];
  bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  categories = ['General', 'OBC', 'SC', 'ST', 'EWS', 'Other'];
  readonly nationalities = ['Indian', 'Other'];
  readonly religions = ['Hindu', 'Muslim', 'Christian', 'Sikh', 'Other'];
  readonly motherTongues = ['Hindi', 'English', 'Urdu', 'Sanskrit', 'Other'];
  readonly admissionTypes = ['New', 'Transfer'];
  readonly contacts = [
    { value: 'FATHER', label: 'Father' },
    { value: 'MOTHER', label: 'Mother' },
    { value: 'GUARDIAN', label: 'Guardian' },
  ];
  readonly documentTypes = [
    { type: 'BIRTH_CERTIFICATE', label: 'Birth certificate' },
    { type: 'TRANSFER_CERTIFICATE', label: 'Previous school transfer certificate' },
    { type: 'PREVIOUS_MARKSHEET', label: 'Previous school marksheet' },
    { type: 'OTHER', label: 'Other document' },
  ];

  firstName = '';
  middleName = '';
  lastName = '';
  dateOfBirth = '';
  gender = '';
  bloodGroup = '';
  nationality = 'Indian';
  otherNationality = '';
  religion = '';
  otherReligion = '';
  category = '';
  otherCategory = '';
  motherTongue = '';
  otherMotherTongue = '';
  otherClass = '';
  otherSection = '';
  aadhaar = '';
  photoName = '';
  photoPreview = '';
  private photoFile: PendingFile | null = null;

  admissionDate = '';
  sessionId = '';
  branchId = '';
  className = '';
  classQuery = '';
  section = '';
  sectionQuery = '';
  rollNo = '';
  previousSchool = '';
  previousClass = '';
  previousTcNumber = '';
  admissionType = 'New';
  status = 'ACTIVE';

  fatherName = '';
  fatherMobile = '';
  fatherWhatsapp = '';
  fatherEmail = '';
  fatherOccupation = '';
  fatherEducation = '';
  fatherAadhaar = '';
  motherName = '';
  motherMobile = '';
  motherWhatsapp = '';
  motherEmail = '';
  motherOccupation = '';
  motherEducation = '';
  motherAadhaar = '';
  guardianDifferent = false;
  guardianName = '';
  guardianRelation = '';
  guardianMobile = '';
  guardianEmail = '';
  guardianAddress = '';
  primaryContact = 'FATHER';

  permanentAddress = '';
  permanentAddressLine2 = '';
  permanentState = '';
  permanentDistrict = '';
  permanentCity = '';
  permanentPin = '';
  sameAddress = true;
  address = '';
  addressLine2 = '';
  state = '';
  district = '';
  city = '';
  pinCode = '';

  medicalInfo = '';
  allergies = '';
  emergencyContactName = '';
  emergencyContactNumber = '';
  previousRemarks = '';
  specialInstructions = '';
  documents: PendingFile[] = [];

  feeStructureKey = '';
  concessionKey = '';
  transportRequired = false;
  transportRoute = '';
  transportRouteId = '';
  transportRouteName = '';
  transportStop = '';
  pickupPoint = '';
  dropPoint = '';

  classes: NamedRow[] = [];
  sections: NamedRow[] = [];
  branches: Choice[] = [];
  sessions: Choice[] = [];
  feeStructures: Choice[] = [];
  private structureRows: any[] = [];
  concessions: Choice[] = [];
  routeChoices: RouteChoice[] = [];

  saving = false;
  error = '';
  fieldErrors: Record<string, string> = {};
  readonly today = new Date().toISOString().slice(0, 10);

  readonly modes = ADMIT_MODES;
  mode: AdmitMode = 'wizard';
  step = 1;
  customDefs: CustomFieldDef[] = [];
  customValues: Record<string, CustomFieldValue> = {};
  savedDraft: StudentDraft | null = null;
  private draftTimer: ReturnType<typeof setTimeout> | null = null;

  /** Wizard chrome steps — driven by form-layout effective tabs when available. */
  get steps(): AdmitWizardStepView[] {
    return resolveAdmitWizardSteps(this.formLayout);
  }

  ngOnInit(): void {
    this.admissionDate = this.today;
    this.sessionId = this.auth.getSessionId();
    this.branchId = this.auth.getBranchId();
    const savedMode = localStorage.getItem(MODE_PREF_KEY);
    if (isAdmitMode(savedMode)) {
      this.mode = savedMode;
    }
    this.savedDraft = this.readDraft();
    this.loadFormLayout();
    this.loadChoices();
    this.loadCustomFields();
    this.loadMasterDropdowns();
    this.rebuildAdmitDefinition();
  }

  ngOnDestroy(): void {
    this.formLayoutSub?.unsubscribe();
  }

  private loadFormLayout(): void {
    this.formLayoutSub?.unsubscribe();
    this.formLayoutSub = this.formLayoutApi.effective(FORM_STUDENTS_ADMIT).subscribe((cfg) => {
      this.formLayout = cfg;
      this.formLayoutCompact = !!cfg?.compact;
      if (!this.admitPrefsRestored && this.mode !== 'quick' && cfg?.lastActiveTabKey) {
        this.step = stepFromTabKey(cfg.tabs, cfg.lastActiveTabKey);
        this.preferredAdmitSectionId = cfg.lastActiveTabKey;
        this.admitPrefsRestored = true;
      } else if (cfg?.lastActiveTabKey) {
        this.preferredAdmitSectionId = cfg.lastActiveTabKey;
      }
      const maxStep = this.steps.length || WIZARD_STEPS.length;
      if (this.step > maxStep) {
        this.step = maxStep;
      }
      this.rebuildAdmitDefinition();
    });
  }

  private persistAdmitTabPref(): void {
    if (this.mode === 'quick') return;
    const key = tabKeyFromStep(this.formLayout?.tabs, this.step);
    if (!key) return;
    this.preferredAdmitSectionId = key;
    this.formLayoutApi.scheduleSaveUserPrefs(FORM_STUDENTS_ADMIT, { lastActiveTabKey: key });
  }

  onAdmitActiveSectionChange(index: number): void {
    if (this.mode !== 'full' || !this.admitDefinition?.sections?.length) return;
    const section = this.admitDefinition.sections[index];
    const key = section?.id || null;
    if (!key) return;
    this.preferredAdmitSectionId = key;
    this.formLayoutApi.scheduleSaveUserPrefs(FORM_STUDENTS_ADMIT, { lastActiveTabKey: key });
  }

  setFormLayoutCompact(value: boolean): void {
    this.formLayoutCompact = !!value;
    this.formLayoutApi.scheduleSaveUserPrefs(FORM_STUDENTS_ADMIT, {
      compact: this.formLayoutCompact,
    });
  }

  /** Rebuild engine sections for current mode/step and master dropdown options. */
  rebuildAdmitDefinition(): void {
    if (!this.useDynamicForms) {
      this.admitDefinition = null;
      return;
    }
    const opts = {
      step: this.step,
      genders: this.genders,
      bloodGroups: this.bloodGroups,
      categories: this.categories,
      nationalities: this.nationalities,
      religions: this.religions,
      motherTongues: this.motherTongues,
      admissionTypes: this.admissionTypes,
      contacts: this.contacts,
    };
    if (this.formLayout?.tabs?.length && this.mode !== 'quick') {
      // Build full section pool, then apply registry tabs (D5: TABS for full).
      const base = buildStudentAdmitDefinition('full', opts);
      this.admitDefinition = applyAdmitFormLayout(base, this.mode, this.step, this.formLayout);
    } else {
      this.admitDefinition = buildStudentAdmitDefinition(this.mode, opts);
    }
    this.syncAdmitAnswersFromProps();
  }

  private syncAdmitAnswersFromProps(): void {
    if (!this.admitDefinition) return;
    const keys = admitDefinitionFieldKeys(this.admitDefinition);
    const fromProps = this as unknown as Record<string, unknown>;
    const current = mergeAnswers(
      flattenFields(this.admitDefinition.sections),
      Object.fromEntries(keys.map((key) => [key, fromProps[key]])),
    );
    this.admitAnswers = { ...this.admitAnswers, ...current };
  }

  onAdmitAnswersChange(next: DynamicAnswers): void {
    const synced = syncSameAddressAnswers(next);
    this.admitAnswers = { ...this.admitAnswers, ...synced };
    applyAnswersToRecord(this as unknown as Record<string, unknown>, synced);
    this.scheduleDraft();
  }

  onAdmitErrorsChange(errors: Record<string, string>): void {
    const next = { ...this.fieldErrors };
    for (const key of admitDefinitionFieldKeys(this.admitDefinition)) {
      delete next[key];
    }
    this.fieldErrors = { ...next, ...errors };
  }

  private loadMasterDropdowns(): void {
    this.api.get<any>('/api/config/modules/masters').subscribe({
      next: (doc) => {
        const s = doc?.settings || {};
        if (Array.isArray(s.genders) && s.genders.length) {
          this.genders = s.genders.map(String);
        }
        if (Array.isArray(s.bloodGroups) && s.bloodGroups.length) {
          this.bloodGroups = s.bloodGroups.map(String);
        }
        if (Array.isArray(s.categories) && s.categories.length) {
          this.categories = s.categories.map(String);
        }
        this.rebuildAdmitDefinition();
      },
      error: () => undefined,
    });
  }

  show(section: AdmitSection): boolean {
    if (this.formLayout?.tabs?.length) {
      return sectionVisibleForAdmitLayout(this.mode, this.step, section, this.formLayout);
    }
    return sectionVisible(this.mode, this.step, section);
  }

  get isQuick(): boolean {
    return this.mode === 'quick';
  }

  get lastStep(): boolean {
    return this.mode !== 'wizard' || this.step === this.steps.length;
  }

  setMode(mode: AdmitMode): void {
    this.mode = mode;
    this.error = '';
    this.fieldErrors = {};
    localStorage.setItem(MODE_PREF_KEY, mode);
    this.rebuildAdmitDefinition();
    this.scheduleDraft();
  }

  goToStep(step: number): void {
    if (step < this.step) {
      this.step = step;
      this.error = '';
      this.rebuildAdmitDefinition();
      this.scheduleDraft();
      this.persistAdmitTabPref();
    }
  }

  next(): void {
    this.syncVisibleAdmitAnswers();
    const dynamicFailed = this.useDynamicForms && this.dynamicForm ? !this.dynamicForm.runValidation() : false;
    const errors = {
      ...errorsForStep(this.validate(), this.step),
      ...(dynamicFailed && this.dynamicForm ? this.dynamicForm.errors : {}),
    };
    if (dynamicFailed || Object.keys(errors).length) {
      this.fieldErrors = expandAdmitHighlightErrors(errors);
      this.error = 'Check the highlighted fields to continue.';
      this.applyAdmitHighlights();
      return;
    }
    this.fieldErrors = {};
    this.error = '';
    this.step = Math.min(this.steps.length, this.step + 1);
    this.rebuildAdmitDefinition();
    this.scheduleDraft();
    this.persistAdmitTabPref();
  }

  back(): void {
    this.step = Math.max(1, this.step - 1);
    this.error = '';
    this.rebuildAdmitDefinition();
    this.scheduleDraft();
    this.persistAdmitTabPref();
  }

  /** Checks one field when the user leaves it, so mistakes show up before Save. */
  onFocusOut(event: FocusEvent): void {
    const target = event.target as HTMLInputElement | null;
    const name = target?.name;
    if (!name || name.endsWith('Query')) return;
    const all = this.validate();
    const next = { ...this.fieldErrors };
    if (all[name]) {
      next[name] = all[name];
    } else {
      delete next[name];
    }
    if (name === 'fatherMobile' || name === 'motherMobile' || name === 'guardianMobile') {
      if (!all['mobile']) delete next['mobile'];
    }
    this.fieldErrors = next;
  }

  setCustom(key: string, value: CustomFieldValue): void {
    this.customValues = { ...this.customValues, [key]: value };
    this.scheduleDraft();
  }

  customBlur(def: CustomFieldDef): void {
    const message = this.customError(def);
    const next = { ...this.fieldErrors };
    if (message) next['cf_' + def.key] = message;
    else delete next['cf_' + def.key];
    this.fieldErrors = next;
  }

  visibleCustom(): CustomFieldDef[] {
    return this.customDefs.filter((def) => isVisible(def, this.customValues));
  }

  get hasCustomFields(): boolean {
    return this.customDefs.length > 0;
  }

  private customError(def: CustomFieldDef): string {
    if (!isVisible(def, this.customValues)) return '';
    return validateCustomValue(def, this.customValues[def.key]);
  }

  private loadCustomFields(): void {
    this.api
      .get<CustomFieldDef[]>('/api/forms/custom-fields?entity=STUDENT')
      .pipe(catchError(() => of([] as CustomFieldDef[])))
      .subscribe((rows) => {
        const role = (this.auth.getRole() || '').toUpperCase().replace(/[\s-]+/g, '_');
        this.customDefs = (rows || [])
          .filter((row) => row.status !== 'ARCHIVED')
          .filter((row) => !(row.editRoles ?? []).length || (row.editRoles ?? []).includes(role))
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        this.customLoaded = true;
        this.restoreCustomDraft();
      });
  }

  private pendingCustomDraft: Record<string, unknown> = {};

  private customLoaded = false;

  private restoreCustomDraft(): void {
    if (!this.customLoaded) return;
    for (const def of this.customDefs) {
      const value = this.pendingCustomDraft[def.key];
      if (value !== undefined && this.customValues[def.key] === undefined) {
        this.customValues = { ...this.customValues, [def.key]: value as CustomFieldValue };
      }
    }
    this.pendingCustomDraft = {};
  }

  private get draftStorageKey(): string {
    return draftKey(this.auth.getOrganizationId(), this.auth.getBranchId());
  }

  private readDraft(): StudentDraft | null {
    try {
      const raw = localStorage.getItem(this.draftStorageKey);
      const draft = parseDraft(raw, Date.now());
      if (raw && !draft) localStorage.removeItem(this.draftStorageKey);
      return draft && draftHasContent(draft.fields, draft.custom) ? draft : null;
    } catch {
      return null;
    }
  }

  scheduleDraft(): void {
    if (this.draftTimer) clearTimeout(this.draftTimer);
    this.draftTimer = setTimeout(() => this.writeDraft(), 800);
  }

  private writeDraft(): void {
    this.draftTimer = null;
    if (this.saving) return;
    const fields = pickDraftFields(this as unknown as Record<string, unknown>);
    const custom: Record<string, unknown> = {};
    for (const def of this.customDefs) {
      const value = this.customValues[def.key];
      const sensitive = def.sensitive ?? ['AADHAAR', 'PEN', 'APAAR', 'SAMAGRA_ID'].includes(def.type);
      if (value !== undefined && value !== '' && !sensitive) custom[def.key] = value;
    }
    try {
      if (!draftHasContent(fields, custom)) {
        localStorage.removeItem(this.draftStorageKey);
        return;
      }
      localStorage.setItem(
        this.draftStorageKey,
        serializeDraft({ savedAt: Date.now(), mode: this.mode, step: this.step, fields, custom }),
      );
    } catch {
      // Storage can be full or blocked; the draft is a convenience only.
    }
  }

  restoreDraft(): void {
    const draft = this.savedDraft;
    if (!draft) return;
    const target = this as unknown as Record<string, unknown>;
    for (const key of DRAFT_FIELDS) {
      if (key in draft.fields) target[key] = draft.fields[key];
    }
    this.mode = draft.mode;
    this.step = draft.step;
    this.pendingCustomDraft = draft.custom;
    this.restoreCustomDraft();
    this.classQuery = '';
    this.sectionQuery = '';
    this.savedDraft = null;
    this.fieldErrors = {};
    this.error = '';
    this.rebuildAdmitDefinition();
  }

  discardDraft(): void {
    if (this.draftTimer) clearTimeout(this.draftTimer);
    this.draftTimer = null;
    this.savedDraft = null;
    try {
      localStorage.removeItem(this.draftStorageKey);
    } catch {
      // Nothing to clear.
    }
  }

  get draftSavedLabel(): string {
    return this.savedDraft ? new Date(this.savedDraft.savedAt).toLocaleString() : '';
  }

  get transportEnabled(): boolean {
    return this.entitlements.isEnabled('FEATURE_TRANSPORT');
  }

  get transportSelection(): TransportSelection {
    return {
      routeId: this.transportRouteId,
      routeKey: this.transportRoute,
      routeName: this.transportRouteName,
      stop: this.transportStop,
    };
  }

  onTransportChange(selection: TransportSelection): void {
    this.transportRouteId = selection.routeId;
    this.transportRoute = selection.routeKey;
    this.transportRouteName = selection.routeName;
    this.transportStop = selection.stop;
  }

  get filteredClasses(): NamedRow[] {
    return this.filterRows(this.classes, this.classQuery);
  }

  get sectionChoices(): NamedRow[] {
    // CSR-2 / CSM-4 — ACTIVE sections for the selected class only (no static A–F seed).
    const options = sectionOptionsForClass(
      this.sections as AcademicSectionLike[],
      this.classesAsAcademic(),
      this.resolvedClass(),
    );
    const rows: NamedRow[] = options.map((row) => ({
      id: row.id,
      name: row.name,
      classId: row.classId,
      status: 'ACTIVE',
    }));
    return this.uniqueNames(this.filterRows(rows, this.sectionQuery));
  }

  /** D2a — section required when selected class has ≥1 ACTIVE section (class is always mandatory here). */
  get sectionFieldMandatory(): boolean {
    return sectionRequiredForClassEnrollment(
      this.sections as AcademicSectionLike[],
      this.classesAsAcademic(),
      this.resolvedClass(),
    );
  }

  /** D2a — 0 ACTIVE sections → enroll directly into the class. */
  get classOnlyEnrollment(): boolean {
    return !!this.resolvedClass() && !this.sectionFieldMandatory;
  }

  /** CSR-6 — shared D2a help copy for the section picker empty/optional state. */
  classOnlyEnrollmentHint(): string {
    return classOnlyEnrollmentHelp('class', 'section');
  }

  onClassChange(): void {
    const names = new Set(this.sectionChoices.map((row) => row.name));
    if (this.section !== '__other__' && !names.has(this.section)) {
      this.section = '';
      this.otherSection = '';
    }
    this.applyStandardFee();
  }

  private classesAsAcademic(): AcademicClassChoiceLike[] {
    return this.classes.map((row) => ({
      id: row.id || null,
      name: row.name,
      sequenceNo: row.sequenceNo ?? null,
      status: row.status || (row.suggested ? 'SUGGESTED' : 'ACTIVE'),
    }));
  }

  private applyStandardFee(): void {
    const className = this.resolvedClass();
    if (!className) {
      return;
    }
    this.feeStructureKey = matchFeeStructure(this.structureRows, className, this.sessionId);
  }

  onSameAddress(): void {
    if (!this.sameAddress) return;
    this.address = this.permanentAddress;
    this.addressLine2 = this.permanentAddressLine2;
    this.state = this.permanentState;
    this.district = this.permanentDistrict;
    this.city = this.permanentCity;
    this.pinCode = this.permanentPin;
  }

  async onPhoto(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.fieldErrors = { ...this.fieldErrors, photo: '' };
    if (!file.type.startsWith('image/')) {
      this.fieldErrors = { ...this.fieldErrors, photo: 'Use a JPG, PNG, or WEBP photo.' };
      return;
    }
    if (file.size > 512 * 1024) {
      this.fieldErrors = { ...this.fieldErrors, photo: 'Photo must be 512 KB or smaller.' };
      return;
    }
    const contentBase64 = await this.readFile(file);
    this.photoFile = {
      type: 'STUDENT_PHOTO',
      fileName: file.name,
      contentType: file.type,
      contentBase64,
    };
    this.photoName = file.name;
    this.photoPreview = contentBase64;
  }

  async onDocument(type: string, event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      this.error = 'Documents must be PDF, JPG, PNG, or WEBP.';
      return;
    }
    if (file.size > 2048 * 1024) {
      this.error = 'Each document must be 2 MB or smaller.';
      return;
    }
    const contentBase64 = await this.readFile(file);
    this.documents = this.documents.filter((item) => item.type !== type);
    this.documents = [
      ...this.documents,
      { type, fileName: file.name, contentType: file.type, contentBase64 },
    ];
    this.error = '';
  }

  documentName(type: string): string {
    return this.documents.find((item) => item.type === type)?.fileName || '';
  }

  save(): void {
    this.error = '';
    this.syncVisibleAdmitAnswers();
    if (this.useDynamicForms && this.dynamicForm) {
      // Visible step/section via engine; D10 also validates the full pre-layout definition.
      this.dynamicForm.runValidation();
    }
    const errors = this.validate();
    if (this.useDynamicForms && this.dynamicForm) {
      Object.assign(errors, this.dynamicForm.errors);
    }
    if (this.useDynamicForms && this.mode !== 'quick') {
      const fullDef = buildStudentAdmitDefinition('full', this.admitChoiceOpts());
      const fullAnswers = syncSameAddressAnswers(
        collectAdmitAnswersFromRecord(this as unknown as Record<string, unknown>, fullDef),
      );
      Object.assign(errors, validateFullFormDefinition(fullDef, fullAnswers));
    }
    const blocking = expandAdmitHighlightErrors(errors);
    this.fieldErrors = blocking;
    if (Object.keys(blocking).length) {
      this.error = 'Check the highlighted fields before saving.';
      if (this.mode === 'quick' && !quickCoversErrors(blocking)) {
        this.mode = 'wizard';
        this.rebuildAdmitDefinition();
      }
      if (this.mode === 'wizard') {
        this.step = firstStepWithErrors(blocking) ?? this.step;
        this.rebuildAdmitDefinition();
      } else if (this.mode === 'full') {
        this.focusAdmitSectionForErrors(blocking);
      }
      this.applyAdmitHighlights();
      return;
    }
    if (this.sameAddress) this.onSameAddress();
    this.saving = true;
    this.prepareAcademic().subscribe({
      next: () => this.postStudent(),
      error: () => {
        this.saving = false;
        this.error = 'The class or section could not be saved.';
      },
    });
  }

  private admitChoiceOpts(): {
    step: number;
    genders: string[];
    bloodGroups: string[];
    categories: string[];
    nationalities: string[];
    religions: string[];
    motherTongues: string[];
    admissionTypes: string[];
    contacts: { value: string; label: string }[];
  } {
    return {
      step: this.step,
      genders: this.genders,
      bloodGroups: this.bloodGroups,
      categories: this.categories,
      nationalities: this.nationalities,
      religions: this.religions,
      motherTongues: this.motherTongues,
      admissionTypes: this.admissionTypes,
      contacts: this.contacts,
    };
  }

  private syncVisibleAdmitAnswers(): void {
    if (!this.useDynamicForms || !this.admitAnswers) return;
    this.admitAnswers = syncSameAddressAnswers(this.admitAnswers);
    applyAnswersToRecord(this as unknown as Record<string, unknown>, this.admitAnswers);
  }

  private focusAdmitSectionForErrors(errors: Record<string, string>): void {
    const keys = Object.keys(errors).filter((key) => !!errors[key]);
    if (!keys.length || !this.admitDefinition?.sections?.length) return;
    const section = this.admitDefinition.sections.find((row) =>
      (row.fields ?? []).some((field) => keys.includes(field.key)),
    );
    if (section?.id) {
      this.preferredAdmitSectionId = section.id;
    }
  }

  /** Push host + full-form errors onto the visible engine fields and scroll to the first one. */
  private applyAdmitHighlights(): void {
    const errors = expandAdmitHighlightErrors(this.fieldErrors);
    this.fieldErrors = errors;
    setTimeout(() => {
      this.dynamicForm?.showErrors(errors);
      const root = this.host.nativeElement;
      const target = root.querySelector(
        '.df-invalid, label.invalid, .field-error',
      ) as HTMLElement | null;
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  private postStudent(): void {
    const mobile = this.contactMobile();
    this.api.post<any>('/api/student/students', this.payload(mobile)).subscribe({
      next: (row) => {
        const id = String(row?.id || '');
        const admissionNo = String(row?.admissionNo || '');
        this.discardDraft();
        this.uploadFiles(id).then(
          () => {
            this.saving = false;
            this.created.emit({ id, admissionNo });
          },
          () => {
            this.saving = false;
            this.created.emit({
              id,
              admissionNo,
              note: ' A document could not be uploaded. Open the student to add it.',
            });
          },
        );
      },
      error: (err) => {
        this.saving = false;
        this.error = err?.error?.message || 'The student was not saved.';
      },
    });
  }

  private loadChoices(): void {
    this.transportChoices.load().subscribe((rows) => (this.routeChoices = rows));
    forkJoin({
      classes: this.api.get<any[]>('/api/academic/class-catalog').pipe(
        catchError(() => this.api.get<any[]>('/api/academic/classes').pipe(catchError(() => of([])))),
      ),
      sections: this.api.get<any[]>('/api/academic/sections').pipe(catchError(() => of([]))),
      branches: this.api.get<any[]>('/api/config/branches').pipe(catchError(() => of([]))),
      sessions: this.api.get<any[]>('/api/student/lifecycle/sessions').pipe(catchError(() => of([]))),
      structures: this.api.get<any[]>('/api/fee/finance/structures').pipe(catchError(() => of([]))),
      concessions: this.api.get<any[]>('/api/fee/finance/concessions').pipe(catchError(() => of([]))),
    }).subscribe((rows) => {
      this.classes = this.named(rows.classes).filter(
        (row) => isActiveAcademicStatus(row.status) || row.suggested,
      );
      this.sections = (rows.sections || [])
        .map((row) => ({
          id: String(row.id || ''),
          name: String(row.name || row.sectionName || '').trim(),
          classId: row.classId ? String(row.classId) : undefined,
          status: String(row.status || 'ACTIVE'),
        }))
        .filter((row) => row.name);
      this.branches = this.choices(rows.branches, ['branchKey', 'code', 'id'], ['name', 'branchKey']);
      if (!this.branches.some((row) => row.key === this.branchId) && this.branchId) {
        this.branches = [{ key: this.branchId, label: this.branchId }, ...this.branches];
      }
      this.sessions = this.choices(rows.sessions, ['definitionKey', 'key'], ['label', 'name', 'definitionKey']);
      if (!this.sessions.some((row) => row.key === this.sessionId) && this.sessionId) {
        this.sessions = [{ key: this.sessionId, label: this.sessionId }, ...this.sessions];
      }
      this.structureRows = rows.structures || [];
      this.feeStructures = this.choices(
        rows.structures,
        ['definitionKey'],
        ['label', 'name', 'definitionKey'],
      );
      this.applyStandardFee();
      this.concessions = this.choices(
        rows.concessions,
        ['definitionKey'],
        ['label', 'name', 'definitionKey'],
      );
    });
  }

  private validate(): Record<string, string> {
    const errors: Record<string, string> = {};
    if (!this.firstName.trim()) errors['firstName'] = 'First name is required.';
    if (!this.lastName.trim()) errors['lastName'] = 'Last name is required.';
    if (!this.dateOfBirth) errors['dateOfBirth'] = 'Date of birth is required.';
    else if (this.dateOfBirth > this.today) errors['dateOfBirth'] = 'Date of birth cannot be a future date.';
    if (!this.gender) errors['gender'] = 'Gender is required.';
    if (!this.resolvedClass()) errors['className'] = 'Class is required.';
    // CSR-2 / D2a — align with Admission: require section when class has ≥1 ACTIVE section.
    const enrollment = validateClassSectionEnrollment({
      className: this.resolvedClass(),
      sectionName: this.resolvedSection(),
      classMandatory: true,
      sections: this.sections as AcademicSectionLike[],
      classes: this.classesAsAcademic(),
    });
    if (enrollment.sectionError) {
      errors['section'] = enrollment.sectionError;
    }
    if (!this.admissionDate) errors['admissionDate'] = 'Admission date is required.';
    if (!this.sessionId) errors['sessionId'] = 'Academic session is required.';
    if (!this.branchId) errors['branchId'] = 'Campus is required.';
    const contactName = this.fatherName.trim() || this.motherName.trim() || (this.guardianDifferent ? this.guardianName.trim() : '');
    if (!contactName) errors['fatherName'] = 'Enter a father, mother, or guardian name.';
    if (!this.contactMobile()) errors['mobile'] = 'Enter a mobile number for the student or a parent.';
    this.checkMobile('fatherMobile', this.fatherMobile, errors);
    this.checkMobile('motherMobile', this.motherMobile, errors);
    this.checkMobile('guardianMobile', this.guardianMobile, errors);
    this.checkMobile('emergencyContactNumber', this.emergencyContactNumber, errors);
    this.checkEmail('fatherEmail', this.fatherEmail, errors);
    this.checkEmail('motherEmail', this.motherEmail, errors);
    this.checkEmail('guardianEmail', this.guardianEmail, errors);
    this.checkAadhaar('aadhaar', this.aadhaar, errors);
    this.checkAadhaar('fatherAadhaar', this.fatherAadhaar, errors);
    this.checkAadhaar('motherAadhaar', this.motherAadhaar, errors);
    this.checkPin('permanentPin', this.permanentPin, errors);
    this.checkPin('pinCode', this.sameAddress ? this.permanentPin : this.pinCode, errors);
    for (const [key, message] of Object.entries(validateCustomValues(this.customDefs, this.customValues))) {
      errors['cf_' + key] = message;
    }
    return errors;
  }

  private payload(mobile: string): Record<string, unknown> {
    return {
      admissionForm: true,
      ...(this.customDefs.length
        ? { customFields: buildCustomPayload(this.customDefs, this.customValues) }
        : {}),
      firstName: this.firstName.trim(),
      middleName: this.middleName.trim(),
      lastName: this.lastName.trim(),
      dateOfBirth: this.dateOfBirth,
      gender: this.gender,
      bloodGroup: this.bloodGroup,
      nationality: this.chosen(this.nationality, this.otherNationality),
      religion: this.chosen(this.religion, this.otherReligion),
      category: this.chosen(this.category, this.otherCategory),
      motherTongue: this.chosen(this.motherTongue, this.otherMotherTongue),
      aadhaar: this.aadhaar.replace(/\D/g, ''),
      admissionDate: this.admissionDate,
      academicSessionId: this.sessionId,
      branchId: this.branchId,
      className: this.resolvedClass(),
      section: this.resolvedSection(),
      rollNo: this.rollNo.trim(),
      previousSchool: this.previousSchool.trim(),
      previousClass: this.previousClass.trim(),
      previousTcNumber: this.previousTcNumber.trim(),
      admissionType: this.admissionType,
      status: this.status,
      fatherName: this.fatherName.trim(),
      fatherMobile: this.fatherMobile.trim(),
      fatherWhatsapp: this.fatherWhatsapp.trim(),
      fatherEmail: this.fatherEmail.trim(),
      fatherOccupation: this.fatherOccupation.trim(),
      fatherEducation: this.fatherEducation.trim(),
      fatherAadhaar: this.fatherAadhaar.replace(/\D/g, ''),
      motherName: this.motherName.trim(),
      motherMobile: this.motherMobile.trim(),
      motherWhatsapp: this.motherWhatsapp.trim(),
      motherEmail: this.motherEmail.trim(),
      motherOccupation: this.motherOccupation.trim(),
      motherEducation: this.motherEducation.trim(),
      motherAadhaar: this.motherAadhaar.replace(/\D/g, ''),
      guardianDifferent: this.guardianDifferent,
      guardianName: this.guardianName.trim(),
      guardianRelation: this.guardianRelation.trim(),
      guardianMobile: this.guardianMobile.trim(),
      guardianEmail: this.guardianEmail.trim(),
      guardianAddress: this.guardianAddress.trim(),
      primaryContact: this.primaryContact,
      permanentAddress: this.permanentAddress.trim(),
      permanentAddressLine2: this.permanentAddressLine2.trim(),
      permanentState: this.permanentState.trim(),
      permanentDistrict: this.permanentDistrict.trim(),
      permanentCity: this.permanentCity.trim(),
      permanentPin: this.permanentPin.trim(),
      sameAddress: this.sameAddress,
      address: this.address.trim(),
      addressLine2: this.addressLine2.trim(),
      state: this.state.trim(),
      district: this.district.trim(),
      city: this.city.trim(),
      pinCode: this.pinCode.trim(),
      medicalInfo: this.medicalInfo.trim(),
      allergies: this.allergies.trim(),
      emergencyContactName: this.emergencyContactName.trim(),
      emergencyContactNumber: this.emergencyContactNumber.trim(),
      previousRemarks: this.previousRemarks.trim(),
      specialInstructions: this.specialInstructions.trim(),
      feeStructureKey: this.feeStructureKey,
      concessionKey: this.concessionKey,
      transportRequired: this.transportRequired,
      ...(this.transportRequired ? toAnswers(this.transportSelection) : toAnswers(EMPTY_TRANSPORT_SELECTION)),
      pickupPoint: this.transportRequired ? this.pickupPoint.trim() : '',
      dropPoint: this.transportRequired ? this.dropPoint.trim() : '',
      mobile,
      parentName: this.fatherName.trim() || this.motherName.trim() || this.guardianName.trim(),
    };
  }

  private contactMobile(): string {
    if (this.primaryContact === 'STUDENT') return this.fatherMobile.trim() || this.motherMobile.trim();
    if (this.primaryContact === 'FATHER' && this.fatherMobile.trim()) return this.fatherMobile.trim();
    if (this.primaryContact === 'MOTHER' && this.motherMobile.trim()) return this.motherMobile.trim();
    if (this.primaryContact === 'GUARDIAN' && this.guardianMobile.trim()) return this.guardianMobile.trim();
    return (
      this.fatherMobile.trim() ||
      this.motherMobile.trim() ||
      this.guardianMobile.trim()
    );
  }

  private async uploadFiles(studentId: string): Promise<void> {
    if (!studentId) return;
    const files = [...(this.photoFile ? [this.photoFile] : []), ...this.documents];
    for (const file of files) {
      await new Promise<void>((resolve, reject) => {
        this.api.post(`/api/student/students/${studentId}/attachments`, file).subscribe({
          next: () => resolve(),
          error: () => reject(new Error('upload')),
        });
      });
    }
  }

  private readFile(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  private chosen(value: string, other: string): string {
    if (value !== 'Other') {
      return value.trim();
    }
    return other.trim();
  }

  resolvedClass(): string {
    return this.className === '__other__' ? this.otherClass.trim() : this.className.trim();
  }

  private resolvedSection(): string {
    return this.section === '__other__' ? this.otherSection.trim() : this.section.trim();
  }

  private uniqueNames(rows: NamedRow[]): NamedRow[] {
    const seen = new Set<string>();
    const out: NamedRow[] = [];
    for (const row of rows) {
      const key = row.name.trim().toLowerCase();
      if (!key || seen.has(key)) {
        continue;
      }
      seen.add(key);
      out.push(row);
    }
    return out;
  }

  private prepareAcademic(): Observable<void> {
    return this.prepareClass().pipe(switchMap(() => this.prepareSection()));
  }

  private prepareClass(): Observable<void> {
    const name = this.resolvedClass();
    if (!name) {
      return of(undefined);
    }
    const row = this.classes.find((item) => item.name === name);
    if (row?.id && !row.suggested) {
      this.className = row.name;
      return of(undefined);
    }
    return this.api.post<any>('/api/academic/classes', { name, sequenceNo: row?.sequenceNo || 0 }).pipe(
      tap((created) => {
        const id = created?.id ? String(created.id) : '';
        const saved = String(created?.name || name);
        this.className = saved;
        const next = { id, name: saved, suggested: false, sequenceNo: row?.sequenceNo || 0 };
        this.classes = this.classes.some((item) => item.name === name || item.name === saved)
          ? this.classes.map((item) => (item.name === name || item.name === saved ? next : item))
          : [...this.classes, next];
      }),
      map(() => undefined),
      catchError(() => {
        this.className = name;
        return of(undefined);
      }),
    );
  }

  private prepareSection(): Observable<void> {
    const name = this.resolvedSection();
    if (!name) {
      return of(undefined);
    }
    const classRow = this.classes.find((item) => item.name === this.resolvedClass());
    const existing = this.sections.find(
      (item) =>
        item.name.trim().toLowerCase() === name.toLowerCase() &&
        (!classRow?.id || !item.classId || item.classId === classRow.id),
    );
    if (existing?.id) {
      this.section = existing.name;
      return of(undefined);
    }
    if (!classRow?.id) {
      this.section = name;
      return of(undefined);
    }
    return this.api.post<any>('/api/academic/sections', { name, classId: classRow.id }).pipe(
      tap((created) => {
        this.section = String(created?.name || name);
        this.sections = [
          ...this.sections,
          { id: created?.id ? String(created.id) : '', name: this.section, classId: classRow.id },
        ];
      }),
      map(() => undefined),
      catchError(() => {
        this.section = name;
        return of(undefined);
      }),
    );
  }

  private named(rows: any[]): NamedRow[] {
    return (rows || [])
      .map((row) => ({
        id: row?.id ? String(row.id) : '',
        name: String(row.name || row.className || '').trim(),
        suggested: row?.suggested === true || row?.status === 'SUGGESTED',
        sequenceNo: Number(row?.sequenceNo) || 0,
        status: String(row?.status || (row?.suggested === true ? 'SUGGESTED' : 'ACTIVE')),
      }))
      .filter((row) => row.name);
  }

  private choices(rows: any[], keyFields: string[], labelFields: string[]): Choice[] {
    return (rows || [])
      .map((row) => {
        const payload = row?.payload && typeof row.payload === 'object' ? row.payload : {};
        const key = keyFields.map((field) => row[field] || payload[field]).find((value) => value);
        const label = labelFields.map((field) => payload[field] || row[field]).find((value) => value);
        return { key: String(key || '').trim(), label: String(label || key || '').trim() };
      })
      .filter((row) => row.key);
  }

  private filterRows(rows: NamedRow[], query: string): NamedRow[] {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => row.name.toLowerCase().includes(q));
  }

  private checkMobile(key: string, value: string, errors: Record<string, string>): void {
    const text = value.trim();
    if (text && !/^[0-9+\-\s]{7,20}$/.test(text)) errors[key] = 'Enter a valid mobile number.';
  }

  private checkEmail(key: string, value: string, errors: Record<string, string>): void {
    const text = value.trim();
    if (text && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) errors[key] = 'Enter a valid email address.';
  }

  private checkAadhaar(key: string, value: string, errors: Record<string, string>): void {
    const digits = value.replace(/\D/g, '');
    if (value.trim() && digits.length !== 12) errors[key] = 'Aadhaar must be 12 digits.';
  }

  private checkPin(key: string, value: string, errors: Record<string, string>): void {
    const text = value.trim();
    if (text && !/^[0-9]{4,10}$/.test(text)) errors[key] = 'Enter a valid PIN code.';
  }
}
