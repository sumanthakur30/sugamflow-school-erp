import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthSessionService } from '../../core/auth-session.service';
import {
  EffectiveFormLayout,
  FORM_EDIT_SCOPES,
  FORM_LAYOUT_MODES,
  FORM_ROLE_OPTIONS,
  FORM_STUDENTS_ADMIT,
  FormLayoutConfigQuery,
  FormLayoutConfigScope,
  FormLayoutModeOption,
  FormLayoutSummary,
  SchoolFormLayoutSaveRequest,
} from '../../shared/form-layout/form-layout-config.models';
import { FormLayoutConfigService } from '../../shared/form-layout/form-layout-config.service';
import { mapHttpError } from '../../shared/ui/http-error.util';
import { canEditSettings } from './settings-categories';

interface EditorTab {
  key: string;
  label: string;
  hint: string;
  defaultLabel: string;
  visible: boolean;
  sequence: number;
  mandatory: boolean;
  locked: boolean;
  lockedBy?: string | null;
  inheritedFrom?: string | null;
  parentLocked: boolean;
  sectionIds: string[];
}

@Component({
  selector: 'sf-form-layouts-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="flp">
      <div class="flp-head">
        <h3>Form Layout Configuration</h3>
        <p class="muted">
          School → Campus → Role inheritance for registered long forms. Student Admission, Admission
          Application, Student Master, wave-1 hosts (gate pass, school/compliance profile, leads),
          and wave-2 registry seeds (fee structure, staff, compliance documents) are listed here.
          More-specific layers win unless a parent locks the tab or view. Hiding a tab does not skip
          required-field validation on submit (D10). Field enablement stays in
          <a routerLink="/admin/admission/form-settings">Admission Form Settings</a>
          / Form Builder; this desk owns tabs only (D8). School/campus/role saves are audited —
          review or roll back from
          <a routerLink="/admin/audit">Config audit</a>
          (entity type FORM_LAYOUT_CONFIG; rollback re-applies to settings). Per-user last tab and
          compact density are saved from the live form (<code>/me</code>), not in this admin editor.
        </p>
      </div>

      @if (error()) {
        <div class="err" role="alert">{{ error() }}</div>
      }
      @if (message()) {
        <div class="ok" role="status">{{ message() }}</div>
      }

      <div class="selectors">
        <label>
          <span>Module</span>
          <select [ngModel]="moduleFilter()" (ngModelChange)="onModuleChange($event)" [disabled]="loadingForms()">
            <option value="">All modules</option>
            @for (m of modules(); track m) {
              <option [value]="m">{{ moduleLabel(m) }}</option>
            }
          </select>
        </label>
        <label>
          <span>Form</span>
          <select
            [ngModel]="selectedFormKey()"
            (ngModelChange)="onFormChange($event)"
            [disabled]="loadingForms() || !filteredForms().length"
          >
            @for (f of filteredForms(); track f.formKey) {
              <option [value]="f.formKey">{{ f.title || f.formKey }}</option>
            }
          </select>
        </label>
        <label>
          <span>Edit scope</span>
          <select [ngModel]="editScope()" (ngModelChange)="onScopeChange($event)" [disabled]="loadingConfig()">
            @for (s of editScopes; track s.value) {
              <option [value]="s.value">{{ s.label }}</option>
            }
          </select>
        </label>
        @if (editScope() === 'ROLE') {
          <label>
            <span>Role</span>
            <select [ngModel]="editRoleCode()" (ngModelChange)="onRoleChange($event)" [disabled]="loadingConfig()">
              @for (r of roleOptions; track r) {
                <option [value]="r">{{ r }}</option>
              }
            </select>
          </label>
        }
        @if (selectedForm(); as form) {
          <a class="open-page" [routerLink]="form.routePath || '/admin/students'">Open form</a>
        }
      </div>

      @if (loadingConfig()) {
        <p class="muted">Loading configuration…</p>
      } @else if (draft()) {
        @if (!canEdit) {
          <div class="note" role="note">
            View only — need a config-admin role or MANAGE_INSTITUTION_SETTINGS to edit.
          </div>
        }

        <div class="meta muted">
          Editing {{ scopeLabel() }}
          · Effective from {{ resolvedFrom() }}
          @if (inheritanceChain().length) {
            · Chain {{ inheritanceChain().join(' → ') }}
          }
          @if (viewLocked()) {
            · view locked for lower scopes
          }
          @if (customized()) {
            · customized
          } @else {
            · using system defaults
          }
          @if (dirty()) {
            · unsaved changes
          }
        </div>

        <div class="defaults">
          <label class="check">
            <input
              type="checkbox"
              [checked]="viewLockedDraft()"
              [disabled]="!canEdit || busy()"
              (change)="setViewLocked($any($event.target).checked)"
            />
            <span>Lock this {{ scopeLabel().toLowerCase() }} for lower scopes</span>
          </label>
          <label>
            <span>Layout mode</span>
            <select
              [ngModel]="layoutMode()"
              (ngModelChange)="setLayoutMode($event)"
              [disabled]="!canEdit || busy()"
            >
              @for (m of layoutModes; track m.value) {
                <option [value]="m.value">{{ m.label }}</option>
              }
            </select>
          </label>
        </div>

        <div class="preview" [attr.data-layout]="layoutMode()" aria-label="Live preview">
          <div class="preview-toolbar">
            <strong>{{ selectedForm()?.title || selectedFormKey() }}</strong>
            <span class="muted">{{ layoutModeLabel() }} · {{ visibleTabs().length }} tabs · {{ resolvedFrom() }}</span>
          </div>
          @if (layoutMode() === 'SINGLE') {
            <div class="preview-stack">
              @for (tab of visibleTabs(); track tab.key) {
                <div class="preview-section">
                  <h4>{{ tab.label }}</h4>
                  <p class="muted">{{ sectionPreview(tab) }}</p>
                </div>
              }
            </div>
          } @else {
            <div class="preview-tabs" role="tablist">
              @for (tab of visibleTabs(); track tab.key; let i = $index) {
                <button
                  type="button"
                  class="preview-tab"
                  [class.active]="i === previewTab()"
                  (click)="previewTab.set(i)"
                >
                  {{ tab.label }}
                </button>
              }
            </div>
            @if (visibleTabs()[previewTab()]; as active) {
              <div class="preview-section">
                <h4>{{ active.label }}</h4>
                @if (active.hint) {
                  <p class="muted">{{ active.hint }}</p>
                }
                <p class="muted">{{ sectionPreview(active) }}</p>
              </div>
            }
          }
        </div>

        <div class="editor" role="table" aria-label="Tab editor">
          <div class="editor-head" role="row">
            <span>Order</span>
            <span>Visible</span>
            <span>Lock</span>
            <span>Key</span>
            <span>Label</span>
            <span>Hint</span>
            <span>Sections</span>
            <span></span>
          </div>
          @for (tab of tabs(); track tab.key; let i = $index) {
            <div class="editor-row" role="row" [class.locked-row]="tab.parentLocked">
              <span class="seq">{{ i + 1 }}</span>
              <label class="check">
                <input
                  type="checkbox"
                  [checked]="tab.visible"
                  [disabled]="!canEdit || busy() || tab.mandatory || tab.parentLocked"
                  (change)="setVisible(tab.key, $any($event.target).checked)"
                />
              </label>
              <label class="check">
                <input
                  type="checkbox"
                  [checked]="tab.locked"
                  [disabled]="!canEdit || busy() || tab.parentLocked"
                  (change)="setLocked(tab.key, $any($event.target).checked)"
                />
              </label>
              <div>
                <code>{{ tab.key }}</code>
                <div class="hints">
                  @if (tab.mandatory) {
                    <span class="chip">Mandatory</span>
                  }
                  @if (tab.inheritedFrom) {
                    <span class="chip muted-chip">{{ tab.inheritedFrom }}</span>
                  }
                  @if (tab.locked || tab.parentLocked) {
                    <span class="chip warn">Locked{{ tab.lockedBy ? ' by ' + tab.lockedBy : '' }}</span>
                  }
                </div>
              </div>
              <input
                type="text"
                [ngModel]="tab.label"
                (ngModelChange)="setLabel(tab.key, $event)"
                [disabled]="!canEdit || busy() || tab.parentLocked"
              />
              <input
                type="text"
                [ngModel]="tab.hint"
                (ngModelChange)="setHint(tab.key, $event)"
                [disabled]="!canEdit || busy() || tab.parentLocked"
              />
              <span class="sections muted">{{ tab.sectionIds.join(', ') || '—' }}</span>
              <span class="move">
                <button
                  type="button"
                  (click)="move(tab.key, -1)"
                  [disabled]="!canEdit || busy() || tab.parentLocked || i === 0"
                >
                  ↑
                </button>
                <button
                  type="button"
                  (click)="move(tab.key, 1)"
                  [disabled]="!canEdit || busy() || tab.parentLocked || i === tabs().length - 1"
                >
                  ↓
                </button>
              </span>
            </div>
          }
        </div>

        @if (canEdit) {
          <div class="actions">
            <button type="button" class="primary" (click)="save()" [disabled]="busy() || !dirty()">
              Save
            </button>
            <button type="button" (click)="cancel()" [disabled]="busy()">Cancel</button>
            <button type="button" class="danger" (click)="reset()" [disabled]="busy()">
              Reset this scope
            </button>
          </div>
        }
      }
    </div>
  `,
  styles: [
    `
      .flp {
        display: grid;
        gap: 1rem;
      }
      .flp-head h3 {
        margin: 0 0 0.35rem;
      }
      .muted {
        color: var(--sf-muted, #667085);
      }
      .err {
        background: #fef3f2;
        color: #b42318;
        padding: 0.65rem 0.85rem;
        border-radius: 8px;
      }
      .ok {
        background: #ecfdf3;
        color: #027a48;
        padding: 0.65rem 0.85rem;
        border-radius: 8px;
      }
      .note {
        background: #fff8eb;
        border: 1px solid #f5d9a8;
        padding: 0.65rem 0.85rem;
        border-radius: 8px;
      }
      .selectors {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem 1rem;
        align-items: end;
      }
      .selectors label,
      .defaults label:not(.check) {
        display: grid;
        gap: 0.25rem;
        font-size: 0.85rem;
      }
      .selectors select,
      .defaults select,
      .editor-row input[type='text'] {
        min-width: 10rem;
        padding: 0.4rem 0.55rem;
        border: 1px solid #d0d5dd;
        border-radius: 8px;
        background: #fff;
      }
      .open-page {
        align-self: center;
      }
      .defaults {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem 1.25rem;
        align-items: center;
      }
      .check {
        display: inline-flex;
        gap: 0.4rem;
        align-items: center;
      }
      .preview {
        border: 1px dashed #c7cdd8;
        border-radius: 12px;
        padding: 0.85rem;
        background: #fafbfc;
      }
      .preview-toolbar {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
        margin-bottom: 0.75rem;
      }
      .preview-tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        margin-bottom: 0.75rem;
      }
      .preview-tab {
        border: 1px solid #d0d5dd;
        background: #fff;
        border-radius: 999px;
        padding: 0.35rem 0.75rem;
        cursor: pointer;
      }
      .preview-tab.active {
        background: #101828;
        color: #fff;
        border-color: #101828;
      }
      .preview-section {
        background: #fff;
        border: 1px solid #e4e7ec;
        border-radius: 10px;
        padding: 0.75rem 0.9rem;
      }
      .preview-section h4 {
        margin: 0 0 0.25rem;
      }
      .preview-stack {
        display: grid;
        gap: 0.65rem;
      }
      .editor {
        display: grid;
        gap: 0.35rem;
        overflow-x: auto;
      }
      .editor-head,
      .editor-row {
        display: grid;
        grid-template-columns: 3.5rem 4rem 3.5rem 8rem 1fr 1fr 1.2fr 5rem;
        gap: 0.5rem;
        align-items: center;
        min-width: 52rem;
      }
      .editor-head {
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--sf-muted, #667085);
      }
      .editor-row {
        background: #fff;
        border: 1px solid #e4e7ec;
        border-radius: 10px;
        padding: 0.45rem 0.55rem;
      }
      .editor-row.locked-row {
        background: #f8fafc;
        opacity: 0.92;
      }
      .seq {
        font-variant-numeric: tabular-nums;
      }
      .hints {
        display: flex;
        flex-wrap: wrap;
        gap: 0.25rem;
        margin-top: 0.2rem;
      }
      .chip {
        font-size: 0.7rem;
        border: 1px solid #d0d5dd;
        border-radius: 999px;
        padding: 0.05rem 0.4rem;
      }
      .muted-chip {
        color: var(--sf-muted, #667085);
      }
      .chip.warn {
        border-color: #f5d9a8;
        background: #fff8eb;
        color: #b54708;
      }
      .sections {
        font-size: 0.8rem;
        word-break: break-word;
      }
      .move {
        display: flex;
        gap: 0.25rem;
      }
      .move button,
      .actions button {
        border: 1px solid #d0d5dd;
        background: #fff;
        border-radius: 8px;
        padding: 0.4rem 0.7rem;
        cursor: pointer;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
      }
      .actions .primary {
        background: #101828;
        color: #fff;
        border-color: #101828;
      }
      .actions .danger {
        color: #b42318;
        border-color: #fecdca;
      }
      .actions button:disabled,
      .move button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
    `,
  ],
})
export class FormLayoutsPanelComponent implements OnInit {
  private readonly auth = inject(AuthSessionService);
  private readonly layouts = inject(FormLayoutConfigService);

  readonly canEdit = canEditSettings(this.auth.getRole(), this.auth.getPermissions());
  readonly layoutModes = FORM_LAYOUT_MODES;
  readonly editScopes = FORM_EDIT_SCOPES;
  readonly roleOptions = FORM_ROLE_OPTIONS;

  readonly loadingForms = signal(true);
  readonly loadingConfig = signal(false);
  readonly busy = signal(false);
  readonly dirty = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly forms = signal<FormLayoutSummary[]>([]);
  readonly moduleFilter = signal('');
  readonly selectedFormKey = signal(FORM_STUDENTS_ADMIT);
  readonly editScope = signal<Exclude<FormLayoutConfigScope, 'USER' | 'SYSTEM'>>('SCHOOL');
  readonly editRoleCode = signal<string>('TEACHER');
  readonly draft = signal<EffectiveFormLayout | null>(null);
  readonly tabs = signal<EditorTab[]>([]);
  readonly layoutMode = signal<FormLayoutModeOption>('TABS');
  readonly customized = signal(false);
  readonly viewLocked = signal(false);
  readonly viewLockedDraft = signal(false);
  readonly resolvedFrom = signal('SYSTEM');
  readonly inheritanceChain = signal<string[]>([]);
  readonly previewTab = signal(0);

  private baselineJson = '';

  readonly modules = computed(() => {
    const set = new Set<string>();
    for (const f of this.forms()) {
      if (f.moduleKey) set.add(f.moduleKey);
    }
    return [...set].sort();
  });

  readonly filteredForms = computed(() => {
    const mod = this.moduleFilter();
    const all = this.forms();
    return mod ? all.filter((f) => f.moduleKey === mod) : all;
  });

  readonly selectedForm = computed(
    () => this.forms().find((f) => f.formKey === this.selectedFormKey()) || null,
  );

  readonly visibleTabs = computed(() => this.tabs().filter((t) => t.visible));

  readonly layoutModeLabel = computed(
    () => FORM_LAYOUT_MODES.find((m) => m.value === this.layoutMode())?.label || this.layoutMode(),
  );

  ngOnInit(): void {
    this.loadForms();
  }

  scopeLabel(): string {
    return FORM_EDIT_SCOPES.find((s) => s.value === this.editScope())?.label || this.editScope();
  }

  moduleLabel(moduleKey: string): string {
    const labels: Record<string, string> = {
      student: 'Students',
      admission: 'Admission',
      staff: 'Staff',
    };
    return labels[moduleKey] || moduleKey;
  }

  sectionPreview(tab: EditorTab): string {
    const ids = tab.sectionIds?.length ? tab.sectionIds.join(' · ') : 'No engine sections';
    return `Groups: ${ids}`;
  }

  onModuleChange(module: string): void {
    this.moduleFilter.set(module || '');
    const forms = this.filteredForms();
    if (!forms.some((f) => f.formKey === this.selectedFormKey()) && forms[0]) {
      this.onFormChange(forms[0].formKey);
    }
  }

  onFormChange(formKey: string): void {
    if (!formKey || formKey === this.selectedFormKey()) {
      if (formKey && !this.draft()) {
        this.loadConfig(formKey);
      }
      return;
    }
    this.selectedFormKey.set(formKey);
    this.loadConfig(formKey);
  }

  onScopeChange(scope: string): void {
    const next =
      scope === 'CAMPUS' || scope === 'ROLE' || scope === 'SCHOOL' ? scope : 'SCHOOL';
    this.editScope.set(next);
    this.loadConfig(this.selectedFormKey());
  }

  onRoleChange(role: string): void {
    this.editRoleCode.set(role || 'TEACHER');
    if (this.editScope() === 'ROLE') {
      this.loadConfig(this.selectedFormKey());
    }
  }

  setLayoutMode(value: string): void {
    const next =
      value === 'SINGLE' || value === 'WIZARD_STEPS' || value === 'TABS' ? value : 'TABS';
    this.layoutMode.set(next);
    this.markDirty();
  }

  setViewLocked(locked: boolean): void {
    this.viewLockedDraft.set(locked);
    this.markDirty();
  }

  setVisible(key: string, visible: boolean): void {
    this.tabs.update((tabs) =>
      tabs.map((t) =>
        t.key === key && !t.mandatory && !t.parentLocked ? { ...t, visible } : t,
      ),
    );
    this.markDirty();
  }

  setLocked(key: string, locked: boolean): void {
    this.tabs.update((tabs) =>
      tabs.map((t) => (t.key === key && !t.parentLocked ? { ...t, locked } : t)),
    );
    this.markDirty();
  }

  setLabel(key: string, label: string): void {
    this.tabs.update((tabs) =>
      tabs.map((t) => (t.key === key && !t.parentLocked ? { ...t, label } : t)),
    );
    this.markDirty();
  }

  setHint(key: string, hint: string): void {
    this.tabs.update((tabs) =>
      tabs.map((t) => (t.key === key && !t.parentLocked ? { ...t, hint } : t)),
    );
    this.markDirty();
  }

  move(key: string, delta: number): void {
    const tabs = [...this.tabs()];
    const idx = tabs.findIndex((t) => t.key === key);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= tabs.length) return;
    if (tabs[idx].parentLocked || tabs[target].parentLocked) return;
    const [row] = tabs.splice(idx, 1);
    tabs.splice(target, 0, row);
    this.tabs.set(tabs.map((t, i) => ({ ...t, sequence: (i + 1) * 10 })));
    this.previewTab.set(0);
    this.markDirty();
  }

  cancel(): void {
    const formKey = this.selectedFormKey();
    if (formKey) this.loadConfig(formKey);
  }

  save(): void {
    if (!this.canEdit) return;
    const formKey = this.selectedFormKey();
    if (!formKey) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    this.layouts.saveSchoolConfig(formKey, this.buildSaveBody(), this.query()).subscribe({
      next: (cfg) => {
        this.applyConfig(cfg);
        this.busy.set(false);
        this.message.set(`Saved ${this.scopeLabel().toLowerCase()}.`);
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(mapHttpError(err, 'Could not save form layout.').message);
      },
    });
  }

  reset(): void {
    if (!this.canEdit) return;
    const formKey = this.selectedFormKey();
    if (!formKey) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    this.layouts.resetSchoolConfig(formKey, this.query()).subscribe({
      next: (cfg) => {
        this.applyConfig(cfg);
        this.busy.set(false);
        this.message.set(`Reset ${this.scopeLabel().toLowerCase()}.`);
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(mapHttpError(err, 'Could not reset form layout.').message);
      },
    });
  }

  private query(): FormLayoutConfigQuery {
    const scope = this.editScope();
    return {
      scope,
      branchId: scope === 'CAMPUS' ? this.auth.getBranchId() || 'main' : null,
      roleCode: scope === 'ROLE' ? this.editRoleCode() : null,
    };
  }

  private loadForms(): void {
    this.loadingForms.set(true);
    this.layouts.listForms().subscribe({
      next: (rows) => {
        this.forms.set(rows || []);
        this.loadingForms.set(false);
        const key = this.selectedFormKey();
        if (!rows?.some((r) => r.formKey === key) && rows?.[0]) {
          this.selectedFormKey.set(rows[0].formKey);
        }
        this.loadConfig(this.selectedFormKey());
      },
      error: (err) => {
        this.loadingForms.set(false);
        this.error.set(mapHttpError(err, 'Could not load form layouts.').message);
      },
    });
  }

  private loadConfig(formKey: string): void {
    if (!formKey) return;
    this.loadingConfig.set(true);
    this.error.set('');
    this.message.set('');
    this.layouts.schoolConfig(formKey, this.query()).subscribe({
      next: (cfg) => {
        this.applyConfig(cfg);
        this.loadingConfig.set(false);
      },
      error: (err) => {
        this.loadingConfig.set(false);
        this.draft.set(null);
        this.error.set(mapHttpError(err, 'Could not load form layout.').message);
      },
    });
  }

  private applyConfig(cfg: EffectiveFormLayout): void {
    this.draft.set(cfg);
    this.resolvedFrom.set(cfg.resolvedFrom || 'SYSTEM');
    this.customized.set(!!cfg.customized);
    this.viewLocked.set(!!cfg.viewLocked);
    this.viewLockedDraft.set(
      !!cfg.viewLocked && (cfg.resolvedFrom === this.editScope() || this.editScope() === 'SCHOOL'),
    );
    this.inheritanceChain.set(cfg.inheritanceChain || []);
    const mode =
      cfg.layoutMode === 'SINGLE' || cfg.layoutMode === 'WIZARD_STEPS' || cfg.layoutMode === 'TABS'
        ? cfg.layoutMode
        : 'TABS';
    this.layoutMode.set(mode);
    const tabs = [...(cfg.tabs || [])]
      .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0))
      .map((t, i) => this.toEditorTab(t, i));
    this.tabs.set(tabs);
    this.previewTab.set(0);
    this.baselineJson = JSON.stringify(this.buildSaveBody());
    this.dirty.set(false);
  }

  private toEditorTab(
    t: NonNullable<EffectiveFormLayout['tabs']>[number],
    index: number,
  ): EditorTab {
    const lockedBy = t.lockedBy || null;
    const parentLocked = !!t.locked && !!lockedBy && lockedBy !== this.editScope();
    return {
      key: t.key,
      label: t.label || t.key,
      hint: t.hint || '',
      defaultLabel: t.label || t.key,
      visible: t.mandatory ? true : t.visible !== false,
      sequence: t.sequence ?? (index + 1) * 10,
      mandatory: !!t.mandatory,
      locked: !!t.locked && (!lockedBy || lockedBy === this.editScope()),
      lockedBy,
      inheritedFrom: t.inheritedFrom || null,
      parentLocked,
      sectionIds: [...(t.sectionIds || [])],
    };
  }

  private buildSaveBody(): SchoolFormLayoutSaveRequest {
    return {
      layoutMode: this.layoutMode(),
      locked: this.viewLockedDraft(),
      tabs: this.tabs().map((t, i) => ({
        key: t.key,
        visible: t.visible,
        sequence: (i + 1) * 10,
        label: t.label?.trim() || undefined,
        hint: t.hint?.trim() || undefined,
        locked: t.parentLocked ? true : t.locked,
      })),
    };
  }

  private markDirty(): void {
    this.dirty.set(JSON.stringify(this.buildSaveBody()) !== this.baselineJson);
    this.message.set('');
  }
}
