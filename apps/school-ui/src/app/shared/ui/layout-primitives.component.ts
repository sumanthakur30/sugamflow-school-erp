import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SfIconComponent } from './icon.component';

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
    .sep {
      opacity: 0.6;
    }
  `,
})
export class SfBreadcrumbsComponent {
  readonly items = input<SfCrumb[]>([]);
}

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
        <div class="sf-page-header-actions"><ng-content /></div>
      </div>
    </header>
  `,
  styles: `
    .sf-page-header {
      margin-bottom: 1rem;
    }
    .sf-page-header-row {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 0.75rem;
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
      gap: 0.5rem;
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
      background: #f1f5f9;
      color: #334155;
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

@Component({
  selector: 'sf-kpi-card',
  standalone: true,
  imports: [SfIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sf-kpi" [class.sf-kpi--loading]="loading()">
      <div class="sf-kpi-top">
        <span class="sf-kpi-label">{{ label() }}</span>
        @if (icon()) {
          <sf-icon [name]="icon()" [size]="16" />
        }
      </div>
      <strong class="sf-kpi-value">{{ loading() ? '—' : value() }}</strong>
      @if (hint()) {
        <span class="sf-kpi-hint">{{ hint() }}</span>
      }
    </div>
  `,
  styles: `
    .sf-kpi {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 0.85rem 1rem;
      background: var(--sf-panel, #fff);
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: var(--sf-radius, 8px);
      color: var(--sf-text, #26352e);
    }
    .sf-kpi-top {
      display: flex;
      justify-content: space-between;
      color: var(--sf-text-muted, #64736a);
    }
    .sf-kpi-label {
      font-size: 0.78rem;
      font-weight: 600;
    }
    .sf-kpi-value {
      font-size: 1.4rem;
      /* Explicit: KPI cards often wrap in <button> which sets --sf-on-button white. */
      color: var(--sf-text, #26352e);
    }
    .sf-kpi-hint {
      font-size: 0.75rem;
      color: var(--sf-text-muted, #64736a);
    }
    .sf-kpi--loading .sf-kpi-value {
      opacity: 0.4;
    }
  `,
})
export class SfKpiCardComponent {
  readonly label = input.required<string>();
  readonly value = input<string | number>('');
  readonly hint = input<string>('');
  readonly icon = input<string>('');
  readonly loading = input<boolean>(false);
}

@Component({
  selector: 'sf-empty-state',
  standalone: true,
  imports: [SfIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sf-empty">
      <sf-icon [name]="icon()" [size]="28" />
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
      gap: 0.4rem;
      padding: 2rem 1rem;
      text-align: center;
      color: var(--sf-text-muted, #64736a);
    }
    strong {
      color: var(--sf-text, #26352e);
    }
    p {
      margin: 0;
      max-width: 36ch;
    }
    .sf-empty-actions {
      margin-top: 0.4rem;
      display: flex;
      gap: 0.5rem;
    }
  `,
})
export class SfEmptyStateComponent {
  readonly title = input<string>('Nothing here yet');
  readonly message = input<string>('');
  readonly icon = input<string>('file');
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

@Component({
  selector: 'sf-pagination',
  standalone: true,
  imports: [SfIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sf-pager">
      <span>{{ summary() }}</span>
      <button type="button" aria-label="Previous page" [disabled]="page() <= 0" (click)="pageChange.emit(page() - 1)">
        <sf-icon name="chevron-left" [size]="16" />
      </button>
      <span>Page {{ page() + 1 }} of {{ pageCount() }}</span>
      <button
        type="button"
        aria-label="Next page"
        [disabled]="page() + 1 >= pageCount()"
        (click)="pageChange.emit(page() + 1)"
      >
        <sf-icon name="chevron-right" [size]="16" />
      </button>
    </div>
  `,
  styles: `
    .sf-pager {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 0.5rem;
      font-size: 0.82rem;
      color: var(--sf-text-muted, #64736a);
    }
    .sf-pager span:first-child {
      margin-right: auto;
    }
    button {
      display: inline-flex;
      padding: 0.3rem;
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: 6px;
      background: var(--sf-panel, #fff);
      cursor: pointer;
    }
    button:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
  `,
})
export class SfPaginationComponent {
  /** Zero-based page index, matching the APIs' page parameter. */
  readonly page = input<number>(0);
  readonly size = input<number>(20);
  readonly total = input<number>(0);
  readonly pageChange = output<number>();
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / Math.max(1, this.size()))));
  readonly summary = computed(() => {
    const total = this.total();
    if (!total) return '0 results';
    const from = this.page() * this.size() + 1;
    const to = Math.min(total, from + this.size() - 1);
    return `${from}–${to} of ${total}`;
  });
}
