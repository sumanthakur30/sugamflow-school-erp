import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  EffectiveListColumn,
  EffectiveListConfig,
  ListSavedView,
  ListSavedViewPayload,
  SchoolListConfigSaveRequest,
} from './list-config.models';
import { ListConfigService } from './list-config.service';

export interface ListPersonalizeColumn {
  key: string;
  label: string;
  visible: boolean;
  locked?: boolean;
  mandatory?: boolean;
  sequence?: number;
}

export interface ListPersonalizeApplyEvent {
  columns: ListPersonalizeColumn[];
  sortBy?: string;
  sortDir?: string;
  pageSize?: number;
  filters?: Record<string, unknown>;
  viewId?: number | null;
  source: 'picker' | 'view' | 'reset';
}

@Component({
  selector: 'sf-list-personalize',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="lp" [class.open]="open">
      <button
        type="button"
        class="secondary lp-toggle"
        (click)="toggle()"
        [attr.aria-expanded]="open"
        [attr.aria-controls]="panelId"
      >
        Columns &amp; views
      </button>

      @if (open) {
        <div class="lp-panel panel" [id]="panelId" role="region" aria-label="List personalization">
          @if (error) {
            <p class="lp-error" role="alert">{{ error }}</p>
          }
          @if (status) {
            <p class="lp-status" role="status">{{ status }}</p>
          }

          <div class="lp-section">
            <div class="lp-section-head">
              <strong>Columns</strong>
              <span class="muted">Locked / mandatory stay on</span>
            </div>
            <ul class="lp-cols">
              @for (col of draft; track col.key) {
                <li>
                  <label [class.locked]="col.locked || col.mandatory">
                    <input
                      type="checkbox"
                      [checked]="col.visible"
                      [disabled]="!!col.locked || !!col.mandatory || busy"
                      (change)="toggleColumn(col, $any($event.target).checked)"
                    />
                    <span>{{ col.label }}</span>
                    @if (col.mandatory) {
                      <em>required</em>
                    } @else if (col.locked) {
                      <em>locked</em>
                    }
                  </label>
                </li>
              }
            </ul>
            <div class="lp-actions">
              <button type="button" class="primary" (click)="saveAsMyPrefs()" [disabled]="busy || !pageKey">
                {{ busy ? 'Saving…' : 'Save as my prefs' }}
              </button>
              <button type="button" class="secondary" (click)="resetMyPrefs()" [disabled]="busy || !pageKey">
                Reset my prefs
              </button>
            </div>
          </div>

          <div class="lp-section">
            <div class="lp-section-head">
              <strong>Saved views</strong>
            </div>
            <label class="lp-view-select">
              <span class="sr-only">Saved view</span>
              <select [(ngModel)]="selectedViewId" name="savedView" [disabled]="busy || !views.length">
                <option [ngValue]="null">Select a view…</option>
                @for (view of views; track view.id) {
                  <option [ngValue]="view.id">
                    {{ view.name }}{{ view.shared ? ' (shared)' : '' }}
                  </option>
                }
              </select>
            </label>
            <div class="lp-actions">
              <button
                type="button"
                class="secondary"
                (click)="applySelectedView()"
                [disabled]="busy || selectedViewId == null"
              >
                Apply view
              </button>
              <button
                type="button"
                class="secondary"
                (click)="deleteSelectedView()"
                [disabled]="busy || !canDeleteSelected"
              >
                Delete
              </button>
            </div>
            <div class="lp-save-row">
              <input
                type="text"
                [(ngModel)]="newViewName"
                name="newViewName"
                placeholder="Name this view…"
                maxlength="128"
                [disabled]="busy"
              />
              <button type="button" class="secondary" (click)="saveNewView()" [disabled]="busy || !newViewName.trim()">
                Save view
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .lp {
        position: relative;
        display: inline-flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 0.35rem;
      }
      .lp-toggle {
        white-space: nowrap;
      }
      .lp-panel {
        position: absolute;
        z-index: 40;
        top: calc(100% + 0.35rem);
        right: 0;
        width: min(22rem, 92vw);
        padding: 0.85rem 0.95rem;
        box-shadow: 0 10px 28px rgba(20, 40, 30, 0.12);
      }
      .lp-section + .lp-section {
        margin-top: 0.9rem;
        padding-top: 0.85rem;
        border-top: 1px solid var(--sf-border, #dce4df);
      }
      .lp-section-head {
        display: flex;
        justify-content: space-between;
        gap: 0.5rem;
        align-items: baseline;
        margin-bottom: 0.45rem;
        font-size: 0.86rem;
      }
      .lp-cols {
        list-style: none;
        margin: 0;
        padding: 0;
        max-height: 14rem;
        overflow: auto;
      }
      .lp-cols li {
        margin: 0.2rem 0;
      }
      .lp-cols label {
        display: flex;
        gap: 0.45rem;
        align-items: center;
        font-size: 0.86rem;
      }
      .lp-cols label.locked {
        opacity: 0.78;
      }
      .lp-cols em {
        margin-left: auto;
        font-style: normal;
        font-size: 0.72rem;
        color: var(--sf-text-muted, #64736a);
      }
      .lp-actions,
      .lp-save-row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.45rem;
        margin-top: 0.55rem;
      }
      .lp-view-select,
      .lp-save-row input {
        width: 100%;
      }
      .lp-view-select select,
      .lp-save-row input {
        width: 100%;
        min-height: 2.2rem;
      }
      .lp-error {
        color: #9b1c1c;
        margin: 0 0 0.5rem;
        font-size: 0.84rem;
      }
      .lp-status {
        margin: 0 0 0.5rem;
        font-size: 0.84rem;
      }
      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        border: 0;
      }
      .muted {
        color: var(--sf-text-muted, #64736a);
        font-size: 0.78rem;
      }
    `,
  ],
})
export class ListPersonalizeComponent implements OnChanges {
  private readonly api = inject(ListConfigService);

  @Input({ required: true }) pageKey = '';
  /** Effective / catalog columns used to seed the picker. */
  @Input() columns: Array<EffectiveListColumn | ListPersonalizeColumn> = [];
  @Input() sortBy = 'updatedAt';
  @Input() sortDir: 'ASC' | 'DESC' | string = 'DESC';
  @Input() pageSize = 50;
  @Input() filters: Record<string, unknown> = {};
  /** Optional snapshot from last effective load (for lock/mandatory badges). */
  @Input() effective: EffectiveListConfig | null = null;

  @Output() applied = new EventEmitter<ListPersonalizeApplyEvent>();

  open = false;
  busy = false;
  error = '';
  status = '';
  draft: ListPersonalizeColumn[] = [];
  views: ListSavedView[] = [];
  selectedViewId: number | null = null;
  newViewName = '';
  readonly panelId = `lp-${Math.random().toString(36).slice(2, 9)}`;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['columns'] || changes['effective']) {
      this.draft = this.toDraft(this.columns);
    }
    if (changes['pageKey'] && this.pageKey) {
      this.reloadViews();
    }
  }

  get canDeleteSelected(): boolean {
    const view = this.views.find((v) => v.id === this.selectedViewId);
    return !!view?.ownedByMe;
  }

  toggle(): void {
    this.open = !this.open;
    this.error = '';
    this.status = '';
    if (this.open) {
      this.draft = this.toDraft(this.columns);
      this.reloadViews();
    }
  }

  toggleColumn(col: ListPersonalizeColumn, visible: boolean): void {
    if (col.locked || col.mandatory) return;
    col.visible = visible;
  }

  saveAsMyPrefs(): void {
    if (!this.pageKey) return;
    this.busy = true;
    this.error = '';
    this.status = '';
    const body: SchoolListConfigSaveRequest = {
      columns: this.draft.map((c, i) => ({
        key: c.key,
        visible: c.visible,
        sequence: (i + 1) * 10,
        label: c.label,
      })),
      sortBy: this.sortBy,
      sortDir: this.sortDir,
      pageSize: this.pageSize,
    };
    this.api.saveUserConfig(this.pageKey, body).subscribe({
      next: () => {
        this.busy = false;
        this.status = 'Saved as your preferences.';
        this.applied.emit({
          columns: this.draft.map((c) => ({ ...c })),
          sortBy: this.sortBy,
          sortDir: this.sortDir,
          pageSize: this.pageSize,
          filters: this.filters,
          source: 'picker',
        });
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Could not save preferences';
      },
    });
  }

  resetMyPrefs(): void {
    if (!this.pageKey) return;
    this.busy = true;
    this.error = '';
    this.status = '';
    this.api.resetUserConfig(this.pageKey).subscribe({
      next: (cfg) => {
        this.busy = false;
        this.status = 'Reset your preferences.';
        const cols = (cfg?.columns || []).map((c) => ({
          key: String(c.key),
          label: String(c.label || c.key),
          visible: c.visible !== false,
          locked: !!c.locked,
          mandatory: !!c.mandatory,
          sequence: c.sequence,
        }));
        this.draft = cols.length ? cols : this.toDraft(this.columns);
        this.applied.emit({
          columns: this.draft.map((c) => ({ ...c })),
          sortBy: cfg?.sortBy || this.sortBy,
          sortDir: cfg?.sortDir || this.sortDir,
          pageSize: cfg?.pageSize || this.pageSize,
          source: 'reset',
          viewId: null,
        });
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Could not reset preferences';
      },
    });
  }

  saveNewView(): void {
    const name = this.newViewName.trim();
    if (!this.pageKey || !name) return;
    this.busy = true;
    this.error = '';
    this.status = '';
    const payload = this.currentPayload();
    this.api.createSavedView(this.pageKey, { name, payload }).subscribe({
      next: (view) => {
        this.busy = false;
        this.newViewName = '';
        this.status = `Saved view “${view.name}”.`;
        this.reloadViews(view.id);
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Could not save view';
      },
    });
  }

  applySelectedView(): void {
    const view = this.views.find((v) => v.id === this.selectedViewId);
    if (!view?.payload) return;
    this.applyPayload(view.payload, view.id);
    this.status = `Applied “${view.name}”.`;
  }

  deleteSelectedView(): void {
    const view = this.views.find((v) => v.id === this.selectedViewId);
    if (!view?.ownedByMe || !this.pageKey) return;
    this.busy = true;
    this.error = '';
    this.api.deleteSavedView(this.pageKey, view.id).subscribe({
      next: () => {
        this.busy = false;
        this.selectedViewId = null;
        this.status = `Deleted “${view.name}”.`;
        this.reloadViews();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Could not delete view';
      },
    });
  }

  private applyPayload(payload: ListSavedViewPayload, viewId: number | null): void {
    const byKey = new Map(this.draft.map((c) => [c.key, c]));
    if (Array.isArray(payload.columns) && payload.columns.length) {
      const ordered = [...payload.columns].sort(
        (a, b) => (a.sequence ?? 0) - (b.sequence ?? 0),
      );
      const next: ListPersonalizeColumn[] = [];
      const seen = new Set<string>();
      for (const col of ordered) {
        const base = byKey.get(col.key);
        if (!base) continue;
        const visible =
          base.mandatory || base.locked ? true : col.visible !== false;
        next.push({
          ...base,
          visible,
          sequence: col.sequence ?? base.sequence,
          label: col.label || base.label,
        });
        seen.add(col.key);
      }
      for (const col of this.draft) {
        if (seen.has(col.key)) continue;
        next.push({ ...col });
      }
      this.draft = next;
    }
    this.applied.emit({
      columns: this.draft.map((c) => ({ ...c })),
      sortBy: payload.sortBy || this.sortBy,
      sortDir: payload.sortDir || this.sortDir,
      pageSize: payload.pageSize || this.pageSize,
      filters:
        payload.filters && !Array.isArray(payload.filters)
          ? (payload.filters as Record<string, unknown>)
          : this.filters,
      viewId,
      source: 'view',
    });
  }

  private currentPayload(): ListSavedViewPayload {
    return {
      columns: this.draft.map((c, i) => ({
        key: c.key,
        visible: c.visible,
        sequence: (i + 1) * 10,
        label: c.label,
      })),
      sortBy: this.sortBy,
      sortDir: this.sortDir,
      pageSize: this.pageSize,
      filters: this.filters,
    };
  }

  private reloadViews(selectId?: number): void {
    if (!this.pageKey) return;
    this.api.listSavedViews(this.pageKey).subscribe((list) => {
      this.views = list || [];
      if (selectId != null) {
        this.selectedViewId = selectId;
      }
    });
  }

  private toDraft(
    columns: Array<EffectiveListColumn | ListPersonalizeColumn>,
  ): ListPersonalizeColumn[] {
    const fromEffective = this.effective?.columns || [];
    const lockByKey = new Map(
      fromEffective.map((c) => [
        c.key,
        { locked: !!c.locked, mandatory: !!c.mandatory, label: c.label },
      ]),
    );
    return (columns || [])
      .filter((c) => !!c?.key)
      .map((c, i) => {
        const meta = lockByKey.get(c.key);
        const mandatory =
          'mandatory' in c ? !!(c as ListPersonalizeColumn).mandatory : !!meta?.mandatory;
        const locked =
          'locked' in c ? !!(c as ListPersonalizeColumn).locked : !!meta?.locked;
        const visible =
          mandatory || locked
            ? true
            : 'visible' in c
              ? (c as { visible?: boolean }).visible !== false
              : true;
        return {
          key: c.key,
          label: String(c.label || meta?.label || c.key),
          visible,
          locked,
          mandatory,
          sequence: 'sequence' in c ? (c as { sequence?: number }).sequence : (i + 1) * 10,
        };
      });
  }
}
