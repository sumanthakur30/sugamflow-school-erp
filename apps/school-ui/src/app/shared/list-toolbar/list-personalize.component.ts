import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  EventEmitter,
  HostBinding,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  inject,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  EffectiveListColumn,
  EffectiveListConfig,
  ListSavedView,
  ListSavedViewPayload,
  SchoolListConfigSaveRequest,
} from './list-config.models';
import { ListConfigService } from './list-config.service';
import { DialogService } from '../ui/dialog.service';
import { SfIconComponent } from '../ui/icon.component';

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
  imports: [CommonModule, FormsModule, SfIconComponent],
  template: `
    <div class="lp" [class.open]="open">
      <button
        type="button"
        class="secondary lp-toggle"
        (click)="toggle($event)"
        [attr.aria-expanded]="open"
        [attr.aria-controls]="panelId"
      >
        Columns &amp; Views
      </button>

      @if (open) {
        <div class="lp-backdrop" (click)="close()" aria-hidden="true"></div>
        <div
          class="lp-panel"
          [id]="panelId"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lp-title"
          [attr.aria-describedby]="'lp-subtitle'"
        >
          <header class="lp-head">
            <div class="lp-head-text">
              <h2 id="lp-title">Columns &amp; Views</h2>
              <p id="lp-subtitle" class="lp-subtitle">
                Customize your table and manage saved views.
              </p>
            </div>
            <button type="button" class="lp-close" aria-label="Close" (click)="close()">
              <sf-icon name="close" [size]="16" />
            </button>
          </header>

          <div class="lp-body">
            @if (error) {
              <p class="lp-error" role="alert">{{ error }}</p>
            }
            @if (status) {
              <p class="lp-status" role="status">{{ status }}</p>
            }

            <section class="lp-section" aria-labelledby="lp-cols-heading">
              <div class="lp-section-head">
                <div>
                  <h3 id="lp-cols-heading">Visible Columns</h3>
                  <p class="lp-section-hint">Locked and required columns stay on.</p>
                </div>
                <div class="lp-section-actions">
                  <button type="button" class="lp-linkish" (click)="selectAllColumns()" [disabled]="busy">
                    Select All
                  </button>
                  <button type="button" class="lp-linkish" (click)="resetMyPrefs()" [disabled]="busy || !pageKey">
                    Reset
                  </button>
                </div>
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
                      <span class="lp-col-label">{{ col.label }}</span>
                      @if (col.mandatory) {
                        <em>required</em>
                      } @else if (col.locked) {
                        <em>locked</em>
                      }
                    </label>
                  </li>
                }
              </ul>
            </section>

            <section class="lp-section" aria-labelledby="lp-views-heading">
              <div class="lp-section-head">
                <div>
                  <h3 id="lp-views-heading">Saved Views</h3>
                  <p class="lp-section-hint">Apply a saved layout, or remove one you own.</p>
                </div>
              </div>

              @if (!views.length) {
                <p class="lp-empty" role="status">No saved views yet. Name your current layout below to create one.</p>
              } @else {
                <ul class="lp-views" role="list">
                  @for (view of views; track view.id) {
                    <li
                      class="lp-view"
                      [class.active]="selectedViewId === view.id"
                      [class.shared]="!!view.shared"
                    >
                      <button
                        type="button"
                        class="lp-view-main"
                        (click)="applyView(view)"
                        [disabled]="busy || !view.payload"
                        [attr.aria-current]="selectedViewId === view.id ? 'true' : null"
                      >
                        <span class="lp-view-name">{{ view.name }}</span>
                        @if (view.shared) {
                          <span class="lp-view-badge">shared</span>
                        }
                      </button>
                      <div class="lp-view-actions">
                        <button
                          type="button"
                          class="tiny secondary"
                          (click)="applyView(view)"
                          [disabled]="busy || !view.payload"
                        >
                          Apply
                        </button>
                        <button
                          type="button"
                          class="tiny danger"
                          (click)="confirmDeleteView(view)"
                          [disabled]="busy || !view.ownedByMe"
                          [attr.title]="view.ownedByMe ? 'Delete view' : 'Only the owner can delete'"
                        >
                          Delete
                        </button>
                      </div>
                    </li>
                  }
                </ul>
              }
            </section>

            <section class="lp-section" aria-labelledby="lp-save-heading">
              <div class="lp-section-head">
                <div>
                  <h3 id="lp-save-heading">Save Current View</h3>
                  <p class="lp-section-hint">Store today’s columns, sort, and filters as a named view.</p>
                </div>
              </div>
              <div class="lp-save-row">
                <label class="lp-save-field">
                  <span class="sr-only">View name</span>
                  <input
                    type="text"
                    [(ngModel)]="newViewName"
                    name="newViewName"
                    placeholder="Name this view…"
                    maxlength="128"
                    [disabled]="busy"
                    (keydown.enter)="$event.preventDefault(); saveNewView()"
                  />
                </label>
                <button
                  type="button"
                  class="primary"
                  (click)="saveNewView()"
                  [disabled]="busy || !newViewName.trim() || !pageKey"
                >
                  Save
                </button>
              </div>
            </section>
          </div>

          <footer class="lp-foot">
            <button type="button" class="secondary" (click)="close()" [disabled]="busy">Close</button>
            <button type="button" class="primary" (click)="saveAsMyPrefs()" [disabled]="busy || !pageKey">
              {{ busy ? 'Saving…' : 'Save as my prefs' }}
            </button>
          </footer>
        </div>
      }
    </div>
  `,
  styles: [
    `
      :host {
        position: relative;
        display: inline-block;
        z-index: 1;
        max-width: 100%;
      }
      /* Must sit above sticky inbox ACTIONS (typically z-index 1–3). Parent
         .list-chrome-row also bumps via .sf-lp-open / :has(.lp-host-open). */
      :host(.lp-host-open) {
        z-index: 60;
        isolation: isolate;
      }
      .lp {
        position: relative;
        display: inline-flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 0.35rem;
        z-index: 1;
      }
      .lp.open {
        z-index: 2;
      }
      .lp-toggle {
        white-space: nowrap;
      }
      .lp-backdrop {
        display: none;
      }
      .lp-panel {
        position: absolute;
        z-index: 120;
        top: calc(100% + 0.4rem);
        right: 0;
        display: flex;
        flex-direction: column;
        width: min(26rem, calc(100vw - 1.5rem));
        max-height: min(36rem, calc(100vh - 5.5rem));
        max-width: calc(100vw - 1rem);
        overflow: hidden;
        background: #fff;
        background: var(--sf-panel, #fff);
        color: var(--sf-text, #26352e);
        border: 1px solid var(--sf-border, #dce4df);
        border-radius: calc(var(--sf-radius, 8px) + 2px);
        box-shadow: 0 12px 32px rgba(22, 56, 44, 0.16), 0 2px 8px rgba(22, 56, 44, 0.06);
      }
      .lp-head,
      .lp-foot {
        flex: 0 0 auto;
        background: #fff;
        background: var(--sf-panel, #fff);
      }
      .lp-head {
        display: flex;
        align-items: flex-start;
        gap: 0.65rem;
        padding: 0.9rem 1rem 0.75rem;
        border-bottom: 1px solid var(--sf-border, #dce4df);
      }
      .lp-head-text {
        flex: 1;
        min-width: 0;
      }
      .lp-head h2 {
        margin: 0;
        font-size: 1rem;
        font-weight: 700;
        color: var(--sf-text, #26352e);
      }
      .lp-subtitle {
        margin: 0.2rem 0 0;
        font-size: 0.8rem;
        line-height: 1.35;
        color: var(--sf-text-muted, #64736a);
        font-weight: 500;
      }
      .lp-close {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 2rem;
        height: 2rem;
        margin: -0.2rem -0.25rem 0 0;
        border: 0;
        border-radius: var(--sf-radius, 8px);
        background: transparent;
        color: var(--sf-text-muted, #64736a);
        cursor: pointer;
      }
      .lp-close:hover {
        background: color-mix(in srgb, var(--sf-primary, #176b45) 8%, #fff);
        color: var(--sf-primary, #176b45);
      }
      .lp-body {
        flex: 1 1 auto;
        min-height: 0;
        overflow: auto;
        padding: 0.75rem 1rem 0.35rem;
        overscroll-behavior: contain;
      }
      .lp-section + .lp-section {
        margin-top: 0.95rem;
        padding-top: 0.85rem;
        border-top: 1px solid var(--sf-border, #dce4df);
      }
      .lp-section-head {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
        align-items: flex-start;
        margin-bottom: 0.55rem;
      }
      .lp-section-head h3 {
        margin: 0;
        font-size: 0.86rem;
        font-weight: 700;
      }
      .lp-section-hint {
        margin: 0.15rem 0 0;
        font-size: 0.75rem;
        color: var(--sf-text-muted, #64736a);
        font-weight: 500;
      }
      .lp-section-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.55rem;
        justify-content: flex-end;
      }
      .lp-linkish {
        border: 0;
        background: transparent;
        color: var(--sf-primary, #176b45);
        font-size: 0.78rem;
        font-weight: 700;
        cursor: pointer;
        padding: 0.15rem 0;
      }
      .lp-linkish:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .lp-cols,
      .lp-views {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .lp-cols {
        display: grid;
        gap: 0.15rem;
        max-height: 12.5rem;
        overflow: auto;
        padding-right: 0.15rem;
      }
      .lp-cols label {
        display: flex;
        gap: 0.5rem;
        align-items: center;
        padding: 0.35rem 0.4rem;
        border-radius: calc(var(--sf-radius, 8px) - 2px);
        font-size: 0.86rem;
        font-weight: 500;
        cursor: pointer;
      }
      .lp-cols label:hover {
        background: color-mix(in srgb, var(--sf-primary, #176b45) 6%, #fff);
      }
      .lp-cols label.locked {
        opacity: 0.82;
        cursor: default;
      }
      .lp-cols label.locked:hover {
        background: transparent;
      }
      .lp-cols input {
        width: 1rem;
        height: 1rem;
        min-height: 0;
        accent-color: var(--sf-primary, #176b45);
        flex: 0 0 auto;
      }
      .lp-col-label {
        flex: 1;
        min-width: 0;
      }
      .lp-cols em {
        margin-left: auto;
        font-style: normal;
        font-size: 0.7rem;
        font-weight: 700;
        letter-spacing: 0.01em;
        color: var(--sf-text-muted, #64736a);
        text-transform: uppercase;
      }
      .lp-empty {
        margin: 0;
        padding: 0.7rem 0.75rem;
        border: 1px dashed var(--sf-border, #dce4df);
        border-radius: var(--sf-radius, 8px);
        background: color-mix(in srgb, var(--sf-surface, #f4f7f5) 70%, #fff);
        color: var(--sf-text-muted, #64736a);
        font-size: 0.82rem;
        line-height: 1.4;
      }
      .lp-views {
        display: grid;
        gap: 0.4rem;
      }
      .lp-view {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        padding: 0.35rem 0.4rem;
        border: 1px solid var(--sf-border, #dce4df);
        border-radius: var(--sf-radius, 8px);
        background: #fff;
      }
      .lp-view.active {
        border-color: color-mix(in srgb, var(--sf-primary, #176b45) 45%, #dce4df);
        background: color-mix(in srgb, var(--sf-primary, #176b45) 8%, #fff);
        box-shadow: inset 3px 0 0 var(--sf-primary, #176b45);
      }
      .lp-view-main {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 0.4rem;
        border: 0;
        background: transparent;
        text-align: left;
        cursor: pointer;
        padding: 0.25rem 0.2rem;
        color: inherit;
        font: inherit;
        font-weight: 600;
      }
      .lp-view-main:disabled {
        cursor: default;
        opacity: 0.65;
      }
      .lp-view-name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .lp-view-badge {
        flex: 0 0 auto;
        font-size: 0.68rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.02em;
        color: var(--sf-primary, #176b45);
        background: color-mix(in srgb, var(--sf-primary, #176b45) 12%, #fff);
        border: 1px solid color-mix(in srgb, var(--sf-primary, #176b45) 22%, transparent);
        border-radius: 999px;
        padding: 0.08rem 0.4rem;
      }
      .lp-view-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.3rem;
        flex: 0 0 auto;
      }
      .lp-save-row {
        display: flex;
        gap: 0.5rem;
        align-items: stretch;
      }
      .lp-save-field {
        flex: 1;
        min-width: 0;
        margin: 0;
        font-weight: 500;
      }
      .lp-save-field input {
        width: 100%;
        min-height: 2.25rem;
      }
      .lp-save-row > .primary {
        flex: 0 0 auto;
        white-space: nowrap;
      }
      .lp-error {
        color: var(--sf-error, #991b1b);
        margin: 0 0 0.55rem;
        font-size: 0.84rem;
      }
      .lp-status {
        margin: 0 0 0.55rem;
        font-size: 0.84rem;
        color: var(--sf-success, #166534);
      }
      .lp-foot {
        display: flex;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 0.5rem;
        padding: 0.75rem 1rem 0.9rem;
        border-top: 1px solid var(--sf-border, #dce4df);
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

      @media (max-width: 900px) {
        .lp-panel {
          width: min(24rem, calc(100vw - 1.25rem));
        }
      }

      @media (max-width: 640px) {
        .lp-backdrop {
          display: block;
          position: fixed;
          inset: 0;
          z-index: 119;
          background: rgba(15, 23, 42, 0.35);
        }
        .lp-panel {
          position: fixed;
          left: 0;
          right: 0;
          bottom: 0;
          top: auto;
          width: 100%;
          max-width: none;
          max-height: min(88vh, 40rem);
          border-radius: calc(var(--sf-radius, 8px) + 6px) calc(var(--sf-radius, 8px) + 6px) 0 0;
          box-shadow: 0 -8px 32px rgba(22, 56, 44, 0.18);
        }
        .lp-cols {
          max-height: none;
        }
        .lp-view {
          flex-wrap: wrap;
        }
        .lp-view-actions {
          width: 100%;
          justify-content: flex-end;
        }
        .lp-foot {
          padding-bottom: calc(0.9rem + env(safe-area-inset-bottom, 0px));
        }
      }
    `,
  ],
})
export class ListPersonalizeComponent implements OnChanges, OnDestroy {
  private readonly api = inject(ListConfigService);
  private readonly dialogs = inject(DialogService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private chromeRow: HTMLElement | null = null;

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

  @HostBinding('class.lp-host-open')
  get hostOpen(): boolean {
    return this.open;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['columns'] || changes['effective']) {
      this.draft = this.toDraft(this.columns);
    }
    if (changes['pageKey'] && this.pageKey) {
      this.reloadViews();
    }
  }

  ngOnDestroy(): void {
    this.syncChromeStacking(false);
  }

  get canDeleteSelected(): boolean {
    const view = this.views.find((v) => v.id === this.selectedViewId);
    return !!view?.ownedByMe;
  }

  toggle(event?: Event): void {
    event?.stopPropagation();
    if (this.open) {
      this.close();
      return;
    }
    this.open = true;
    this.error = '';
    this.status = '';
    this.draft = this.toDraft(this.columns);
    this.reloadViews();
    this.syncChromeStacking(true);
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.error = '';
    this.syncChromeStacking(false);
  }

  /**
   * Sticky table action columns often use z-index 2–3 in a later sibling.
   * Raising the chrome row stacking context keeps this panel above them
   * without portaling (preserves #168 popover UX on every desk).
   */
  private syncChromeStacking(open: boolean): void {
    if (!this.chromeRow) {
      this.chromeRow = this.host.nativeElement.closest('.list-chrome-row');
    }
    this.chromeRow?.classList.toggle('sf-lp-open', open);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (!this.open) return;
    // Let confirm/prompt dialogs consume Escape first.
    if (this.dialogs.dialogs().length) return;
    this.close();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(ev: MouseEvent): void {
    if (!this.open) return;
    // Ignore while a confirm/prompt dialog is open (rendered outside this host).
    if (this.dialogs.dialogs().length) return;
    const target = ev.target as Node | null;
    if (!target) return;
    if (target instanceof Element && target.closest('sf-dialog-host, .sf-dialog, .sf-toast-host')) {
      return;
    }
    if (!this.host.nativeElement.contains(target)) {
      this.close();
    }
  }

  toggleColumn(col: ListPersonalizeColumn, visible: boolean): void {
    if (col.locked || col.mandatory) return;
    col.visible = visible;
  }

  selectAllColumns(): void {
    for (const col of this.draft) {
      col.visible = true;
    }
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
        this.selectedViewId = null;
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

  /** @deprecated Prefer applyView — kept for callers/tests that used the select UX. */
  applySelectedView(): void {
    const view = this.views.find((v) => v.id === this.selectedViewId);
    if (!view) return;
    this.applyView(view);
  }

  applyView(view: ListSavedView): void {
    if (!view?.payload) return;
    this.selectedViewId = view.id;
    this.applyPayload(view.payload, view.id);
    this.status = `Applied “${view.name}”.`;
  }

  /** @deprecated Prefer confirmDeleteView — kept for callers/tests that used the select UX. */
  deleteSelectedView(): void {
    const view = this.views.find((v) => v.id === this.selectedViewId);
    if (!view) return;
    void this.confirmDeleteView(view);
  }

  async confirmDeleteView(view: ListSavedView): Promise<void> {
    if (!view?.ownedByMe || !this.pageKey) return;
    const ok = await this.dialogs.confirm(`Delete saved view “${view.name}”? This cannot be undone.`, {
      title: 'Delete saved view',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!ok) return;
    this.busy = true;
    this.error = '';
    this.api.deleteSavedView(this.pageKey, view.id).subscribe({
      next: () => {
        this.busy = false;
        if (this.selectedViewId === view.id) {
          this.selectedViewId = null;
        }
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
