import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of, switchMap } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AdmissionBootstrapService } from '../../core/admission-bootstrap.service';
import { DynamicFormDefinition } from '../../shared/dynamic-form';
import { SfPageHeaderComponent, SfSkeletonComponent } from '../../shared/ui';
import {
  FormVersionSummary,
  draftSaveBody,
  isDraftVersion,
  pickOpenVersion,
} from '../form-builder/form-version.util';
import {
  ADMISSION_FORM_KEY,
  FormSettingsFieldRow,
  PrintHeaderShell,
  advancedFormBuilderHref,
  allEnabled,
  applyFieldFlags,
  blankPrintHeaderShell,
  groupRowsBySection,
  rowsFromForm,
  setAllEnabled,
  showWhenCandidateKeys,
} from './admission-form-settings.util';
import { AdmissionsWorkspaceComponent } from './admissions-workspace.component';

@Component({
  selector: 'sf-admission-form-settings',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    SfPageHeaderComponent,
    SfSkeletonComponent,
    AdmissionsWorkspaceComponent,
  ],
  templateUrl: './admission-form-settings.component.html',
  styleUrls: ['../../shared/admin-page.scss', './admission-form-settings.component.scss'],
})
export class AdmissionFormSettingsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly admissionBootstrap = inject(AdmissionBootstrapService);

  /** Shell Module › Slot crumbs come from sf-admissions-workspace (PRE-ADM). */
  readonly breadcrumbs: { label: string; link?: string }[] = [];

  formKey = ADMISSION_FORM_KEY;
  formTitle = 'Admission Application';
  private liveForm: DynamicFormDefinition = { formKey: ADMISSION_FORM_KEY, sections: [] };

  rows: FormSettingsFieldRow[] = [];
  printHeader: PrintHeaderShell = blankPrintHeaderShell();

  loading = signal(true);
  saving = signal(false);
  saveMessage = signal('');
  saveError = signal('');

  get sections() {
    return groupRowsBySection(this.rows);
  }

  get checkAll(): boolean {
    return allEnabled(this.rows);
  }

  get advancedHref(): string {
    return advancedFormBuilderHref(this.formKey);
  }

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.loading.set(true);
    this.saveError.set('');
    this.saveMessage.set('');
    this.admissionBootstrap.load(true).subscribe({
      next: (boot) => {
        const key = String(boot?.formKey || ADMISSION_FORM_KEY).trim() || ADMISSION_FORM_KEY;
        this.formKey = key;
        this.loadForm(key);
      },
      error: () => this.loadForm(ADMISSION_FORM_KEY),
    });
  }

  private loadForm(formKey: string): void {
    forkJoin({
      form: this.api.get<DynamicFormDefinition>(`/api/forms/${encodeURIComponent(formKey)}`),
      versions: this.api
        .get<FormVersionSummary[]>(`/api/forms/${encodeURIComponent(formKey)}/versions`)
        .pipe(catchError(() => of([] as FormVersionSummary[]))),
      printing: this.api
        .get<Record<string, unknown>>('/api/config/modules/printing')
        .pipe(catchError(() => of({} as Record<string, unknown>))),
    }).subscribe({
      next: ({ form, versions, printing }) => {
        const open = pickOpenVersion(versions);
        const payload =
          open?.payload && typeof open.payload === 'object'
            ? (open.payload as DynamicFormDefinition)
            : form;
        this.liveForm = {
          ...(payload || form || {}),
          formKey,
          sections: Array.isArray(payload?.sections) ? payload!.sections! : form?.sections ?? [],
        };
        this.formTitle = String(this.liveForm.title || 'Admission Application');
        this.rows = rowsFromForm(this.liveForm);
        this.printHeader = this.printHeaderFromModule(printing);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.saveError.set(err?.error?.message ?? 'Could not load admission form settings.');
        this.rows = [];
      },
    });
  }

  onCheckAll(on: boolean): void {
    this.rows = setAllEnabled(this.rows, on);
  }

  toggleEnabled(row: FormSettingsFieldRow, on: boolean): void {
    this.rows = this.rows.map((r) => (r.key === row.key ? { ...r, enabled: on } : r));
  }

  showWhenKeys(selfKey: string): string[] {
    return showWhenCandidateKeys(this.rows, selfKey);
  }

  setShowWhenKey(row: FormSettingsFieldRow, key: string): void {
    const visibleWhenKey = String(key || '').trim();
    this.rows = this.rows.map((r) =>
      r.key === row.key
        ? {
            ...r,
            visibleWhenKey,
            visibleWhenValuesText: visibleWhenKey ? r.visibleWhenValuesText : '',
          }
        : r,
    );
  }

  setShowWhenValues(row: FormSettingsFieldRow, text: string): void {
    this.rows = this.rows.map((r) =>
      r.key === row.key ? { ...r, visibleWhenValuesText: String(text ?? '') } : r,
    );
  }

  save(): void {
    if (this.saving() || !this.rows.length) {
      return;
    }
    this.saving.set(true);
    this.saveError.set('');
    this.saveMessage.set('');

    const stamped = applyFieldFlags(this.liveForm, this.rows);
    const key = this.formKey;

    this.persistPrintHeader()
      .pipe(
        switchMap(() =>
          this.api.get<FormVersionSummary[]>(`/api/forms/${encodeURIComponent(key)}/versions`),
        ),
      )
      .subscribe({
        next: (versions) => {
          const draft = (versions ?? []).find((v) => isDraftVersion(v));
          if (draft) {
            this.updateAndPublish(key, draft.version, stamped);
            return;
          }
          this.api
            .post<FormVersionSummary>(`/api/forms/${encodeURIComponent(key)}/versions`, {
              changeNote: 'Admission Form Settings — field visibility',
              layoutMode: stamped.layoutMode || 'SINGLE',
              payload: stamped,
            })
            .subscribe({
              next: (created) => this.updateAndPublish(key, created.version, stamped),
              error: (err) => this.failSave(err),
            });
        },
        error: (err) => this.failSave(err),
      });
  }

  private persistPrintHeader() {
    return this.api.get<Record<string, unknown>>('/api/config/modules/printing').pipe(
      catchError(() => of({} as Record<string, unknown>)),
      switchMap((doc) => {
        const settings =
          doc?.['settings'] && typeof doc['settings'] === 'object'
            ? { ...(doc['settings'] as Record<string, unknown>) }
            : { ...(doc || {}) };
        settings['admissionFormShowLogo'] = !!this.printHeader.admissionFormShowLogo;
        settings['admissionFormShowWatermark'] = !!this.printHeader.admissionFormShowWatermark;
        settings['admissionFormShowName'] = !!this.printHeader.admissionFormShowName;
        settings['admissionFormShowAddress'] = !!this.printHeader.admissionFormShowAddress;
        const body = {
          ...doc,
          moduleKey: 'printing',
          settings,
        };
        return this.api.put<Record<string, unknown>>('/api/config/modules/printing', body).pipe(
          catchError((err) => {
            throw err;
          }),
        );
      }),
    );
  }

  private updateAndPublish(formKey: string, version: number, stamped: DynamicFormDefinition): void {
    const body = draftSaveBody({
      formKey,
      title: stamped.title || this.formTitle,
      layoutMode: stamped.layoutMode || 'SINGLE',
      changeNote: 'Admission Form Settings — field visibility',
      sections: stamped.sections,
      validationRules: stamped.validationRules,
      conditionalVisibility: stamped.conditionalVisibility,
      publicConfig: (stamped as { publicConfig?: unknown }).publicConfig,
      listColumns: stamped.listColumns ?? [],
    });

    this.api
      .put<FormVersionSummary>(`/api/forms/${encodeURIComponent(formKey)}/versions/${version}`, body)
      .pipe(
        switchMap(() =>
          this.api.post<FormVersionSummary>(
            `/api/forms/${encodeURIComponent(formKey)}/versions/${version}/publish`,
            {},
          ),
        ),
      )
      .subscribe({
        next: (published) => {
          this.saving.set(false);
          this.liveForm = stamped;
          this.admissionBootstrap.invalidate();
          this.saveMessage.set(
            `Published ${formKey} v${published.version ?? version}. Print header saved to Printing settings.`,
          );
        },
        error: (err) => this.failSave(err),
      });
  }

  private failSave(err: any): void {
    this.saving.set(false);
    this.saveError.set(err?.error?.message ?? 'Could not save admission form settings.');
  }

  private printHeaderFromModule(doc: Record<string, unknown>): PrintHeaderShell {
    const settings =
      doc?.['settings'] && typeof doc['settings'] === 'object'
        ? (doc['settings'] as Record<string, unknown>)
        : doc;
    return {
      admissionFormShowLogo: settings?.['admissionFormShowLogo'] !== false,
      admissionFormShowWatermark: settings?.['admissionFormShowWatermark'] === true,
      admissionFormShowName: settings?.['admissionFormShowName'] !== false,
      admissionFormShowAddress: settings?.['admissionFormShowAddress'] !== false,
    };
  }
}
