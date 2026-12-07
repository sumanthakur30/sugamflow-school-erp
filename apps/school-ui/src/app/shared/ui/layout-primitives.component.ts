import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { SfIconComponent } from './icon.component';
import { PAGE_SIZE_OPTIONS, pageButtons, pageWindow } from './paging.util';

export interface SfCrumb {
  label: string;
  link?: string;
  queryParams?: Record<string, string>;
}

@Component({
  selector: 'sf-breadcrumbs',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (items().length) {
      <nav class="sf-crumbs" aria-label="Breadcrumb">
        @for (crumb of items(); track $index; let last = $last) {
          @if (crumb.link && !last) {
            <a [routerLink]="crumb.link" [queryParams]="crumb.queryParams">{{ crumb.label }}</a>
          } @else {
            <span [attr.aria-current]="last ? 'page' : null">{{ crumb.label }}</span>
          }
          @if (!last) {
            <span class="sep" aria-hidden="true">/</span>
          }
        }
      </nav>
    }
  `,
  styles: `
    .sf-crumbs {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.35rem;
      font-size: 0.78rem;
      color: var(--sf-text-muted, #64736a);
    }
    a:hover {
      color: var(--sf-primary, #176b45);
      text-decoration: underline;
    }
    span[aria-current='page'] {
      color: var(--sf-text, #26352e);
      font-weight: 600;
    }
    a:focus-visible {
      outline: 2px solid color-mix(in srgb, var(--sf-primary, #176b45) 55%, #fff);
      outline-offset: 2px;
      border-radius: 2px;
    }
    .sep {
      opacity: 0.6;
    }
  `,
})
export class SfBreadcrumbsComponent {
  readonly items = input<SfCrumb[]>([]);
}

/**
 * Page header with primary / secondary / overflow action slots (PRE-DS / S1).
 * Existing pages can keep projecting actions into the default slot.
 * Prefer: [sfPrimary] one CTA, [sfSecondary] peers, [sfOverflow] rare tools.
 */
@Component({
  selector: 'sf-page-header',
  standalone: true,
  imports: [SfBreadcrumbsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="sf-page-header">
      <sf-breadcrumbs [items]="breadcrumbs()" />
      <div class="sf-page-header-row">
        <div class="sf-page-header-copy">
          <h1>{{ title() }}</h1>
          @if (subtitle()) {
            <p>{{ subtitle() }}</p>
          }
        </div>
        <div class="sf-page-header-actions">
          <div class="sf-page-header-primary"><ng-content select="[sfPrimary]" /></div>
          <div class="sf-page-header-secondary"><ng-content select="[sfSecondary]" /></div>
          <div class="sf-page-header-overflow"><ng-content select="[sfOverflow]" /></div>
          <ng-content />
        </div>
      </div>
    </header>
  `,
  styles: `
    .sf-page-header {
      margin-bottom: var(--sf-space-4, 1rem);
    }
    .sf-page-header-row {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--sf-space-3, 0.75rem);
    }
    h1 {
      margin: 0.15rem 0 0;
      font-size: 1.35rem;
      font-family: var(--sf-display, inherit);
    }
    p {
      margin: 0.2rem 0 0;
      color: var(--sf-text-muted, #64736a);
    }
    .sf-page-header-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: var(--sf-space-2, 0.5rem);
    }
    .sf-page-header-primary,
    .sf-page-header-secondary,
    .sf-page-header-overflow {
      display: contents;
    }
    .sf-page-header-actions :is(a.btn, button.btn, button) {
      min-height: 2.25rem;
    }
  `,
})
export class SfPageHeaderComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  readonly breadcrumbs = input<SfCrumb[]>([]);
}

export interface SfOverflowAction {
  id: string;
  label: string;
  disabled?: boolean;
  danger?: boolean;
}

/** Compact "⋯" menu for rare header / row actions (PRE-DS primary+overflow pattern). */
@Component({
  selector: 'sf-action-overflow',
  standalone: true,
  imports: [SfIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sf-overflow" [class.open]="open()">
      <button
        type="button"
        class="sf-overflow-trigger secondary"
        [attr.aria-expanded]="open()"
        aria-haspopup="menu"
        [attr.aria-controls]="menuId"
        [attr.aria-label]="label()"
        (click)="toggle($event)"
      >
        <sf-icon name="more-horizontal" [size]="16" aria-hidden="true" />
        @if (label() && showLabel()) {
          <span>{{ label() }}</span>
        }
      </button>
      @if (open()) {
        <div class="sf-overflow-menu" role="menu" [attr.id]="menuId">
          @for (item of actions(); track item.id) {
            <button
              type="button"
              role="menuitem"
              [disabled]="item.disabled"
              [class.danger]="item.danger"
              (click)="pick(item, $event)"
            >
              {{ item.label }}
            </button>
          }
          <ng-content />
        </div>
      }
    </div>
  `,
  host: {
    '(document:click)': 'onDocClick()',
    '(document:keydown.escape)': 'onEscape()',
  },
  styles: `
    .sf-overflow {
      position: relative;
      display: inline-flex;
    }
    .sf-overflow-trigger {
      display: inline-flex;
      align-items: center;
      gap: var(--sf-space-1, 0.25rem);
      min-height: 2.25rem;
      padding: 0.45rem 0.7rem;
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: var(--sf-radius, 8px);
      background: var(--sf-panel, #fff);
      color: var(--sf-text, #26352e);
      cursor: pointer;
      font: inherit;
      font-weight: 600;
    }
    .sf-overflow-trigger:hover,
    .sf-overflow.open .sf-overflow-trigger {
      background: var(--sf-chrome-muted-bg, var(--sf-neutral-50, #f8fafc));
    }
    .sf-overflow-trigger:focus-visible {
      outline: 2px solid color-mix(in srgb, var(--sf-primary, #176b45) 55%, #fff);
      outline-offset: 1px;
    }
    .sf-overflow-menu {
      position: absolute;
      right: 0;
      top: calc(100% + var(--sf-space-1, 0.25rem));
      z-index: 40;
      min-width: 11rem;
      padding: var(--sf-space-1, 0.25rem);
      display: flex;
      flex-direction: column;
      background: var(--sf-panel, #fff);
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: var(--sf-radius, 8px);
      box-shadow: var(--sf-shadow-lg);
    }
    .sf-overflow-menu button,
    .sf-overflow-menu ::ng-deep a {
      display: block;
      width: 100%;
      padding: 0.5rem 0.7rem;
      border: 0;
      border-radius: calc(var(--sf-radius, 8px) - 2px);
      background: transparent;
      color: var(--sf-chrome-ink, var(--sf-neutral-900, #0f172a));
      font: inherit;
      font-size: 0.88rem;
      text-align: left;
      cursor: pointer;
      text-decoration: none;
    }
    .sf-overflow-menu button:hover:not(:disabled),
    .sf-overflow-menu ::ng-deep a:hover {
      background: color-mix(in srgb, var(--sf-primary, #176b45) 12%, #fff);
      color: var(--sf-primary, #176b45);
    }
    .sf-overflow-menu button:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .sf-overflow-menu button.danger {
      color: var(--sf-error, #991b1b);
    }
  `,
})
export class SfActionOverflowComponent {
  readonly actions = input<SfOverflowAction[]>([]);
  readonly label = input<string>('More');
  readonly showLabel = input<boolean>(false);
  readonly action = output<SfOverflowAction>();
  readonly open = signal(false);
  readonly menuId = `sf-overflow-menu-${Math.random().toString(36).slice(2, 9)}`;

  toggle(event: Event): void {
    event.stopPropagation();
    this.open.update((v) => !v);
  }

  onDocClick(): void {
    if (this.open()) {
      this.open.set(false);
    }
  }

  onEscape(): void {
    if (this.open()) {
      this.open.set(false);
    }
  }

  pick(item: SfOverflowAction, event: Event): void {
    event.stopPropagation();
    if (item.disabled) return;
    this.open.set(false);
    this.action.emit(item);
  }
}

export type SfBadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

@Component({
  selector: 'sf-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="sf-badge" [class]="'sf-badge sf-badge--' + tone()"><ng-content /></span>`,
  styles: `
    .sf-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      padding: 0.1rem 0.5rem;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.02em;
      background: var(--sf-neutral-100, #f1f5f9);
      color: var(--sf-neutral-700, #334155);
      white-space: nowrap;
    }
    .sf-badge--success {
      background: color-mix(in srgb, var(--sf-success, #166534) 14%, #fff);
      color: var(--sf-success, #166534);
    }
    .sf-badge--warning {
      background: color-mix(in srgb, var(--sf-warning, #92400e) 14%, #fff);
      color: var(--sf-warning, #92400e);
    }
    .sf-badge--danger {
      background: color-mix(in srgb, var(--sf-error, #991b1b) 12%, #fff);
      color: var(--sf-error, #991b1b);
    }
    .sf-badge--info {
      background: color-mix(in srgb, var(--sf-info, #1d4ed8) 12%, #fff);
      color: var(--sf-info, #1d4ed8);
    }
  `,
})
export class SfBadgeComponent {
  readonly tone = input<SfBadgeTone>('neutral');
}

/** Shared KPI tone set (absorbs finance-kpi tones — PRE-DS). */
export type SfKpiTone = 'neutral' | 'ok' | 'info' | 'warn' | 'danger' | 'accent';

/**
 * Unified KPI card. Prefer this over page-local `.stat-card` / `.kpi-strip` forks.
 * Tone / trend / clickable cover the former `sf-finance-kpi-card` surface.
 */
@Component({
  selector: 'sf-kpi-card',
  standalone: true,
  imports: [SfIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      [class]="kpiClass()"
      [attr.role]="clickable() ? 'button' : null"
      [attr.tabindex]="clickable() ? 0 : null"
      [attr.aria-pressed]="clickable() ? selected() : null"
      (click)="activate()"
      (keyup.enter)="activate()"
      (keyup.space)="$event.preventDefault(); activate()"
    >
      <div class="sf-kpi-top">
        <span class="sf-kpi-label">{{ label() }}</span>
        @if (trendLabel()) {
          <span
            class="sf-kpi-trend"
            [class.up]="trendUp() === true"
            [class.down]="trendUp() === false"
          >
            {{ trendLabel() }}
          </span>
        } @else if (icon()) {
          <sf-icon [name]="icon()" [size]="16" />
        }
      </div>
      <strong class="sf-kpi-value">{{ loading() ? '—' : value() }}</strong>
      @if (hint()) {
        <span class="sf-kpi-hint">{{ hint() }}</span>
      }
      @if (actionLabel()) {
        <span class="sf-kpi-action">{{ actionLabel() }} →</span>
      }
    </div>
  `,
  styles: `
    .sf-kpi {
      display: flex;
      flex-direction: column;
      gap: var(--sf-space-1, 0.25rem);
      padding: 0.85rem var(--sf-space-4, 1rem);
      background: var(--sf-panel, #fff);
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: var(--sf-radius, 8px);
      color: var(--sf-text, #26352e);
      box-shadow: var(--sf-shadow-xs);
    }
    .sf-kpi--clickable {
      cursor: pointer;
      transition:
        border-color 0.15s ease,
        box-shadow 0.15s ease,
        transform 0.12s ease;
    }
    .sf-kpi--clickable:hover,
    .sf-kpi--clickable:focus-visible {
      outline: none;
      border-color: color-mix(in srgb, var(--sf-primary, #176b45) 35%, transparent);
      box-shadow: var(--sf-shadow-md);
      transform: translateY(-1px);
    }
    .sf-kpi--selected {
      border-color: color-mix(in srgb, var(--sf-primary, #176b45) 55%, transparent);
      box-shadow:
        0 0 0 2px color-mix(in srgb, var(--sf-primary, #176b45) 22%, transparent),
        var(--sf-shadow-md);
    }
    .sf-kpi-top {
      display: flex;
      justify-content: space-between;
      gap: var(--sf-space-2, 0.5rem);
      align-items: flex-start;
      color: var(--sf-text-muted, #64736a);
    }
    .sf-kpi-label {
      font-size: 0.78rem;
      font-weight: 600;
    }
    .sf-kpi-value {
      font-size: 1.4rem;
      font-variant-numeric: tabular-nums;
      /* Explicit: KPI cards often wrap in <button> which sets --sf-on-button white. */
      color: var(--sf-text, #26352e);
    }
    .sf-kpi-hint {
      font-size: 0.75rem;
      color: var(--sf-text-muted, #64736a);
    }
    .sf-kpi-trend {
      font-size: 0.75rem;
      font-weight: 700;
      color: var(--sf-text-muted, #64736a);
      white-space: nowrap;
    }
    .sf-kpi-trend.up {
      color: var(--sf-success, #166534);
    }
    .sf-kpi-trend.down {
      color: var(--sf-error, #991b1b);
    }
    .sf-kpi-action {
      margin-top: auto;
      align-self: flex-start;
      color: var(--sf-primary, #176b45);
      font-size: 0.82rem;
      font-weight: 700;
    }
    .sf-kpi--loading .sf-kpi-value {
      opacity: 0.4;
    }
    .tone-ok {
      border-color: color-mix(in srgb, var(--sf-success, #166534) 22%, transparent);
      background: linear-gradient(180deg, #f0fdf4, var(--sf-panel, #fff) 55%);
    }
    .tone-info {
      border-color: color-mix(in srgb, var(--sf-info, #1d4ed8) 22%, transparent);
      background: linear-gradient(180deg, #eff6ff, var(--sf-panel, #fff) 55%);
    }
    .tone-warn {
      border-color: color-mix(in srgb, var(--sf-warning-strong, #c2410c) 22%, transparent);
      background: linear-gradient(180deg, #fff7ed, var(--sf-panel, #fff) 55%);
    }
    .tone-danger {
      border-color: color-mix(in srgb, var(--sf-error, #991b1b) 22%, transparent);
      background: linear-gradient(180deg, #fef2f2, var(--sf-panel, #fff) 55%);
    }
    .tone-accent {
      border-color: color-mix(in srgb, var(--sf-primary, #176b45) 22%, transparent);
      background: linear-gradient(180deg, #f0fdfa, var(--sf-panel, #fff) 55%);
    }
  `,
})
export class SfKpiCardComponent {
  readonly label = input.required<string>();
  readonly value = input<string | number>('');
  readonly hint = input<string>('');
  readonly icon = input<string>('');
  readonly loading = input<boolean>(false);
  readonly tone = input<SfKpiTone>('neutral');
  readonly trendLabel = input<string>('');
  readonly trendUp = input<boolean | null>(null);
  readonly actionLabel = input<string>('');
  readonly clickable = input<boolean>(false);
  readonly selected = input<boolean>(false);
  readonly activated = output<void>();

  readonly kpiClass = computed(() => {
    const parts = ['sf-kpi', `tone-${this.tone()}`];
    if (this.loading()) parts.push('sf-kpi--loading');
    if (this.clickable()) parts.push('sf-kpi--clickable');
    if (this.selected()) parts.push('sf-kpi--selected');
    return parts.join(' ');
  });

  activate(): void {
    if (!this.clickable()) return;
    this.activated.emit();
  }
}

@Component({
  selector: 'sf-empty-state',
  standalone: true,
  imports: [SfIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="sf-empty"
      [class.sf-empty--compact]="compact()"
      role="status"
      [attr.aria-live]="live()"
    >
      <sf-icon [name]="icon()" [size]="compact() ? 22 : 28" />
      <strong>{{ title() }}</strong>
      @if (message()) {
        <p>{{ message() }}</p>
      }
      <div class="sf-empty-actions"><ng-content /></div>
    </div>
  `,
  styles: `
    .sf-empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--sf-space-2, 0.5rem);
      padding: var(--sf-space-6, 2rem) var(--sf-space-4, 1rem);
      text-align: center;
      color: var(--sf-text-muted, #64736a);
    }
    .sf-empty--compact {
      gap: var(--sf-space-1, 0.25rem);
      padding: var(--sf-space-4, 1rem) var(--sf-space-3, 0.75rem);
    }
    strong {
      color: var(--sf-text, #26352e);
    }
    p {
      margin: 0;
      max-width: 36ch;
    }
    .sf-empty-actions {
      margin-top: var(--sf-space-2, 0.5rem);
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--sf-space-2, 0.5rem);
    }
  `,
})
export class SfEmptyStateComponent {
  readonly title = input<string>('Nothing here yet');
  readonly message = input<string>('');
  readonly icon = input<string>('file');
  /** Tighter padding for panel / desk empties inside Module Workspace. */
  readonly compact = input<boolean>(false);
  readonly live = input<'off' | 'polite'>('polite');
}

@Component({
  selector: 'sf-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (row of rowList(); track $index) {
      <span class="sf-skel" [style.height]="height()" [style.width]="$last && rows() > 1 ? '60%' : '100%'"></span>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .sf-skel {
      display: block;
      border-radius: 6px;
      background: linear-gradient(90deg, #eef2f0 25%, #f7f9f8 50%, #eef2f0 75%);
      background-size: 200% 100%;
      animation: sf-skel 1.2s ease-in-out infinite;
    }
    @keyframes sf-skel {
      from {
        background-position: 200% 0;
      }
      to {
        background-position: -200% 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .sf-skel {
        animation: none;
      }
    }
  `,
})
export class SfSkeletonComponent {
  readonly rows = input<number>(3);
  readonly height = input<string>('0.9rem');
  readonly rowList = computed(() => Array.from({ length: Math.max(1, this.rows()) }));
}

export interface SfTab {
  id: string;
  label: string;
  count?: number;
}

@Component({
  selector: 'sf-tabs',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sf-tabs" role="tablist">
      @for (tab of tabs(); track tab.id) {
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="tab.id === active()"
          [class.active]="tab.id === active()"
          (click)="activeChange.emit(tab.id)"
        >
          {{ tab.label }}
          @if (tab.count !== undefined) {
            <span class="count">{{ tab.count }}</span>
          }
        </button>
      }
    </div>
  `,
  styles: `
    .sf-tabs {
      display: flex;
      gap: 0.25rem;
      border-bottom: 1px solid var(--sf-border, #dce4df);
      overflow-x: auto;
    }
    button {
      border: 0;
      border-bottom: 2px solid transparent;
      background: transparent;
      padding: 0.55rem 0.8rem;
      color: var(--sf-text-muted, #64736a);
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    button.active {
      color: var(--sf-primary, #176b45);
      border-bottom-color: var(--sf-primary, #176b45);
    }
    .count {
      margin-left: 0.3rem;
      padding: 0 0.4rem;
      border-radius: 999px;
      background: #eef2f0;
      font-size: 0.72rem;
    }
  `,
})
export class SfTabsComponent {
  readonly tabs = input<SfTab[]>([]);
  readonly active = input<string>('');
  readonly activeChange = output<string>();
}

@Component({
  selector: 'sf-form-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="sf-field" [class.sf-field--error]="!!error()">
      <span class="sf-field-label">
        {{ label() }}
        @if (required()) {
          <span class="req" aria-hidden="true">*</span>
        }
      </span>
      <ng-content />
      @if (error()) {
        <span class="sf-field-error" role="alert">{{ error() }}</span>
      } @else if (hint()) {
        <span class="sf-field-hint">{{ hint() }}</span>
      }
    </label>
  `,
  styles: `
    .sf-field {
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
    }
    .sf-field-label {
      font-size: 0.82rem;
      font-weight: 600;
    }
    .req {
      color: var(--sf-error, #991b1b);
    }
    .sf-field-hint {
      font-size: 0.75rem;
      color: var(--sf-text-muted, #64736a);
    }
    .sf-field-error {
      font-size: 0.75rem;
      color: var(--sf-error, #991b1b);
    }
  `,
})
export class SfFormFieldComponent {
  readonly label = input.required<string>();
  readonly hint = input<string>('');
  readonly error = input<string>('');
  readonly required = input<boolean>(false);
}

export type SfPagerVariant = 'simple' | 'numbered' | 'list';

/**
 * Public pager API (PRE-DS). Variants:
 * - `simple` — prev/next (legacy sf-pagination)
 * - `numbered` — page buttons + size (wraps former sf-table-pager surface)
 * - `list` — first/prev/next/last (wraps former sf-list-pager surface)
 */
@Component({
  selector: 'sf-pagination',
  standalone: true,
  imports: [SfIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (variant() === 'simple') {
      <div class="sf-pager sf-pager--simple">
        <span>{{ summary() }}</span>
        <button type="button" aria-label="Previous page" [disabled]="!win().hasPrev" (click)="go(win().page - 1)">
          <sf-icon name="chevron-left" [size]="16" />
        </button>
        <span>Page {{ win().page + 1 }} of {{ win().totalPages }}</span>
        <button type="button" aria-label="Next page" [disabled]="!win().hasNext" (click)="go(win().page + 1)">
          <sf-icon name="chevron-right" [size]="16" />
        </button>
      </div>
    } @else if (variant() === 'list') {
      <div class="sf-pager sf-pager--list">
        @if (showMeta()) {
          <span class="sf-pager-info" aria-live="polite">
            @if (win().total) {
              Showing {{ win().from }}–{{ win().to }} of {{ win().total }} {{ itemLabel() }}
              · Page {{ win().page + 1 }} / {{ win().totalPages }}
            } @else {
              0 {{ itemLabel() }}
            }
          </span>
        }
        <span class="sf-pager-controls">
          <button type="button" class="secondary" [disabled]="!win().hasPrev" (click)="go(0)">First</button>
          <button type="button" class="secondary" [disabled]="!win().hasPrev" (click)="go(win().page - 1)">
            Prev
          </button>
          <button type="button" class="secondary" [disabled]="!canNext()" (click)="go(win().page + 1)">Next</button>
          <button
            type="button"
            class="secondary"
            [disabled]="!canNext()"
            (click)="go(Math.max(0, win().totalPages - 1))"
          >
            Last
          </button>
        </span>
      </div>
    } @else if (total() > minSize()) {
      <nav class="sf-pager sf-pager--numbered" aria-label="Pagination">
        <span class="sf-pager-info" aria-live="polite">
          Showing {{ win().from }}–{{ win().to }} of {{ win().total }}
        </span>
        <span class="sf-pager-controls">
          <button type="button" (click)="go(win().page - 1)" [disabled]="!win().hasPrev" aria-label="Previous page">
            Previous
          </button>
          @for (b of buttons(); track $index) {
            @if (b === null) {
              <span class="sf-pager-gap" aria-hidden="true">…</span>
            } @else {
              <button
                type="button"
                [class.active]="b === win().page"
                [attr.aria-current]="b === win().page ? 'page' : null"
                (click)="go(b)"
              >
                {{ b + 1 }}
              </button>
            }
          }
          <button type="button" (click)="go(win().page + 1)" [disabled]="!win().hasNext" aria-label="Next page">
            Next
          </button>
        </span>
        <label class="sf-pager-size">
          Rows
          <select [value]="win().size" (change)="changeSize($event)">
            @for (s of sizes(); track s) {
              <option [value]="s" [selected]="s === win().size">{{ s }}</option>
            }
          </select>
        </label>
      </nav>
    }
  `,
  styles: `
    .sf-pager {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--sf-space-2, 0.5rem) var(--sf-space-4, 1rem);
      font-size: 0.85rem;
      color: var(--sf-text-muted, #64736a);
    }
    .sf-pager--simple {
      justify-content: flex-end;
    }
    .sf-pager--simple > span:first-child {
      margin-right: auto;
    }
    .sf-pager--numbered,
    .sf-pager--list {
      justify-content: space-between;
      padding: var(--sf-space-2, 0.5rem) 0.1rem;
    }
    .sf-pager-info {
      color: var(--sf-text-muted, #64736a);
    }
    .sf-pager-controls {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--sf-space-1, 0.25rem);
    }
    .sf-pager button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 2rem;
      padding: 0.3rem 0.6rem;
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: calc(var(--sf-radius, 8px) - 2px);
      background: var(--sf-panel, #fff);
      color: var(--sf-text, #26352e);
      font: inherit;
      cursor: pointer;
    }
    .sf-pager button:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .sf-pager button.active {
      background: var(--sf-primary, #176b45);
      border-color: var(--sf-primary, #176b45);
      color: var(--sf-on-button, #fff);
    }
    .sf-pager-gap {
      padding: 0 0.2rem;
    }
    .sf-pager-size {
      display: inline-flex;
      align-items: center;
      gap: var(--sf-space-2, 0.4rem);
    }
  `,
})
export class SfPaginationComponent {
  /** Zero-based page index, matching the APIs' page parameter. */
  readonly page = input<number>(0);
  readonly size = input<number>(20);
  readonly total = input<number>(0);
  readonly variant = input<SfPagerVariant>('simple');
  readonly sizes = input<number[]>(PAGE_SIZE_OPTIONS);
  readonly minSize = input<number>(PAGE_SIZE_OPTIONS[0]);
  readonly itemLabel = input<string>('records');
  readonly showMeta = input<boolean>(true);
  /** When true, Next is enabled even if totalPages is unknown (server `hasNext`). */
  readonly hasNext = input<boolean | null>(null);
  readonly pageChange = output<number>();
  readonly sizeChange = output<number>();

  readonly Math = Math;
  readonly win = computed(() => pageWindow(this.page(), this.size(), this.total()));
  readonly buttons = computed(() => pageButtons(this.win().page, this.win().totalPages));
  readonly pageCount = computed(() => this.win().totalPages);
  readonly summary = computed(() => {
    const w = this.win();
    if (!w.total) return '0 results';
    return `${w.from}–${w.to} of ${w.total}`;
  });
  readonly canNext = computed(() => {
    if (this.hasNext() === true) return true;
    if (this.hasNext() === false && !this.win().hasNext) return false;
    return this.win().hasNext;
  });

  go(page: number): void {
    const w = this.win();
    if (page < 0 || page === w.page) return;
    if (this.variant() !== 'list' && page >= w.totalPages) return;
    this.pageChange.emit(page);
  }

  changeSize(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    if (value > 0) this.sizeChange.emit(value);
  }
}
