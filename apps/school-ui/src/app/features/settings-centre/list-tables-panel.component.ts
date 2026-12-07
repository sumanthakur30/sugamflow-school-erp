import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthSessionService } from '../../core/auth-session.service';
import {
  EffectiveListColumn,
  EffectiveListConfig,
  LIST_DENSITIES,
  LIST_EDIT_SCOPES,
  LIST_PAGE_SIZES,
  LIST_ROLE_OPTIONS,
  ListConfigQuery,
  ListConfigScope,
  ListDensity,
  ListPageSummary,
  PAGE_ADMISSION_APPLICATIONS,
  SchoolListConfigSaveRequest,
} from '../../shared/list-toolbar/list-config.models';
import { ListConfigService } from '../../shared/list-toolbar/list-config.service';
import { mapHttpError } from '../../shared/ui/http-error.util';
import { canEditSettings } from './settings-categories';

interface EditorColumn {
  key: string;
  label: string;
  defaultLabel: string;
  visible: boolean;
  sequence: number;
  mandatory: boolean;
  locked: boolean;
  lockedBy?: string | null;
  inheritedFrom?: string | null;
  parentLocked: boolean;
  sortable: boolean;
  source?: string;
  width: string;
  align: 'left' | 'center' | 'right';
}

@Component({
  selector: 'sf-list-tables-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="ltp">
      <div class="ltp-head">
        <h3>List &amp; Table Configuration</h3>
        <p class="muted">
          School → Campus → Role inheritance for registered list pages. Applications is the primary
          editable page. More-specific layers win unless a parent locks the column or view.
          Hiding a column does not authorize export (export ≠ hide). School/campus/role saves are
          audited — review or roll back from
          <a routerLink="/admin/audit">Config audit</a>
          (entity type LIST_VIEW_CONFIG).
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
          <select [ngModel]="moduleFilter()" (ngModelChange)="onModuleChange($event)" [disabled]="loadingPages()">
            <option value="">All modules</option>
            @for (m of modules(); track m) {
              <option [value]="m">{{ moduleLabel(m) }}</option>
            }
          </select>
        </label>
        <label>
          <span>Page</span>
          <select
            [ngModel]="selectedPageKey()"
            (ngModelChange)="onPageChange($event)"
            [disabled]="loadingPages() || !filteredPages().length"
          >
            @for (p of filteredPages(); track p.pageKey) {
              <option [value]="p.pageKey">{{ p.title || p.pageKey }}</option>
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
        @if (selectedPage(); as page) {
          <a class="open-page" [routerLink]="page.routePath || '/admin/admission'">Open page</a>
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

        @if (filterActionSummary(); as summary) {
          <div class="pilot-summary muted" aria-label="Filters and actions from registry">
            <span>Filters: {{ summary.filters }}</span>
            <span>Actions: {{ summary.actions }}</span>
            <span class="pilot-note">Applications pilot reads these from effective config (Phase 5).</span>
          </div>
        }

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
            <span>Density</span>
            <select
              [ngModel]="density()"
              (ngModelChange)="setDensity($event)"
              [disabled]="!canEdit || busy()"
            >
              @for (d of densities; track d.value) {
                <option [value]="d.value">{{ d.label }}</option>
              }
            </select>
          </label>
          <label>
            <span>Page size</span>
            <select
              [ngModel]="pageSize()"
              (ngModelChange)="setPageSize($event)"
              [disabled]="!canEdit || busy()"
            >
              @for (s of pageSizes; track s) {
                <option [value]="s">{{ s }}</option>
              }
            </select>
          </label>
          <label>
            <span>Default sort</span>
            <select
              [ngModel]="sortBy()"
              (ngModelChange)="setSortBy($event)"
              [disabled]="!canEdit || busy()"
            >
              @for (c of columns(); track c.key) {
                @if (c.sortable) {
                  <option [value]="c.key">{{ c.label || c.key }}</option>
                }
              }
            </select>
          </label>
          <label>
            <span>Direction</span>
            <select
              [ngModel]="sortDir()"
              (ngModelChange)="setSortDir($event)"
              [disabled]="!canEdit || busy()"
            >
              <option value="ASC">Ascending</option>
              <option value="DESC">Descending</option>
            </select>
          </label>
        </div>

        <div class="preview" [attr.data-density]="density()" aria-label="Live preview">
          <div class="preview-toolbar">
            <span class="preview-title">{{ draft()!.title || selectedPageKey() }}</span>
            <span class="preview-chip">{{ pageSize() }} / page</span>
            <span class="preview-chip">{{ densityLabel() }}</span>
            <span class="preview-chip">{{ resolvedFrom() }}</span>
          </div>
          <table>
            <thead>
              <tr>
                @for (c of visibleColumns(); track c.key) {
                  <th [style.width]="c.width || null" [style.text-align]="c.align || 'left'">
                    {{ c.label || c.key }}
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (row of sampleRows; track row) {
                <tr>
                  @for (c of visibleColumns(); track c.key) {
                    <td [style.text-align]="c.align || 'left'">{{ sampleCell(c.key, row) }}</td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>

        <table class="editor">
          <thead>
            <tr>
              <th>Order</th>
              <th>Visible</th>
              <th>Lock</th>
              <th>Column</th>
              <th>Label</th>
              <th>Width</th>
              <th>Align</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (c of columns(); track c.key; let i = $index) {
              <tr [class.locked-row]="c.parentLocked">
                <td class="seq">{{ i + 1 }}</td>
                <td>
                  <input
                    type="checkbox"
                    [checked]="c.visible"
                    [disabled]="!canEdit || busy() || c.mandatory || c.parentLocked"
                    (change)="setVisible(c.key, $any($event.target).checked)"
                  />
                </td>
                <td>
                  <input
                    type="checkbox"
                    [checked]="c.locked"
                    [disabled]="!canEdit || busy() || c.parentLocked"
                    (change)="setLocked(c.key, $any($event.target).checked)"
                    [attr.aria-label]="'Lock ' + c.key"
                  />
                </td>
                <td>
                  <code>{{ c.key }}</code>
                  <div class="hints">
                    @if (c.mandatory) {
                      <span class="chip">Mandatory</span>
                    }
                    @if (c.source === 'FORM') {
                      <span class="chip">From form</span>
                    }
                    @if (c.inheritedFrom) {
                      <span class="chip muted-chip">{{ c.inheritedFrom }}</span>
                    }
                    @if (c.locked || c.parentLocked) {
                      <span class="chip warn">Locked{{ c.lockedBy ? ' by ' + c.lockedBy : '' }}</span>
                    }
                  </div>
                </td>
                <td>
                  <input
                    type="text"
                    [ngModel]="c.label"
                    (ngModelChange)="setLabel(c.key, $event)"
                    [disabled]="!canEdit || busy() || c.parentLocked"
                    maxlength="64"
                  />
                </td>
                <td>
                  <input
                    type="text"
                    class="width"
                    [ngModel]="c.width"
                    (ngModelChange)="setWidth(c.key, $event)"
                    [disabled]="!canEdit || busy() || c.parentLocked"
                    placeholder="e.g. 8rem"
                    maxlength="32"
                  />
                </td>
                <td>
                  <select
                    [ngModel]="c.align"
                    (ngModelChange)="setAlign(c.key, $event)"
                    [disabled]="!canEdit || busy() || c.parentLocked"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </td>
                <td class="move">
                  <button type="button" class="icon-btn" (click)="move(c.key, -1)" [disabled]="!canEdit || busy() || c.parentLocked || i === 0" aria-label="Move up">↑</button>
                  <button type="button" class="icon-btn" (click)="move(c.key, 1)" [disabled]="!canEdit || busy() || c.parentLocked || i === columns().length - 1" aria-label="Move down">↓</button>
                </td>
              </tr>
            }
          </tbody>
        </table>

        @if (canEdit) {
          <div class="actions">
            <button type="button" class="btn" (click)="save()" [disabled]="busy() || !dirty()">
              {{ busy() ? 'Saving…' : 'Save' }}
            </button>
            <button type="button" class="btn ghost" (click)="cancel()" [disabled]="busy() || !dirty()">
              Cancel
            </button>
            <button type="button" class="btn ghost" (click)="reset()" [disabled]="busy()">
              Reset this scope
            </button>
          </div>
        }
      }
    </div>
  `,
  styles: [
    `
      .ltp { margin: 1rem 0 1.5rem; padding: 0.85rem 1rem; border: 1px solid var(--sf-border, #dce4df); border-radius: var(--sf-radius, 8px); background: var(--sf-panel, #fff); }
      .ltp-head h3 { margin: 0 0 0.25rem; font-size: 1.05rem; color: var(--sf-text, #26352e); }
      .muted { color: var(--sf-text-muted, #64736a); margin: 0 0 0.75rem; font-size: 0.9rem; }
      .err { color: #b91c1c; margin-bottom: 0.5rem; }
      .ok { color: #047857; margin-bottom: 0.5rem; }
      .note { background: #eff6ff; color: #1e3a8a; padding: 0.55rem 0.7rem; border-radius: 8px; margin-bottom: 0.75rem; font-size: 0.88rem; }
      .selectors, .defaults { display: flex; flex-wrap: wrap; gap: 0.75rem 1rem; align-items: end; margin: 0 0 0.85rem; }
      .selectors label, .defaults label { display: grid; gap: 0.25rem; font-size: 0.82rem; color: var(--sf-text-muted, #64736a); }
      .defaults label.check { display: flex; align-items: center; gap: 0.4rem; grid-auto-flow: column; }
      select, input[type='text'] { border: 1px solid var(--sf-border, #dce4df); border-radius: 6px; padding: 0.35rem 0.5rem; font: inherit; color: var(--sf-text, #26352e); background: #fff; min-width: 8rem; }
      .open-page { font-size: 0.88rem; color: var(--sf-primary, #176b45); align-self: center; }
      .meta { margin: 0 0 0.65rem; font-size: 0.82rem; }
      .pilot-summary { display: flex; flex-wrap: wrap; gap: 0.75rem 1.25rem; margin: 0 0 0.85rem; font-size: 0.82rem; }
      .pilot-note { color: var(--sf-text-muted, #64736a); }
      .preview { margin: 0 0 1rem; border: 1px dashed var(--sf-border, #dce4df); border-radius: 8px; background: #f8faf9; overflow: auto; }
      .preview-toolbar { display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center; padding: 0.55rem 0.7rem; border-bottom: 1px solid var(--sf-border, #dce4df); background: #fff; }
      .preview-title { font-weight: 600; color: var(--sf-text, #26352e); margin-right: auto; }
      .preview-chip { font-size: 0.75rem; padding: 0.15rem 0.45rem; border-radius: 999px; background: var(--sf-table-head, #e8efeb); color: var(--sf-text-muted, #64736a); }
      .preview table, .editor { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
      .preview th, .preview td { border-bottom: 1px solid #e2e8f0; padding: 0.4rem 0.55rem; text-align: left; white-space: nowrap; }
      .preview[data-density='COMPACT'] th, .preview[data-density='COMPACT'] td { padding: 0.25rem 0.45rem; font-size: 0.82rem; }
      .preview[data-density='SPACIOUS'] th, .preview[data-density='SPACIOUS'] td { padding: 0.65rem 0.7rem; }
      .editor { margin-top: 0.25rem; }
      .editor th, .editor td { border-bottom: 1px solid #e2e8f0; padding: 0.45rem 0.35rem; text-align: left; vertical-align: middle; }
      .editor th { font-size: 0.78rem; color: var(--sf-text-muted, #64736a); font-weight: 600; }
      .locked-row { background: #f8fafc; }
      .seq { width: 2.5rem; color: var(--sf-text-muted, #64736a); }
      code { font-size: 0.78rem; background: #f1f5f9; padding: 0.1rem 0.3rem; border-radius: 4px; }
      .hints { display: flex; flex-wrap: wrap; gap: 0.25rem; margin-top: 0.2rem; }
      .chip { font-size: 0.7rem; padding: 0.05rem 0.35rem; border-radius: 999px; background: #eef2ff; color: #3730a3; }
      .chip.muted-chip { background: #f1f5f9; color: #475569; }
      .chip.warn { background: #fff7ed; color: #9a3412; }
      .width { max-width: 6.5rem; }
      .move { white-space: nowrap; }
      .icon-btn { border: 1px solid var(--sf-border, #dce4df); background: #fff; border-radius: 4px; padding: 0.15rem 0.4rem; cursor: pointer; margin-right: 0.15rem; }
      .icon-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.85rem; }
      .btn { border: 0; background: var(--sf-primary, #176b45); color: #fff; border-radius: 6px; padding: 0.45rem 0.8rem; cursor: pointer; font: inherit; }
      .btn:disabled { opacity: 0.55; cursor: not-allowed; }
      .btn.ghost { background: #f1f5f9; color: #0f172a; }
      @media (max-width: 900px) {
        .editor th:nth-child(6), .editor td:nth-child(6),
        .editor th:nth-child(7), .editor td:nth-child(7) { display: none; }
      }
    `,
  ],
})
export class ListTablesPanelComponent implements OnInit {
  private readonly lists = inject(ListConfigService);
  private readonly auth = inject(AuthSessionService);

  readonly canEdit = canEditSettings(this.auth.getRole(), this.auth.getPermissions());
  readonly densities = LIST_DENSITIES;
  readonly pageSizes = LIST_PAGE_SIZES;
  readonly editScopes = LIST_EDIT_SCOPES;
  readonly roleOptions = LIST_ROLE_OPTIONS;
  readonly sampleRows = [1, 2, 3];

  readonly loadingPages = signal(true);
  readonly loadingConfig = signal(false);
  readonly busy = signal(false);
  readonly dirty = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly pages = signal<ListPageSummary[]>([]);
  readonly moduleFilter = signal('');
  readonly selectedPageKey = signal(PAGE_ADMISSION_APPLICATIONS);
  readonly editScope = signal<Exclude<ListConfigScope, 'USER' | 'SYSTEM'>>('SCHOOL');
  readonly editRoleCode = signal<string>('TEACHER');
  readonly draft = signal<EffectiveListConfig | null>(null);
  readonly columns = signal<EditorColumn[]>([]);
  readonly density = signal<ListDensity>('COMFORTABLE');
  readonly pageSize = signal(50);
  readonly sortBy = signal('updatedAt');
  readonly sortDir = signal<'ASC' | 'DESC'>('DESC');
  readonly customized = signal(false);
  readonly viewLocked = signal(false);
  readonly viewLockedDraft = signal(false);
  readonly resolvedFrom = signal('SYSTEM');
  readonly inheritanceChain = signal<string[]>([]);

  private baselineJson = '';

  readonly modules = computed(() => {
    const set = new Set<string>();
    for (const p of this.pages()) {
      if (p.moduleKey) set.add(p.moduleKey);
    }
    return [...set].sort();
  });

  readonly filteredPages = computed(() => {
    const mod = this.moduleFilter();
    const all = this.pages();
    return mod ? all.filter((p) => p.moduleKey === mod) : all;
  });

  readonly selectedPage = computed(() =>
    this.pages().find((p) => p.pageKey === this.selectedPageKey()) || null,
  );

  readonly visibleColumns = computed(() => this.columns().filter((c) => c.visible));

  readonly densityLabel = computed(
    () => LIST_DENSITIES.find((d) => d.value === this.density())?.label || this.density(),
  );

  readonly filterActionSummary = computed(() => {
    const cfg = this.draft();
    if (!cfg) return null;
    const filters = (cfg.filters || [])
      .map((f) => {
        const key = String((f as { key?: unknown }).key || '');
        const visible = (f as { visible?: unknown }).visible !== false;
        return key ? `${key}${visible ? '' : ' (hidden)'}` : '';
      })
      .filter(Boolean);
    const actions = (cfg.actions || [])
      .map((a) => {
        const key = String((a as { key?: unknown }).key || '');
        const visible = (a as { visible?: unknown }).visible !== false;
        return key ? `${key}${visible ? '' : ' (hidden)'}` : '';
      })
      .filter(Boolean);
    if (!filters.length && !actions.length) return null;
    return {
      filters: filters.join(', ') || '—',
      actions: actions.join(', ') || '—',
    };
  });

  ngOnInit(): void {
    this.loadPages();
  }

  scopeLabel(): string {
    return LIST_EDIT_SCOPES.find((s) => s.value === this.editScope())?.label || this.editScope();
  }

  moduleLabel(moduleKey: string): string {
    const labels: Record<string, string> = {
      admission: 'Admission',
      student: 'Students',
      staff: 'Staff',
      fee: 'Fees',
      exam: 'Exams',
    };
    return labels[moduleKey] || moduleKey;
  }

  onModuleChange(module: string): void {
    this.moduleFilter.set(module || '');
    const pages = this.filteredPages();
    if (!pages.some((p) => p.pageKey === this.selectedPageKey()) && pages[0]) {
      this.onPageChange(pages[0].pageKey);
    }
  }

  onPageChange(pageKey: string): void {
    if (!pageKey || pageKey === this.selectedPageKey()) {
      if (pageKey && !this.draft()) {
        this.loadConfig(pageKey);
      }
      return;
    }
    this.selectedPageKey.set(pageKey);
    this.loadConfig(pageKey);
  }

  onScopeChange(scope: string): void {
    const next =
      scope === 'CAMPUS' || scope === 'ROLE' || scope === 'SCHOOL' ? scope : 'SCHOOL';
    this.editScope.set(next);
    this.loadConfig(this.selectedPageKey());
  }

  onRoleChange(role: string): void {
    this.editRoleCode.set(role || 'TEACHER');
    if (this.editScope() === 'ROLE') {
      this.loadConfig(this.selectedPageKey());
    }
  }

  setDensity(value: string): void {
    this.density.set((value as ListDensity) || 'COMFORTABLE');
    this.markDirty();
  }

  setPageSize(value: string | number): void {
    this.pageSize.set(Number(value) || 50);
    this.markDirty();
  }

  setSortBy(value: string): void {
    this.sortBy.set(value || 'updatedAt');
    this.markDirty();
  }

  setSortDir(value: string): void {
    this.sortDir.set(value === 'ASC' ? 'ASC' : 'DESC');
    this.markDirty();
  }

  setViewLocked(locked: boolean): void {
    this.viewLockedDraft.set(locked);
    this.markDirty();
  }

  setVisible(key: string, visible: boolean): void {
    this.columns.update((cols) =>
      cols.map((c) =>
        c.key === key && !c.mandatory && !c.parentLocked ? { ...c, visible } : c,
      ),
    );
    this.markDirty();
  }

  setLocked(key: string, locked: boolean): void {
    this.columns.update((cols) =>
      cols.map((c) => (c.key === key && !c.parentLocked ? { ...c, locked } : c)),
    );
    this.markDirty();
  }

  setLabel(key: string, label: string): void {
    this.columns.update((cols) =>
      cols.map((c) => (c.key === key && !c.parentLocked ? { ...c, label } : c)),
    );
    this.markDirty();
  }

  setWidth(key: string, width: string): void {
    this.columns.update((cols) =>
      cols.map((c) => (c.key === key && !c.parentLocked ? { ...c, width } : c)),
    );
    this.markDirty();
  }

  setAlign(key: string, align: string): void {
    const next = align === 'center' || align === 'right' ? align : 'left';
    this.columns.update((cols) =>
      cols.map((c) => (c.key === key && !c.parentLocked ? { ...c, align: next } : c)),
    );
    this.markDirty();
  }

  move(key: string, delta: number): void {
    const cols = [...this.columns()];
    const idx = cols.findIndex((c) => c.key === key);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= cols.length) return;
    if (cols[idx].parentLocked || cols[target].parentLocked) return;
    const [row] = cols.splice(idx, 1);
    cols.splice(target, 0, row);
    this.columns.set(cols.map((c, i) => ({ ...c, sequence: (i + 1) * 10 })));
    this.markDirty();
  }

  sampleCell(key: string, row: number): string {
    const samples: Record<string, string[]> = {
      admissionNo: ['A-1001', 'A-1002', 'A-1003'],
      rollNo: ['12', '15', '18'],
      fullName: ['Aarav Sharma', 'Diya Patel', 'Kabir Khan'],
      fatherName: ['R. Sharma', 'N. Patel', 'I. Khan'],
      classApplied: ['Grade 5', 'Grade 6', 'Grade 7'],
      sectionLetter: ['A', 'B', 'A'],
      mobile: ['98xxxxx21', '97xxxxx44', '96xxxxx09'],
      status: ['Submitted', 'Under review', 'Approved'],
      step: ['Documents', 'Interview', 'Fee'],
      updatedAt: ['Today 9:12', 'Yesterday', 'Mon 14:02'],
    };
    return samples[key]?.[row - 1] || `Sample ${row}`;
  }

  cancel(): void {
    const pageKey = this.selectedPageKey();
    if (pageKey) this.loadConfig(pageKey);
  }

  save(): void {
    if (!this.canEdit) return;
    const pageKey = this.selectedPageKey();
    if (!pageKey) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    this.lists.saveSchoolConfig(pageKey, this.buildSaveBody(), this.query()).subscribe({
      next: (cfg) => {
        this.applyConfig(cfg);
        this.busy.set(false);
        this.message.set(`Saved ${this.scopeLabel().toLowerCase()}.`);
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(mapHttpError(err, 'Could not save list configuration.').message);
      },
    });
  }

  reset(): void {
    if (!this.canEdit) return;
    const pageKey = this.selectedPageKey();
    if (!pageKey) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    this.lists.resetSchoolConfig(pageKey, this.query()).subscribe({
      next: (cfg) => {
        this.applyConfig(cfg);
        this.busy.set(false);
        this.message.set(`Reset ${this.scopeLabel().toLowerCase()}.`);
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(mapHttpError(err, 'Could not reset list configuration.').message);
      },
    });
  }

  private query(): ListConfigQuery {
    const scope = this.editScope();
    return {
      scope,
      branchId: scope === 'CAMPUS' ? this.auth.getBranchId() || 'main' : null,
      roleCode: scope === 'ROLE' ? this.editRoleCode() : null,
    };
  }

  private loadPages(): void {
    this.loadingPages.set(true);
    this.lists.listPages().subscribe({
      next: (pages) => {
        const list = pages?.length ? pages : [];
        this.pages.set(list);
        this.loadingPages.set(false);
        const preferred =
          list.find((p) => p.pageKey === PAGE_ADMISSION_APPLICATIONS)?.pageKey ||
          list[0]?.pageKey ||
          '';
        if (preferred) {
          this.selectedPageKey.set(preferred);
          this.loadConfig(preferred);
        } else {
          this.error.set('No registered list pages yet.');
        }
      },
      error: (err) => {
        this.loadingPages.set(false);
        this.error.set(mapHttpError(err, 'Could not load list pages.').message);
      },
    });
  }

  private loadConfig(pageKey: string): void {
    if (!pageKey) return;
    this.loadingConfig.set(true);
    this.error.set('');
    this.message.set('');
    this.lists.schoolConfig(pageKey, this.query()).subscribe({
      next: (cfg) => {
        this.applyConfig(cfg);
        this.loadingConfig.set(false);
      },
      error: (err) => {
        this.loadingConfig.set(false);
        this.draft.set(null);
        this.error.set(mapHttpError(err, 'Could not load list configuration.').message);
      },
    });
  }

  private applyConfig(cfg: EffectiveListConfig): void {
    this.draft.set(cfg);
    this.density.set(((cfg.density as ListDensity) || 'COMFORTABLE') as ListDensity);
    this.pageSize.set(cfg.pageSize || 50);
    this.sortBy.set(cfg.sortBy || 'updatedAt');
    this.sortDir.set(cfg.sortDir === 'ASC' ? 'ASC' : 'DESC');
    this.customized.set(!!cfg.customized);
    this.viewLocked.set(!!cfg.viewLocked);
    // Checkbox reflects lock owned by the scope being edited (not an ancestor lock alone).
    this.viewLockedDraft.set(
      !!cfg.viewLocked && (cfg.resolvedFrom === this.editScope() || this.editScope() === 'SCHOOL'),
    );
    this.resolvedFrom.set(cfg.resolvedFrom || 'SYSTEM');
    this.inheritanceChain.set(cfg.inheritanceChain || []);
    const cols = [...(cfg.columns || [])]
      .sort((a, b) => (a.sequence || 0) - (b.sequence || 0))
      .map((c, i) => this.toEditorColumn(c, i));
    this.columns.set(cols);
    this.baselineJson = this.snapshot();
    this.dirty.set(false);
  }

  private toEditorColumn(c: EffectiveListColumn, index: number): EditorColumn {
    const align =
      c.align === 'center' || c.align === 'right' ? c.align : ('left' as const);
    const lockedBy = c.lockedBy || null;
    const parentLocked = !!c.locked && !!lockedBy && lockedBy !== this.editScope();
    return {
      key: c.key,
      label: c.label || c.key,
      defaultLabel: c.label || c.key,
      visible: c.mandatory ? true : c.visible !== false,
      sequence: c.sequence ?? (index + 1) * 10,
      mandatory: !!c.mandatory,
      locked: !!c.locked && (!lockedBy || lockedBy === this.editScope()),
      lockedBy,
      inheritedFrom: c.inheritedFrom || null,
      parentLocked,
      sortable: !!c.sortable,
      source: c.source,
      width: c.width || '',
      align,
    };
  }

  private buildSaveBody(): SchoolListConfigSaveRequest {
    return {
      columns: this.columns().map((c, i) => ({
        key: c.key,
        visible: c.visible,
        sequence: (i + 1) * 10,
        label: c.label?.trim() || undefined,
        width: c.width?.trim() || undefined,
        align: c.align,
        locked: c.parentLocked ? true : c.locked,
      })),
      sortBy: this.sortBy(),
      sortDir: this.sortDir(),
      pageSize: this.pageSize(),
      density: this.density(),
      locked: this.viewLockedDraft(),
    };
  }

  private snapshot(): string {
    return JSON.stringify(this.buildSaveBody());
  }

  private markDirty(): void {
    this.dirty.set(this.snapshot() !== this.baselineJson);
    this.message.set('');
  }
}
