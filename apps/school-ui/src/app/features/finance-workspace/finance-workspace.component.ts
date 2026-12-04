import { Component, OnInit, Type, inject, signal } from '@angular/core';
import { CommonModule, NgComponentOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthSessionService } from '../../core/auth-session.service';
import { EntitlementsService } from '../../core/entitlements.service';
import { FinanceTab, FinanceTabKey, resolveFinanceTab, visibleFinanceTabs } from './finance-workspace.util';

const LOADERS: Record<FinanceTabKey, () => Promise<Type<unknown>>> = {
  collection: () => import('../fee/fee.component').then((m) => m.FeeComponent),
  dues: () => import('../fee/fee-desk.component').then((m) => m.FeeDeskComponent),
  payments: () => import('../finance/finance.component').then((m) => m.FinanceComponent),
  'income-expense': () =>
    import('../income-expense/income-expense.component').then((m) => m.IncomeExpenseComponent),
  structure: () => import('../settings-hub/standard-fee.component').then((m) => m.StandardFeeComponent),
};

@Component({
  selector: 'sf-finance-workspace',
  standalone: true,
  imports: [CommonModule, NgComponentOutlet, RouterLink],
  template: `
    <section class="fw">
      <header class="fw-head">
        <h2>Finance</h2>
        <p>Collections, dues, payments, income and expense, and standard fees in one place.</p>
      </header>

      @if (tabs.length) {
        <nav class="fw-tabs" role="tablist" aria-label="Finance sections">
          @for (t of tabs; track t.key) {
            <button
              type="button"
              role="tab"
              class="fw-tab"
              [class.active]="t.key === active()?.key"
              [attr.aria-selected]="t.key === active()?.key"
              (click)="select(t)"
            >
              {{ t.label }}
            </button>
          }
        </nav>
        @if (active(); as tab) {
          <p class="fw-legacy">
            Opens the same screen as <a [routerLink]="tab.legacyPath">{{ tab.legacyPath }}</a>.
          </p>
        }
        @if (component(); as c) {
          <ng-container *ngComponentOutlet="c" />
        } @else if (loadFailed()) {
          <p class="fw-error" role="alert">This section could not be loaded. Reload the page and try again.</p>
        } @else {
          <p class="fw-loading">Loading…</p>
        }
      } @else {
        <p class="fw-error">Your role does not have access to any finance section.</p>
      }
    </section>
  `,
  styles: [
    `
      .fw {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
      }
      .fw-head h2 {
        margin: 0 0 0.2rem;
      }
      .fw-head p {
        margin: 0;
        color: #66756d;
      }
      .fw-tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        border-bottom: 1px solid color-mix(in srgb, var(--sf-text, #26352e) 14%, transparent);
      }
      .fw-tab {
        border: 0;
        background: none;
        padding: 0.55rem 0.9rem;
        font: inherit;
        font-weight: 650;
        color: var(--sf-text, #26352e);
        border-bottom: 3px solid transparent;
        cursor: pointer;
      }
      .fw-tab.active {
        color: var(--sf-primary, #176b45);
        border-bottom-color: var(--sf-primary, #176b45);
      }
      .fw-legacy {
        margin: 0;
        font-size: 0.78rem;
        color: #66756d;
      }
      .fw-error {
        color: #b42318;
      }
    `,
  ],
})
export class FinanceWorkspaceComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthSessionService);
  private readonly entitlements = inject(EntitlementsService);

  tabs: FinanceTab[] = [];
  readonly active = signal<FinanceTab | null>(null);
  readonly component = signal<Type<unknown> | null>(null);
  readonly loadFailed = signal(false);

  ngOnInit(): void {
    this.tabs = visibleFinanceTabs(
      (feature) => this.entitlements.isEnabled(feature),
      (codes) => this.auth.hasAnyPermission(codes),
    );
    this.route.queryParamMap.subscribe((params) => this.open(resolveFinanceTab(params.get('tab'), this.tabs)));
  }

  select(tab: FinanceTab): void {
    if (tab.key === this.active()?.key) return;
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab: tab.key } });
  }

  private open(tab: FinanceTab | null): void {
    if (!tab || tab.key === this.active()?.key) return;
    this.active.set(tab);
    this.component.set(null);
    this.loadFailed.set(false);
    LOADERS[tab.key]().then(
      (c) => {
        if (this.active()?.key === tab.key) this.component.set(c);
      },
      () => this.loadFailed.set(true),
    );
  }
}
