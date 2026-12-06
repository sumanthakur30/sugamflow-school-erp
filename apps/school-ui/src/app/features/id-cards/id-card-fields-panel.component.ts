import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription, catchError, forkJoin, of, switchMap } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { DynamicFormDefinition } from '../../shared/dynamic-form';
import {
  FormVersionSummary,
  draftSaveBody,
  isDraftVersion,
  pickOpenVersion,
} from '../form-builder/form-version.util';
import {
  ADMISSION_FORM_KEY,
  DEFAULT_SHOW_ON_ID_CARD_KEYS,
  DEFAULT_STAFF_SHOW_ON_ID_CARD_KEYS,
  EMPLOYEE_MASTER_FORM_KEY,
  IdCardFieldRow,
  IdCardMockLine,
  MAX_ID_CARD_LINES,
  SAMPLE_ID_CARD_STAFF,
  SAMPLE_ID_CARD_STUDENT,
  STUDENT_MASTER_FORM_KEY,
  advancedFormBuilderHref,
  applyShowOnIdCardFlags,
  composeMockIdCardLines,
  disabledIdCardRows,
  enabledOnCardCount,
  hasAnyIdCardOrder,
  mergeIdCardFieldRows,
  mockCardName,
  moveIdCardRow,
  overLineCap,
  reorderIdCardRows,
  resetShowOnIdCardDefaults,
  setShowOnIdCard,
  toggleableIdCardRows,
} from './id-card-fields.util';
import { fetchIdCardPreviewLines } from './id-card-preview.api';

@Component({
  selector: 'sf-id-card-fields-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './id-card-fields-panel.component.html',
  styleUrls: ['./id-card-fields-panel.component.scss'],
})
export class IdCardFieldsPanelComponent implements OnInit, OnChanges, OnDestroy {
  private readonly api = inject(ApiService);

  /** When false, toggles/save are read-only (D9). */
  @Input() canEdit = false;
  @Input() open = false;
  @Output() closed = new EventEmitter<void>();

  readonly maxLines = MAX_ID_CARD_LINES;
  readonly studentMasterKey = STUDENT_MASTER_FORM_KEY;
  readonly admissionKey = ADMISSION_FORM_KEY;
  readonly employeeMasterKey = EMPLOYEE_MASTER_FORM_KEY;

  subjectTab: 'STUDENT' | 'STAFF' = 'STUDENT';
  /** Active tab rows — never a mixed student+staff list (D3). */
  rows: IdCardFieldRow[] = [];
  private studentRows: IdCardFieldRow[] = [];
  private staffRows: IdCardFieldRow[] = [];
  private liveStudent: DynamicFormDefinition = { formKey: STUDENT_MASTER_FORM_KEY, sections: [] };
  private liveAdmission: DynamicFormDefinition = { formKey: ADMISSION_FORM_KEY, sections: [] };
  private liveEmployee: DynamicFormDefinition = { formKey: EMPLOYEE_MASTER_FORM_KEY, sections: [] };

  loading = signal(false);
  saving = signal(false);
  error = signal('');
  info = signal('');
  dirty = signal(false);
  private studentDirty = false;
  private staffDirty = false;
  private loaded = false;
  private dragFromIndex: number | null = null;
  dragOverIndex: number | null = null;

  /** IC-CFG-3 — server composer preview (falls back to client mock). */
  serverPreviewLines: IdCardMockLine[] | null = null;
  serverPreviewName = '';
  previewSource: 'server' | 'client' = 'client';
  previewUsedFallback = false;
  private previewSub: Subscription | null = null;

  ngOnInit(): void {
    if (this.open) {
      this.ensureLoaded();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['open']?.currentValue === true) {
      this.ensureLoaded();
    }
  }

  ngOnDestroy(): void {
    this.previewSub?.unsubscribe();
  }

  get toggleRows(): IdCardFieldRow[] {
    return toggleableIdCardRows(this.rows);
  }

  get disabledRows(): IdCardFieldRow[] {
    return disabledIdCardRows(this.rows);
  }

  get previewLines(): IdCardMockLine[] {
    if (this.serverPreviewLines?.length) {
      return this.serverPreviewLines;
    }
    return composeMockIdCardLines(
      this.rows,
      this.subjectTab === 'STAFF' ? SAMPLE_ID_CARD_STAFF : SAMPLE_ID_CARD_STUDENT,
    );
  }

  get previewName(): string {
    if (this.serverPreviewName) {
      return this.serverPreviewName;
    }
    return this.subjectTab === 'STAFF'
      ? mockCardName(SAMPLE_ID_CARD_STAFF, 'Staff')
      : mockCardName(SAMPLE_ID_CARD_STUDENT, 'Student');
  }

  get enabledCount(): number {
    return enabledOnCardCount(this.rows);
  }

  get overCap(): boolean {
    return overLineCap(this.rows);
  }

  get hasCustomOrder(): boolean {
    return hasAnyIdCardOrder(this.rows);
  }

  get studentBuilderHref(): string {
    return advancedFormBuilderHref(STUDENT_MASTER_FORM_KEY);
  }

  get admissionBuilderHref(): string {
    return advancedFormBuilderHref(ADMISSION_FORM_KEY);
  }

  get employeeBuilderHref(): string {
    return advancedFormBuilderHref(EMPLOYEE_MASTER_FORM_KEY);
  }

  get formHintKeys(): string {
    return this.subjectTab === 'STAFF'
      ? this.employeeMasterKey
      : `${this.studentMasterKey} / ${this.admissionKey}`;
  }

  close(): void {
    this.closed.emit();
  }

  selectStudentTab(): void {
    if (this.subjectTab === 'STUDENT') {
      return;
    }
    this.persistActiveRows();
    this.subjectTab = 'STUDENT';
    this.rows = this.studentRows;
    this.dirty.set(this.studentDirty);
    this.info.set('');
    this.clearDrag();
    this.refreshServerPreview();
  }

  selectStaffTab(): void {
    if (this.subjectTab === 'STAFF') {
      return;
    }
    this.persistActiveRows();
    this.subjectTab = 'STAFF';
    this.rows = this.staffRows;
    this.dirty.set(this.staffDirty);
    this.info.set('');
    this.clearDrag();
    this.refreshServerPreview();
  }

  toggle(row: IdCardFieldRow, on: boolean): void {
    if (!this.canEdit || this.saving()) {
      return;
    }
    this.rows = setShowOnIdCard(this.rows, row.key, on);
    this.markDirty();
    this.info.set('');
    this.refreshServerPreview();
  }

  moveRow(row: IdCardFieldRow, delta: -1 | 1): void {
    if (!this.canEdit || this.saving()) {
      return;
    }
    const next = moveIdCardRow(this.rows, row.key, delta);
    if (next === this.rows) {
      return;
    }
    this.rows = next;
    this.markDirty();
    this.info.set('');
    this.refreshServerPreview();
  }

  onDragStart(index: number, event: DragEvent): void {
    if (!this.canEdit || this.saving()) {
      event.preventDefault();
      return;
    }
    this.dragFromIndex = index;
    event.dataTransfer?.setData('text/plain', String(index));
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
    }
  }

  onDragOver(index: number, event: DragEvent): void {
    if (!this.canEdit || this.dragFromIndex == null) {
      return;
    }
    event.preventDefault();
    this.dragOverIndex = index;
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
  }

  onDrop(index: number, event: DragEvent): void {
    event.preventDefault();
    if (!this.canEdit || this.saving() || this.dragFromIndex == null) {
      this.clearDrag();
      return;
    }
    const from = this.dragFromIndex;
    this.rows = reorderIdCardRows(this.rows, from, index);
    this.markDirty();
    this.info.set('');
    this.refreshServerPreview();
    this.clearDrag();
  }

  onDragEnd(): void {
    this.clearDrag();
  }

  private clearDrag(): void {
    this.dragFromIndex = null;
    this.dragOverIndex = null;
  }

  resetDefaults(): void {
    if (!this.canEdit || this.saving()) {
      return;
    }
    const defaults =
      this.subjectTab === 'STAFF' ? DEFAULT_STAFF_SHOW_ON_ID_CARD_KEYS : DEFAULT_SHOW_ON_ID_CARD_KEYS;
    this.rows = resetShowOnIdCardDefaults(this.rows, defaults);
    this.markDirty();
    this.info.set(
      this.subjectTab === 'STAFF'
        ? 'Reset to employee_master showOnIdCard defaults (order cleared). Save to publish.'
        : 'Reset to seed / recommended showOnIdCard defaults (order cleared). Save to publish.',
    );
    this.refreshServerPreview();
  }

  private refreshServerPreview(): void {
    this.previewSub?.unsubscribe();
    const overrides = this.rows.map((r) => ({
      key: r.key,
      label: r.label,
      type: r.type,
      showOnIdCard: r.showOnIdCard,
      idCardOrder: r.idCardOrder,
    }));
    const isStaff = this.subjectTab === 'STAFF';
    this.previewSub = fetchIdCardPreviewLines(this.api, {
      subjectType: isStaff ? 'STAFF' : 'STUDENT',
      ...(isStaff
        ? { staff: { ...SAMPLE_ID_CARD_STAFF } }
        : { student: { ...SAMPLE_ID_CARD_STUDENT } }),
      fieldOverrides: overrides,
    }).subscribe((preview) => {
      if (!preview) {
        this.serverPreviewLines = null;
        this.serverPreviewName = '';
        this.previewSource = 'client';
        this.previewUsedFallback = false;
        return;
      }
      this.serverPreviewLines = preview.lines;
      this.serverPreviewName = preview.name;
      this.previewSource = 'server';
      this.previewUsedFallback = preview.usedFallback;
    });
  }

  reload(): void {
    this.loaded = false;
    this.ensureLoaded(true);
  }

  save(): void {
    if (!this.canEdit || this.saving() || !this.rows.length) {
      return;
    }
    this.persistActiveRows();
    this.saving.set(true);
    this.error.set('');
    this.info.set('');

    if (this.subjectTab === 'STAFF') {
      const employeePayload = applyShowOnIdCardFlags(
        this.liveEmployee,
        this.staffRows,
        EMPLOYEE_MASTER_FORM_KEY,
      );
      this.persistForm(EMPLOYEE_MASTER_FORM_KEY, employeePayload).subscribe({
        next: () => {
          this.liveEmployee = employeePayload;
          this.staffDirty = false;
          this.dirty.set(false);
          this.saving.set(false);
          this.info.set(
            'Published showOnIdCard + idCardOrder on employee_master. Staff ID issue uses the same flags.',
          );
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(err?.error?.message ?? 'Could not save staff ID card field settings.');
        },
      });
      return;
    }

    const studentPayload = applyShowOnIdCardFlags(this.liveStudent, this.studentRows, STUDENT_MASTER_FORM_KEY);
    const admissionPayload = applyShowOnIdCardFlags(this.liveAdmission, this.studentRows, ADMISSION_FORM_KEY);

    this.persistForm(STUDENT_MASTER_FORM_KEY, studentPayload)
      .pipe(switchMap(() => this.persistForm(ADMISSION_FORM_KEY, admissionPayload)))
      .subscribe({
        next: () => {
          this.liveStudent = studentPayload;
          this.liveAdmission = admissionPayload;
          this.studentDirty = false;
          this.dirty.set(false);
          this.saving.set(false);
          this.info.set(
            'Published showOnIdCard + idCardOrder on student_master and admission_form. Form Builder reflects the same flags after reload.',
          );
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(err?.error?.message ?? 'Could not save ID card field settings.');
        },
      });
  }

  private ensureLoaded(force = false): void {
    if (this.loaded && !force) {
      return;
    }
    this.loading.set(true);
    this.error.set('');
    if (force) {
      this.info.set('');
    }

    forkJoin({
      student: this.loadFormBundle(STUDENT_MASTER_FORM_KEY),
      admission: this.loadFormBundle(ADMISSION_FORM_KEY),
      employee: this.loadFormBundle(EMPLOYEE_MASTER_FORM_KEY),
    }).subscribe({
      next: ({ student, admission, employee }) => {
        this.liveStudent = student;
        this.liveAdmission = admission;
        this.liveEmployee = employee;
        this.studentRows = mergeIdCardFieldRows([
          { formKey: STUDENT_MASTER_FORM_KEY, form: student },
          { formKey: ADMISSION_FORM_KEY, form: admission },
        ]);
        this.staffRows = mergeIdCardFieldRows([
          { formKey: EMPLOYEE_MASTER_FORM_KEY, form: employee },
        ]);
        this.studentDirty = false;
        this.staffDirty = false;
        this.rows = this.subjectTab === 'STAFF' ? this.staffRows : this.studentRows;
        this.dirty.set(false);
        this.loaded = true;
        this.loading.set(false);
        this.refreshServerPreview();
      },
      error: (err) => {
        this.loading.set(false);
        this.rows = [];
        this.studentRows = [];
        this.staffRows = [];
        this.error.set(err?.error?.message ?? 'Could not load ID card form fields.');
      },
    });
  }

  private persistActiveRows(): void {
    if (this.subjectTab === 'STAFF') {
      this.staffRows = this.rows;
    } else {
      this.studentRows = this.rows;
    }
  }

  private markDirty(): void {
    this.dirty.set(true);
    if (this.subjectTab === 'STAFF') {
      this.staffDirty = true;
      this.staffRows = this.rows;
    } else {
      this.studentDirty = true;
      this.studentRows = this.rows;
    }
  }

  private loadFormBundle(formKey: string) {
    return forkJoin({
      form: this.api.get<DynamicFormDefinition>(`/api/forms/${encodeURIComponent(formKey)}`),
      versions: this.api
        .get<FormVersionSummary[]>(`/api/forms/${encodeURIComponent(formKey)}/versions`)
        .pipe(catchError(() => of([] as FormVersionSummary[]))),
    }).pipe(
      switchMap(({ form, versions }) => {
        const open = pickOpenVersion(versions);
        const payload =
          open?.payload && typeof open.payload === 'object'
            ? (open.payload as DynamicFormDefinition)
            : form;
        const merged: DynamicFormDefinition = {
          ...(payload || form || {}),
          formKey,
          sections: Array.isArray(payload?.sections) ? payload!.sections! : form?.sections ?? [],
        };
        return of(merged);
      }),
    );
  }

  private persistForm(formKey: string, stamped: DynamicFormDefinition) {
    return this.api.get<FormVersionSummary[]>(`/api/forms/${encodeURIComponent(formKey)}/versions`).pipe(
      switchMap((versions) => {
        const draft = (versions ?? []).find((v) => isDraftVersion(v));
        if (draft) {
          return this.updateAndPublish(formKey, draft.version, stamped);
        }
        return this.api
          .post<FormVersionSummary>(`/api/forms/${encodeURIComponent(formKey)}/versions`, {
            changeNote: 'ID Card Fields — showOnIdCard / idCardOrder',
            layoutMode: stamped.layoutMode || 'SINGLE',
            payload: stamped,
          })
          .pipe(switchMap((created) => this.updateAndPublish(formKey, created.version, stamped)));
      }),
    );
  }

  private updateAndPublish(formKey: string, version: number, stamped: DynamicFormDefinition) {
    const body = draftSaveBody({
      formKey,
      title: stamped.title || formKey,
      layoutMode: stamped.layoutMode || 'SINGLE',
      changeNote: 'ID Card Fields — showOnIdCard / idCardOrder',
      sections: stamped.sections,
      validationRules: stamped.validationRules,
      conditionalVisibility: stamped.conditionalVisibility,
      publicConfig: (stamped as { publicConfig?: unknown }).publicConfig,
      listColumns: stamped.listColumns ?? [],
    });
    return this.api
      .put<FormVersionSummary>(`/api/forms/${encodeURIComponent(formKey)}/versions/${version}`, body)
      .pipe(
        switchMap(() =>
          this.api.post<FormVersionSummary>(
            `/api/forms/${encodeURIComponent(formKey)}/versions/${version}/publish`,
            {},
          ),
        ),
      );
  }
}
