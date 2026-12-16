import { Component, HostListener, OnInit, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import {
  SettingsInputComponent,
  SettingsListInputComponent,
  SettingsSelectComponent,
  SettingsToggleComponent,
} from '../../shared/settings';
import { DialogService } from '../../shared/ui/dialog.service';
import { NOT_IN_USE_LABEL, isNotYetInUse } from '../settings-centre/field-status';
import { SettingsContextService } from '../settings-centre/settings-context.service';
import { HasUnsavedChanges, blockUnloadWhenDirty } from '../settings-centre/settings-dirty.guard';
import { SettingFieldDef } from '../settings-centre/settings-form.util';
import {
  KeyOrigin,
  RowDiff,
  RowFilter,
  SETTING_KINDS,
  SettingKind,
  SettingRow,
  buildSettings,
  deepLinkOf,
  describeValue,
  diffCount,
  diffRows,
  filterRows,
  keyCounts,
  keyOrigin,
  mapServerProblems,
  newRow,
  retypeRow,
  rowProblems,
  toRows,
} from './module-settings.util';

interface CatalogEntry {
  fields?: SettingFieldDef[];
}

const KIND_LABEL: Record<SettingKind, string> = {
  boolean: 'On / off',
  number: 'Number',
  string: 'Text',
  'string[]': 'List',
  json: 'JSON',
};

@Component({
  selector: 'sf-module-settings',
  standalone: true,
  imports: [
    RouterLink,
    SettingsToggleComponent,
    SettingsInputComponent,
    SettingsSelectComponent,
    SettingsListInputComponent,
  ],
  templateUrl: './module-settings.component.html',
  styleUrls: ['../../shared/admin-page.scss', './module-settings.component.scss'],
})
export class ModuleSettingsComponent implements OnInit, HasUnsavedChanges {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly dialog = inject(DialogService);
  private readonly route = inject(ActivatedRoute);
  protected readonly ctx = inject(SettingsContextService);

  readonly kinds = SETTING_KINDS;
  readonly typeOptions = SETTING_KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }));
  readonly kindLabel = KIND_LABEL;
  readonly filters: { id: RowFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'typed', label: 'Typed' },
    { id: 'custom', label: 'Custom' },
    { id: 'changed', label: 'Changed' },
  ];

  modules: string[] = [];
  selected = 'admission';
  settingsDoc: any = null;
  rows: SettingRow[] = [];
  status = '';
  error = '';
  busy = false;

  catalog: Record<string, CatalogEntry> = {};
  query = '';
  show: RowFilter = 'all';
  focusKey = '';
  focusMissing = '';

  problems: Record<string, string> = {};
  serverProblems: Record<string, string> = {};
  diff: RowDiff = { changed: [], added: [], removed: [] };
  changedSet: ReadonlySet<string> = new Set();
  visible: SettingRow[] = [];
  counts = { typed: 0, platform: 0, custom: 0 };
  private typedKeys: ReadonlySet<string> = new Set();

  /** FF-6 / D9 — prefer Settings Centre for labeled fee form. */
  get feeAdvancedMode(): boolean {
    return this.selected === 'fee';
  }

  get fields(): SettingFieldDef[] {
    return this.catalog[this.selected]?.fields ?? [];
  }

  get changeCount(): number {
    return diffCount(this.diff);
  }

  get hasProblems(): boolean {
    return Object.keys(this.problems).length > 0;
  }

  hasUnsavedChanges(): boolean {
    return this.changeCount > 0;
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    blockUnloadWhenDirty(this.hasUnsavedChanges(), event);
  }

  /** Session label: sync from auth when the module doc omits academicSessionId. */
  sessionLabel(): string {
    const fromDoc = String(this.settingsDoc?.academicSessionId || '').trim();
    if (fromDoc) {
      return fromDoc;
    }
    return this.auth.getSessionId() || '—';
  }

  campusLabel(): string {
    return this.ctx.campusLabel() || this.settingsDoc?.branchId || '—';
  }

  moduleChipLabel(key: string): string {
    return key === 'fee' ? 'fee (Advanced)' : key;
  }

  typedCount(module: string): number {
    return this.catalog[module]?.fields?.length ?? 0;
  }

  ngOnInit(): void {
    this.ctx.loadCampusName();
    const link = deepLinkOf(this.route.snapshot.queryParamMap);
    this.focusKey = link.key;
    this.api.get<Record<string, CatalogEntry>>('/api/config/modules/catalog/schema').subscribe({
      next: (c) => {
        this.catalog = c ?? {};
        this.refresh();
      },
      error: () => (this.catalog = {}),
    });
    this.api.get<string[]>('/api/config/modules').subscribe({
      next: (m) => {
        this.modules = m ?? [];
        this.load(this.modules.includes(link.module) ? link.module : this.selected);
      },
      error: (err) => (this.error = err?.error?.message ?? 'Failed to load modules'),
    });
  }

  async choose(key: string): Promise<void> {
    if (key === this.selected) {
      return;
    }
    if (this.hasUnsavedChanges()) {
      const leave = await this.dialog.confirm(
        `You have ${this.changeCount} unsaved change${this.changeCount === 1 ? '' : 's'} in ${this.selected}. Switch module and discard them?`,
        { title: 'Unsaved changes', confirmLabel: 'Switch', cancelLabel: 'Stay', tone: 'danger' },
      );
      if (!leave) {
        return;
      }
    }
    this.focusKey = '';
    this.load(key);
  }

  load(key: string): void {
    this.selected = key;
    this.status = '';
    this.error = '';
    this.query = '';
    this.show = 'all';
    this.api.get<any>(`/api/config/modules/${key}`).subscribe({
      next: (s) => {
        this.settingsDoc = s;
        this.rows = toRows((s?.settings as Record<string, unknown>) || {});
        this.serverProblems = {};
        this.refresh();
        this.revealFocusKey();
      },
      error: (err) => (this.error = err?.error?.message ?? 'Failed to load module'),
    });
  }

  /** Recomputes everything the page shows from the rows. Called after every edit. */
  refresh(): void {
    const stored = (this.settingsDoc?.settings as Record<string, unknown>) || {};
    this.typedKeys = new Set(this.fields.map((f) => f.key));
    this.diff = diffRows(stored, this.rows);
    this.changedSet = new Set([...this.diff.changed, ...this.diff.added]);
    this.problems = rowProblems(this.rows, this.fields);
    this.counts = keyCounts(this.rows, this.fields);
    this.visible = filterRows(this.rows, {
      query: this.query,
      show: this.show,
      fields: this.fields,
      changed: this.changedSet,
    });
  }

  setQuery(value: string): void {
    this.query = value;
    this.refresh();
  }

  setShow(value: RowFilter): void {
    this.show = value;
    this.refresh();
  }

  filterCount(id: RowFilter): number {
    switch (id) {
      case 'typed':
        return this.counts.typed;
      case 'custom':
        return this.counts.custom;
      case 'changed':
        return this.changedSet.size;
      default:
        return this.rows.length;
    }
  }

  fieldOf(key: string): SettingFieldDef | undefined {
    return this.fields.find((f) => f.key === key);
  }

  originOf(key: string): KeyOrigin {
    return keyOrigin(key, this.typedKeys);
  }

  originLabel(key: string): string {
    const origin = this.originOf(key);
    return origin === 'typed' ? 'Typed' : origin === 'platform' ? 'Platform key' : 'Custom key';
  }

  notInUse(key: string): boolean {
    return this.originOf(key) === 'typed' && isNotYetInUse(this.selected, key);
  }

  readonly notInUseLabel = NOT_IN_USE_LABEL;

  errorFor(row: SettingRow): string {
    return this.problems[row.key] || this.serverProblems[row.key] || '';
  }

  optionsFor(row: SettingRow): string[] {
    const options = this.fieldOf(row.key)?.options ?? [];
    return row.kind === 'string' || row.kind === 'number' ? options : [];
  }

  /** An edit clears a server complaint about that key; the next save checks it again. */
  touched(row: SettingRow): void {
    delete this.serverProblems[row.key];
    this.status = '';
    this.refresh();
  }

  setBoolean(row: SettingRow, on: boolean): void {
    row.value = on;
    this.touched(row);
  }

  setNumber(row: SettingRow, raw: string): void {
    row.value = raw.trim() === '' ? null : Number(raw);
    this.touched(row);
  }

  setNumberChoice(row: SettingRow, raw: string): void {
    row.value = Number(raw);
    this.touched(row);
  }

  setText(row: SettingRow, text: string): void {
    row.text = text;
    row.value = text;
    this.touched(row);
  }

  setList(row: SettingRow, list: string[]): void {
    row.value = list;
    this.touched(row);
  }

  setKind(row: SettingRow, kind: string): void {
    const i = this.rows.indexOf(row);
    if (i >= 0 && row.isNew) {
      this.rows[i] = retypeRow(row, kind as SettingKind);
      this.touched(this.rows[i]);
    }
  }

  save(): void {
    if (!this.settingsDoc || this.busy) return;
    this.refresh();
    const settings = buildSettings(this.rows);
    if (!settings || this.hasProblems) {
      const [key] = Object.keys(this.problems);
      this.error = key ? `Not saved. Fix ${key}: ${this.problems[key]}` : 'Not saved. Fix the highlighted keys.';
      if (key) this.scrollToRow(key);
      return;
    }
    this.busy = true;
    this.error = '';
    const body = {
      ...this.settingsDoc,
      moduleKey: this.selected,
      settings,
    };
    this.api.put<any>(`/api/config/modules/${this.selected}`, body).subscribe({
      next: (s) => {
        this.busy = false;
        this.settingsDoc = s;
        this.rows = toRows((s?.settings as Record<string, unknown>) || {});
        this.serverProblems = {};
        this.refresh();
        this.status = `${this.selected} settings saved`;
      },
      error: (err) => {
        this.busy = false;
        this.serverProblems = mapServerProblems(err?.error?.data, this.fields);
        this.error = err?.error?.message ?? 'Save failed';
        this.refresh();
        const [key] = Object.keys(this.serverProblems);
        if (key) this.scrollToRow(key);
      },
    });
  }

  discard(): void {
    this.rows = toRows((this.settingsDoc?.settings as Record<string, unknown>) || {});
    this.serverProblems = {};
    this.error = '';
    this.refresh();
  }

  async addKey(): Promise<void> {
    const key = await this.dialog.prompt('New setting key', { confirmLabel: 'Add', required: true });
    if (!key?.trim()) return;
    if (this.rows.some((r) => r.key === key.trim())) {
      this.error = 'Key already exists';
      return;
    }
    this.error = '';
    this.rows.push(newRow(key.trim()));
    this.show = 'all';
    this.query = '';
    this.refresh();
    this.scrollToRow(key.trim());
  }

  async removeRow(row: SettingRow): Promise<void> {
    const saved = !row.isNew;
    const message = saved
      ? `Remove the key "${row.key}" from ${this.selected}? Its current value is ${describeValue(row)}. It is deleted from the saved settings when you press Save.`
      : `Remove the new key "${row.key}"?`;
    const ok = await this.dialog.confirm(message, {
      title: 'Remove key',
      confirmLabel: 'Remove key',
      tone: 'danger',
    });
    if (!ok) return;
    const i = this.rows.indexOf(row);
    if (i >= 0) {
      this.rows.splice(i, 1);
    }
    this.refresh();
  }

  rowId(key: string): string {
    return `ms-row-${key}`;
  }

  private revealFocusKey(): void {
    this.focusMissing = '';
    if (!this.focusKey) return;
    if (this.rows.some((r) => r.key === this.focusKey)) {
      this.scrollToRow(this.focusKey);
    } else {
      this.focusMissing = this.focusKey;
    }
  }

  private scrollToRow(key: string): void {
    setTimeout(() => {
      const el = document.getElementById(this.rowId(key));
      el?.scrollIntoView({ block: 'center' });
      el?.querySelector<HTMLElement>('input, textarea, select, button')?.focus({ preventScroll: true });
    }, 50);
  }
}
