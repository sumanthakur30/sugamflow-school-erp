import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  Type,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule, NgComponentOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { AuthSessionService } from '../../core/auth-session.service';
import { EntitlementsService } from '../../core/entitlements.service';
import {
  ModuleWorkspaceSlotDef,
  SfModuleWorkspaceComponent,
} from '../../shared/module-workspace';
import {
  FINANCE_WORKSPACE_MODULE_LABEL,
  FINANCE_WORKSPACE_MODULE_PATH,
  buildFinanceWorkspaceSlots,
} from './finance-workspace.slots';
import { HasUnsavedChanges } from '../settings-centre/settings-dirty.guard';
import {
  FinanceTab,
  FinanceTabKey,
  resolveFinanceTab,
  visibleFinanceTabs,
} from './finance-workspace.util';

const LOADERS: Record<FinanceTabKey, () => Promise<Type<unknown>>> = {
  collection: () => import('../fee/fee.component').then((m) => m.FeeComponent),
  dues: () => import('../fee/fee-desk.component').then((m) => m.FeeDeskComponent),
  payments: () => import('../finance/finance.component').then((m) => m.FinanceComponent),
  'income-expense': () =>
    import('../income-expense/income-expense.component').then((m) => m.IncomeExpenseComponent),
  structure: () => import('../settings-hub/standard-fee.component').then((m) => m.StandardFeeComponent),
};

/**
 * Fees & Finance Module Workspace host (PRE-FIN).
 * Shared Overview/List/Add/Reports/Settings chrome over existing `?tab=` desks.
 * Preserves FEATURE_FEE + MANAGE_FINANCE gates and legacy finance aliases.
 */
@Component({
  selector: 'sf-finance-workspace',
  standalone: true,
  imports: [CommonModule, NgComponentOutlet, SfModuleWorkspaceComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sf-module-workspace
      [moduleLabel]="moduleLabel"
      [modulePath]="modulePath"
      [title]="title"
      [subtitle]="subtitle"
      [slotDefs]="slotDefs()"
      [activeSlotHint]="activeSlotHint()"
    >
      @if (tabs.length) {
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
    </sf-module-workspace>
  `,
  styles: [
    `
      .fw-error {
        color: #b42318;
      }
    `,
  ],
})
export class FinanceWorkspaceComponent implements OnInit, HasUnsavedChanges {
  /** Shell Module › Slot crumbs come from sf-module-workspace (PRE-FIN). */
  readonly moduleLabel = FINANCE_WORKSPACE_MODULE_LABEL;
  readonly modulePath = FINANCE_WORKSPACE_MODULE_PATH;
  /** Optional in-page heading; shell already shows Module › Slot. */
  readonly title = '';
  readonly subtitle = '';

  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthSessionService);
  private readonly entitlements = inject(EntitlementsService);

  @ViewChild(NgComponentOutlet) private outlet?: NgComponentOutlet;

  /** The desk in view may hold unsaved edits (the standard fee grid does); the route guard asks it. */
  hasUnsavedChanges(): boolean {
    const desk = this.outlet?.componentInstance as Partial<HasUnsavedChanges> | null | undefined;
    return !!desk?.hasUnsavedChanges?.();
  }

  tabs: FinanceTab[] = [];
  readonly active = signal<FinanceTab | null>(null);
  readonly component = signal<Type<unknown> | null>(null);
  readonly loadFailed = signal(false);

  private readonly entitlementsState = toSignal(this.entitlements.entitlements$, {
    initialValue: this.entitlements.current(),
  });
  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  readonly slotDefs = computed<ModuleWorkspaceSlotDef[]>(() => {
    void this.entitlementsState();
    return buildFinanceWorkspaceSlots({
      isEnabled: (feature) => this.entitlements.isEnabled(feature),
      hasAnyPermission: (codes) => this.auth.hasAnyPermission(codes),
    });
  });

  /**
   * Prefer Settings / Add from `?tab=` / `?new=` so shared-path desks do not
   * stay lit on List when the query already names another slot.
   */
  readonly activeSlotHint = computed(() => {
    const params = this.queryParams();
    const key = params.get('tab') ?? this.active()?.key ?? null;
    if (key === 'structure') return 'settings';
    if (key === 'collection' && params.get('new') === '1') return 'add';
    if (key) return 'list';
    return undefined;
  });

  ngOnInit(): void {
    this.tabs = visibleFinanceTabs(
      (feature) => this.entitlements.isEnabled(feature),
      (codes) => this.auth.hasAnyPermission(codes),
    );
    this.route.queryParamMap.subscribe((params) => this.open(resolveFinanceTab(params.get('tab'), this.tabs)));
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
