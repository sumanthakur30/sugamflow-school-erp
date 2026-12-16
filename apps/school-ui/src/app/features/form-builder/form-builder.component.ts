import { Component, HostListener, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import {
  SettingsContextBarComponent,
  SettingsErrorStateComponent,
  SettingsLoadingStateComponent,
} from '../../shared/settings';
import { SfPageHeaderComponent } from '../../shared/ui';
import { DialogService } from '../../shared/ui/dialog.service';
import { SettingsContextService } from '../settings-centre/settings-context.service';
import { HasUnsavedChanges, blockUnloadWhenDirty } from '../settings-centre/settings-dirty.guard';
import { screenScopeHint } from '../settings-centre/settings-screen';
import {
  FormLayoutMode,
  FormVersionSummary,
  LAYOUT_MODES,
  PAYMENT_GATEWAYS,
  canArchive,
  canPublish,
  draftChanged,
  draftSaveBody,
  draftSnapshot,
  isDraftVersion,
  normalizeLayoutMode,
  normalizePublicConfig,
  pickOpenVersion,
  versionLabel,
} from './form-version.util';

@Component({
  selector: 'sf-form-builder',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    SfPageHeaderComponent,
    SettingsContextBarComponent,
    SettingsErrorStateComponent,
    SettingsLoadingStateComponent,
  ],
  templateUrl: './form-builder.component.html',
  styleUrls: ['../../shared/admin-page.scss'],
})
export class FormBuilderComponent implements OnInit, HasUnsavedChanges {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(DialogService);
  protected readonly ctx = inject(SettingsContextService);

  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Settings', link: '/admin/settings' },
    { label: 'Form Builder' },
  ];

  forms: any[] = [];
  fieldTypes: string[] = [];
  versions: FormVersionSummary[] = [];
  selectedKey = '';
  selectedVersion: number | null = null;
  private currentDraft: any = null;
  private draftBaseline = '';
  loading = true;
  loadError = '';
  isNew = false;
  busy = false;
  status = '';
  error = '';
  readonly layouts = LAYOUT_MODES;
  readonly gateways = PAYMENT_GATEWAYS;
  /** Reload after save must not wipe the success message. */
  private preserveStatus = false;
  /** Deep-link from Admission Form Settings (`?form=admission_form`). */
  private pendingFormKey = '';

  /** Setting a draft (loaded, created or saved) also records what "no unsaved changes" looks like. */
  get draft(): any {
    return this.currentDraft;
  }
  set draft(value: any) {
    this.currentDraft = value;
    this.draftBaseline = draftSnapshot(value);
  }

  hasUnsavedChanges(): boolean {
    return draftChanged(this.currentDraft, this.draftBaseline);
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    blockUnloadWhenDirty(this.hasUnsavedChanges(), event);
  }

  scopeHint(): string {
    return screenScopeHint('form-builder', this.ctx.campusLabel(), this.ctx.sessionLabel());
  }

  private async confirmDiscard(): Promise<boolean> {
    if (!this.hasUnsavedChanges()) {
      return true;
    }
    return this.dialog.confirm('You have unsaved changes to this form. Discard them?', {
      title: 'Unsaved changes',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep editing',
      tone: 'danger',
    });
  }

  async chooseForm(formKey: string): Promise<void> {
    if (await this.confirmDiscard()) {
      this.select(formKey);
    }
  }

  async chooseNew(): Promise<void> {
    if (await this.confirmDiscard()) {
      this.startNew();
    }
  }

  async chooseVersion(version: number): Promise<void> {
    if (await this.confirmDiscard()) {
      this.openVersion(version);
    }
  }

  async chooseCreateDraft(): Promise<void> {
    if (await this.confirmDiscard()) {
      this.createDraft();
    }
  }

  ngOnInit(): void {
    this.ctx.loadCampusName();
    const q = this.route.snapshot.queryParamMap.get('form');
    if (q?.trim()) {
      this.pendingFormKey = q.trim();
      this.selectedKey = this.pendingFormKey;
    }
    this.reload();
    this.api.get<string[]>('/api/forms/field-types').subscribe({
      next: (t) => (this.fieldTypes = t ?? []),
      error: () =>
        (this.fieldTypes = [
          'TEXTBOX',
          'TEXTAREA',
          'DROPDOWN',
          'CHECKBOX',
          'DATE',
          'EMAIL',
          'PHONE',
          'NUMBER',
          'IMAGE',
        ]),
    });
  }

  get editingDraft(): boolean {
    return !!this.draft && !this.isNew && this.selectedVersion != null && isDraftVersion(this.currentVersion);
  }

  get currentVersion(): FormVersionSummary | null {
    if (this.selectedVersion == null) return null;
    return this.versions.find((v) => v.version === this.selectedVersion) ?? null;
  }

  versionLabel = versionLabel;
  canPublish = canPublish;
  canArchive = canArchive;
  isDraftVersion = isDraftVersion;

  reload(): void {
    this.loadError = '';
    this.api.get<any[]>('/api/forms').subscribe({
      next: (f) => {
        this.loading = false;
        this.forms = f ?? [];
        const wanted = this.pendingFormKey || this.selectedKey;
        if (wanted && this.forms.some((x) => x.formKey === wanted)) {
          this.pendingFormKey = '';
          this.select(wanted, this.preserveStatus);
          this.preserveStatus = false;
        } else if (!this.selectedKey && this.forms.length) {
          this.select(this.forms[0].formKey);
        } else if (this.selectedKey) {
          const still = this.forms.find((x) => x.formKey === this.selectedKey);
          if (still) {
            this.select(this.selectedKey, this.preserveStatus);
            this.preserveStatus = false;
          }
        }
      },
      error: (err) => {
        this.loading = false;
        this.loadError = err?.error?.message ?? 'Could not load the forms.';
      },
    });
  }

  select(formKey: string, preserveStatus = false): void {
    this.isNew = false;
    this.error = '';
    if (!preserveStatus) {
      this.status = '';
    }
    this.selectedKey = formKey;
    this.selectedVersion = null;
    this.draft = null;
    this.loadVersions(formKey, true);
  }

  startNew(): void {
    this.isNew = true;
    this.selectedKey = '';
    this.selectedVersion = null;
    this.versions = [];
    this.status = '';
    this.error = '';
    this.draft = {
      formKey: '',
      title: 'New form',
      layoutMode: 'SINGLE' as FormLayoutMode,
      changeNote: '',
      branchId: null,
      academicSessionId: null,
      publicConfig: normalizePublicConfig(null),
      sections: [
        {
          id: 'main',
          title: 'Main',
          repeatable: false,
          fields: [
            {
              key: 'field1',
              label: 'Field 1',
              type: 'TEXTBOX',
              mandatory: false,
              showInReports: true,
              showOnIdCard: false,
            },
          ],
        },
      ],
      validationRules: [],
      conditionalVisibility: [],
    };
  }

  openVersion(version: number): void {
    if (!this.selectedKey) return;
    this.isNew = false;
    this.error = '';
    this.api
      .get<FormVersionSummary>(
        `/api/forms/${encodeURIComponent(this.selectedKey)}/versions/${version}`,
      )
      .subscribe({
        next: (row) => {
          this.selectedVersion = row.version;
          this.draft = this.draftFromVersion(row);
          if (!this.versions.some((v) => v.version === row.version)) {
            this.versions = [row, ...this.versions];
          }
        },
        error: (err) => (this.error = err?.error?.message ?? 'Failed to load version'),
      });
  }

  createDraft(): void {
    if (!this.selectedKey || this.busy) return;
    this.busy = true;
    this.error = '';
    this.api
      .post<FormVersionSummary>(`/api/forms/${encodeURIComponent(this.selectedKey)}/versions`, {
        layoutMode: normalizeLayoutMode(this.draft?.layoutMode),
        changeNote: this.draft?.changeNote || 'New draft',
      })
      .subscribe({
        next: (row) => {
          this.busy = false;
          this.status = `Draft v${row.version} created`;
          this.selectedVersion = row.version;
          this.draft = this.draftFromVersion(row);
          this.loadVersions(this.selectedKey, false);
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Could not create draft';
        },
      });
  }

  addSection(): void {
    if (!this.draft) return;
    if (!Array.isArray(this.draft.sections)) this.draft.sections = [];
    const n = this.draft.sections.length + 1;
    this.draft.sections.push({
      id: `section_${n}`,
      title: `Section ${n}`,
      repeatable: false,
      fields: [],
    });
  }

  removeSection(si: number): void {
    this.draft?.sections?.splice(si, 1);
  }

  addField(si: number): void {
    const section = this.draft?.sections?.[si];
    if (!section) return;
    if (!Array.isArray(section.fields)) section.fields = [];
    const n = section.fields.length + 1;
    section.fields.push({
      key: `field_${n}`,
      label: `Field ${n}`,
      type: this.fieldTypes[0] || 'TEXTBOX',
      mandatory: false,
      showInReports: true,
      showOnIdCard: false,
      visibleWhenKey: null,
      visibleWhenValues: [],
    });
  }

  /** Sibling field keys for show-when editors (AM-3). */
  otherFieldKeys(selfKey?: string | null): string[] {
    const self = String(selfKey || '').trim();
    const keys: string[] = [];
    const seen = new Set<string>();
    for (const section of this.draft?.sections ?? []) {
      for (const field of section?.fields ?? []) {
        const key = String(field?.key || '').trim();
        if (!key || key === self || seen.has(key)) continue;
        seen.add(key);
        keys.push(key);
      }
    }
    return keys;
  }

  visibleWhenValuesText(field: { visibleWhenValues?: string[] | null }): string {
    return (field?.visibleWhenValues ?? []).join(', ');
  }

  setVisibleWhenKey(field: Record<string, unknown>, raw: string): void {
    const key = String(raw || '').trim();
    field['visibleWhenKey'] = key || null;
    if (!key) {
      field['visibleWhenValues'] = [];
    } else if (!Array.isArray(field['visibleWhenValues'])) {
      field['visibleWhenValues'] = [];
    }
  }

  setVisibleWhenValuesText(field: Record<string, unknown>, text: string): void {
    field['visibleWhenValues'] = String(text || '')
      .split(',')
      .map((v) => v.trim())
      .filter((v) => v.length > 0);
  }

  removeField(si: number, fi: number): void {
    this.draft?.sections?.[si]?.fields?.splice(fi, 1);
  }

  moveField(si: number, fi: number, dir: -1 | 1): void {
    const fields = this.draft?.sections?.[si]?.fields;
    if (!fields) return;
    const to = fi + dir;
    if (to < 0 || to >= fields.length) return;
    const tmp = fields[fi];
    fields[fi] = fields[to];
    fields[to] = tmp;
  }

  save(): void {
    if (!this.draft) return;
    const key = String(this.draft.formKey || this.selectedKey || '').trim();
    if (!key) {
      this.error = 'formKey is required';
      return;
    }
    if (!this.draft.title?.trim()) {
      this.error = 'title is required';
      return;
    }
    const typeError = this.normalizeFieldTypes();
    if (typeError) {
      this.error = typeError;
      return;
    }
    this.busy = true;
    this.error = '';
    this.draft.formKey = key;
    this.draft.layoutMode = normalizeLayoutMode(this.draft.layoutMode);
    this.draft.publicConfig = normalizePublicConfig(this.draft.publicConfig);

    if (this.isNew) {
      this.saveLiveForm(key);
      return;
    }

    if (this.selectedVersion != null && isDraftVersion(this.currentVersion)) {
      this.api
        .put<FormVersionSummary>(
          `/api/forms/${encodeURIComponent(key)}/versions/${this.selectedVersion}`,
          draftSaveBody(this.draft),
        )
        .subscribe({
          next: (saved) => {
            this.busy = false;
            this.selectedKey = key;
            this.selectedVersion = saved.version;
            this.draft = this.draftFromVersion(saved);
            this.status = `Saved draft v${saved.version}`;
            this.loadVersions(key, false);
          },
          error: (err) => {
            this.busy = false;
            this.error = err?.error?.message ?? 'Save draft failed';
          },
        });
      return;
    }

    // No draft open: create one from the edited live payload, then keep editing it.
    this.api
      .post<FormVersionSummary>(`/api/forms/${encodeURIComponent(key)}/versions`, {
        ...draftSaveBody(this.draft),
        changeNote: this.draft.changeNote || 'Edited from form builder',
      })
      .subscribe({
        next: (row) => {
          this.busy = false;
          this.isNew = false;
          this.selectedKey = key;
          this.selectedVersion = row.version;
          this.draft = this.draftFromVersion(row);
          this.status = `Saved as draft v${row.version} — publish when ready`;
          this.loadVersions(key, false);
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Could not save draft';
        },
      });
  }

  publish(): void {
    if (!this.selectedKey || this.selectedVersion == null || this.busy) return;
    if (!canPublish(this.currentVersion)) {
      this.error = 'Only a draft can be published';
      return;
    }
    this.busy = true;
    this.error = '';
    this.api
      .post<FormVersionSummary>(
        `/api/forms/${encodeURIComponent(this.selectedKey)}/versions/${this.selectedVersion}/publish`,
        {},
      )
      .subscribe({
        next: (row) => {
          this.busy = false;
          this.status = `Published v${row.version} as the live form`;
          this.preserveStatus = true;
          this.select(this.selectedKey, true);
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Publish failed';
        },
      });
  }

  archive(): void {
    if (!this.selectedKey || this.selectedVersion == null || this.busy) return;
    if (!canArchive(this.currentVersion)) {
      this.error = 'This version cannot be archived';
      return;
    }
    this.busy = true;
    this.error = '';
    this.api
      .post<FormVersionSummary>(
        `/api/forms/${encodeURIComponent(this.selectedKey)}/versions/${this.selectedVersion}/archive`,
        {},
      )
      .subscribe({
        next: () => {
          this.busy = false;
          this.status = `Archived v${this.selectedVersion}`;
          this.preserveStatus = true;
          this.select(this.selectedKey, true);
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Archive failed';
        },
      });
  }

  downloadTemplate(): void {
    if (!this.selectedKey) return;
    const version = this.selectedVersion;
    const path =
      version != null
        ? `/api/forms/${encodeURIComponent(this.selectedKey)}/import-template?version=${version}`
        : `/api/forms/${encodeURIComponent(this.selectedKey)}/import-template`;
    this.api.getBlob(path).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${this.selectedKey}-import-template.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
        this.status = 'Excel import template downloaded';
      },
      error: (err) => (this.error = err?.error?.message ?? 'Could not download template'),
    });
  }

  private saveLiveForm(key: string): void {
    const body = this.clone(this.draft);
    body.formKey = key;
    body.layoutMode = normalizeLayoutMode(body.layoutMode);
    body.publicConfig = normalizePublicConfig(body.publicConfig);
    this.api.post<any>('/api/forms', body).subscribe({
      next: (saved) => {
        this.busy = false;
        this.isNew = false;
        this.selectedKey = saved.formKey || key;
        this.status = `Created ${this.selectedKey} — open a draft to version it`;
        this.preserveStatus = true;
        this.reload();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Save failed';
      },
    });
  }

  private loadVersions(formKey: string, openPreferred: boolean): void {
    this.api
      .get<FormVersionSummary[]>(`/api/forms/${encodeURIComponent(formKey)}/versions`)
      .subscribe({
        next: (rows) => {
          this.versions = rows ?? [];
          if (!openPreferred) return;
          const preferred = pickOpenVersion(this.versions);
          if (preferred) {
            this.openVersion(preferred.version);
            return;
          }
          // No versions yet — show the live form so staff can start a draft from it.
          this.api.get<any>(`/api/forms/${encodeURIComponent(formKey)}`).subscribe({
            next: (form) => {
              this.draft = this.draftFromLiveForm(form);
              this.selectedVersion = null;
            },
            error: (err) => (this.error = err?.error?.message ?? 'Failed to load form'),
          });
        },
        error: () => {
          this.versions = [];
          this.api.get<any>(`/api/forms/${encodeURIComponent(formKey)}`).subscribe({
            next: (form) => {
              this.draft = this.draftFromLiveForm(form);
            },
            error: (err) => (this.error = err?.error?.message ?? 'Failed to load form'),
          });
        },
      });
  }

  /** Live form_definition may omit publicConfig — always normalize before the template binds `.enabled`. */
  private draftFromLiveForm(form: Record<string, unknown> | null | undefined): any {
    const cloned = this.clone(form ?? {}) as Record<string, unknown>;
    return {
      ...cloned,
      layoutMode: normalizeLayoutMode(cloned['layoutMode']),
      changeNote: '',
      branchId: null,
      academicSessionId: null,
      publicConfig: normalizePublicConfig(cloned['publicConfig']),
    };
  }

  private draftFromVersion(row: FormVersionSummary): any {
    const payload = this.clone(row.payload ?? {}) as Record<string, unknown>;
    return {
      formKey: row.formKey || this.selectedKey,
      title: payload['title'] ?? row.formKey,
      sections: payload['sections'] ?? [],
      validationRules: payload['validationRules'] ?? [],
      conditionalVisibility: payload['conditionalVisibility'] ?? [],
      layoutMode: normalizeLayoutMode(row.layoutMode ?? payload['layoutMode']),
      changeNote: row.changeNote ?? '',
      branchId: row.branchId ?? null,
      academicSessionId: row.academicSessionId ?? null,
      publicConfig: normalizePublicConfig(payload['publicConfig']),
    };
  }

  private clone<T>(v: T): T {
    return JSON.parse(JSON.stringify(v ?? null));
  }

  /** Persist the catalog type exactly, including IMAGE. */
  private normalizeFieldTypes(): string | null {
    for (const section of this.draft?.sections ?? []) {
      for (const field of section.fields ?? []) {
        const type = String(field.type ?? '').trim().toUpperCase();
        if (!type) {
          return `${field.label || field.key || 'A field'} needs a type`;
        }
        field.type = type;
      }
    }
    return null;
  }
}
