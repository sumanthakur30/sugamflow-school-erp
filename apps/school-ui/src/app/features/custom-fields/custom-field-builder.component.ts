import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import {
  CUSTOM_FIELD_TYPES,
  CustomFieldDef,
  CustomFieldType,
  hasOptions,
  isGovernmentId,
  keyFromLabel,
  splitList,
  validateDefinition,
} from './custom-field.util';

interface Quota {
  used: number;
  max: number;
  remaining: number;
}

interface EditState {
  isNew: boolean;
  def: CustomFieldDef;
  optionsText: string;
  viewRolesText: string;
  editRolesText: string;
  visibleValuesText: string;
  keyTouched: boolean;
}

function blankDef(): CustomFieldDef {
  return {
    key: '',
    label: '',
    type: 'TEXT',
    required: false,
    options: [],
    sensitive: false,
    requireConsent: false,
    auditAccess: false,
    viewRoles: [],
    editRoles: [],
    visibleWhenKey: null,
    visibleWhenValues: [],
    helpText: '',
  };
}

@Component({
  selector: 'sf-custom-field-builder',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './custom-field-builder.component.html',
  styleUrls: ['../../shared/admin-page.scss'],
})
export class CustomFieldBuilderComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly types = CUSTOM_FIELD_TYPES;
  readonly fields = signal<CustomFieldDef[]>([]);
  readonly quota = signal<Quota | null>(null);
  readonly showArchived = signal(false);
  readonly edit = signal<EditState | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly status = signal('');
  readonly problems = signal<string[]>([]);

  readonly active = computed(() => this.fields().filter((f) => f.status !== 'ARCHIVED'));
  readonly shown = computed(() =>
    this.showArchived() ? this.fields() : this.fields().filter((f) => f.status !== 'ARCHIVED'),
  );
  readonly quotaFull = computed(() => {
    const q = this.quota();
    return !!q && q.used >= q.max;
  });

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.api.get<CustomFieldDef[]>('/api/forms/custom-fields?entity=STUDENT&includeArchived=true').subscribe({
      next: (rows) => {
        this.fields.set(rows ?? []);
        this.error.set('');
      },
      error: (err) => this.error.set(err?.error?.message ?? 'Could not load custom fields.'),
    });
    this.api.get<Quota>('/api/forms/custom-fields/quota?entity=STUDENT').subscribe({
      next: (q) => this.quota.set(q),
      error: () => this.quota.set(null),
    });
  }

  typeLabel(type: CustomFieldType): string {
    return this.types.find((t) => t.type === type)?.label ?? type;
  }

  isGov(type: CustomFieldType): boolean {
    return isGovernmentId(type);
  }

  needsOptions(type: CustomFieldType): boolean {
    return hasOptions(type);
  }

  isNumeric(type: CustomFieldType): boolean {
    return type === 'NUMBER' || type === 'DECIMAL';
  }

  isText(type: CustomFieldType): boolean {
    return type === 'TEXT' || type === 'LONG_TEXT';
  }

  startNew(): void {
    this.status.set('');
    this.problems.set([]);
    this.edit.set({
      isNew: true,
      def: blankDef(),
      optionsText: '',
      viewRolesText: '',
      editRolesText: '',
      visibleValuesText: '',
      keyTouched: false,
    });
  }

  startEdit(def: CustomFieldDef): void {
    this.status.set('');
    this.problems.set([]);
    this.edit.set({
      isNew: false,
      def: { ...blankDef(), ...def },
      optionsText: (def.options ?? []).join('\n'),
      viewRolesText: (def.viewRoles ?? []).join(', '),
      editRolesText: (def.editRoles ?? []).join(', '),
      visibleValuesText: (def.visibleWhenValues ?? []).join(', '),
      keyTouched: true,
    });
  }

  cancel(): void {
    this.edit.set(null);
    this.problems.set([]);
  }

  onLabelChange(): void {
    const e = this.edit();
    if (e && e.isNew && !e.keyTouched) {
      e.def.key = keyFromLabel(e.def.label);
    }
  }

  onTypeChange(): void {
    const e = this.edit();
    if (!e) return;
    if (isGovernmentId(e.def.type)) {
      e.def.sensitive = true;
    }
  }

  otherKeys(): string[] {
    const current = this.edit()?.def.key;
    return this.active()
      .map((f) => f.key)
      .filter((k) => k !== current);
  }

  save(): void {
    const e = this.edit();
    if (!e) return;
    const def: CustomFieldDef = {
      ...e.def,
      key: e.def.key.trim(),
      label: e.def.label.trim(),
      options: hasOptions(e.def.type) ? splitList(e.optionsText) : [],
      viewRoles: splitList(e.viewRolesText).map((r) => r.toUpperCase().replace(/[\s-]+/g, '_')),
      editRoles: splitList(e.editRolesText).map((r) => r.toUpperCase().replace(/[\s-]+/g, '_')),
      visibleWhenValues: e.def.visibleWhenKey ? splitList(e.visibleValuesText) : [],
      visibleWhenKey: e.def.visibleWhenKey || null,
      minValue: this.isNumeric(e.def.type) ? this.num(e.def.minValue) : null,
      maxValue: this.isNumeric(e.def.type) ? this.num(e.def.maxValue) : null,
      maxLength: this.isText(e.def.type) ? this.num(e.def.maxLength) : null,
      pattern: this.isText(e.def.type) ? e.def.pattern?.trim() || null : null,
    };
    const found = validateDefinition(def, this.otherKeys());
    this.problems.set(found);
    if (found.length) return;

    this.busy.set(true);
    this.error.set('');
    const body: Record<string, unknown> = { ...def };
    delete body['status'];
    const request = e.isNew
      ? this.api.post(`/api/forms/custom-fields?entity=STUDENT`, body)
      : this.api.put(`/api/forms/custom-fields/${encodeURIComponent(def.key)}?entity=STUDENT`, body);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.status.set(e.isNew ? `Added "${def.label}".` : `Saved "${def.label}".`);
        this.edit.set(null);
        this.reload();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(err?.error?.message ?? 'Could not save the field.');
      },
    });
  }

  archive(def: CustomFieldDef): void {
    if (!confirm(`Archive "${def.label}"? Stored values are kept; the field stops appearing on forms.`)) return;
    this.busy.set(true);
    this.api.delete(`/api/forms/custom-fields/${encodeURIComponent(def.key)}?entity=STUDENT`).subscribe({
      next: () => {
        this.busy.set(false);
        this.status.set(`Archived "${def.label}".`);
        this.reload();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(err?.error?.message ?? 'Could not archive the field.');
      },
    });
  }

  restore(def: CustomFieldDef): void {
    this.busy.set(true);
    this.api.post(`/api/forms/custom-fields/${encodeURIComponent(def.key)}/restore?entity=STUDENT`, {}).subscribe({
      next: () => {
        this.busy.set(false);
        this.status.set(`Restored "${def.label}".`);
        this.reload();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(err?.error?.message ?? 'Could not restore the field.');
      },
    });
  }

  private num(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isNaN(n) ? null : n;
  }
}
