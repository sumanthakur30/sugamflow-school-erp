import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, Subscription, forkJoin, of } from 'rxjs';
import { catchError, map, shareReplay, switchMap } from 'rxjs/operators';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { EntitlementsService } from '../../core/entitlements.service';
import { ModuleRuntimeHealthService } from '../../core/module-runtime-health.service';
import { TenantContextService } from '../../core/tenant-context.service';
import { roleKey } from '../../core/role-label';
import { DialogService } from '../../shared/ui/dialog.service';
import {
  SfBadgeComponent,
  SfBadgeTone,
  SfEmptyStateComponent,
  SfPageHeaderComponent,
  SfSkeletonComponent,
} from '../../shared/ui/layout-primitives.component';
import { SfDrawerComponent } from '../../shared/ui/panel-primitives.component';
import { SfIconComponent } from '../../shared/ui/icon.component';
import { previewAdmissionNumber } from '../settings-hub/admission-number.util';
import { saveErrorMessage, savedMessage } from './settings-save-messages';
import { carryLayoutQuery } from './settings-rollout';
import {
  ScopeTierName,
  TierRowInfo,
  removeConfirmMessage,
  tierLabel,
  tierQuery,
  writeConfirmMessage,
} from './scope-tier';
import {
  SETTINGS_CATEGORIES,
  SettingsCategoryDef,
  SettingsSearchHit,
  canEditSettings,
  canViewCategory,
  categoryUrl,
  findCategory,
  isConfigAdmin,
  linksOnPlan,
  searchSettings,
  shortcutsOnPlan,
  visibleCategories,
} from './settings-categories';
import {
  FieldDiff,
  SettingFieldDef,
  SettingValues,
  buildSettingsPayload,
  changedKeys,
  currentValue,
  diffSettings,
  formatIst,
  groupFields,
  listToText,
  resetToDefaults,
  textToList,
  validateAll,
} from './settings-form.util';
import { AutoNumberingPanelComponent } from './auto-numbering-panel.component';
import { GradingBandsPanelComponent } from './grading-bands-panel.component';
import { DocumentVisibilityPanelComponent } from './document-visibility-panel.component';
import { ListTablesPanelComponent } from './list-tables-panel.component';
import { FormLayoutsPanelComponent } from './form-layouts-panel.component';
import { TerminologyLabelsPanelComponent } from './terminology-labels-panel.component';

type CategoryStatus = 'DEFAULT' | 'CONFIGURED' | 'ATTENTION' | 'LINKED';

interface ServerModule {
  moduleKey: string;
  fields: SettingFieldDef[];
}

interface ServerCategory {
  key: string;
  title: string;
  description: string;
  scope: string;
  status: CategoryStatus;
  issues: string[];
  modules: ServerModule[];
}

interface ControlCentre {
  canEdit: boolean;
  categories: ServerCategory[];
}

interface HistoryEntry {
  id: string;
  moduleKey: string;
  changedBy: string;
  at: string;
  status: string;
  reason: string;
  rollbackOf?: string;
  diffs?: FieldDiff[];
  loadingDiff?: boolean;
}

const STATUS_LABEL: Record<CategoryStatus, string> = {
  DEFAULT: 'Using defaults',
  CONFIGURED: 'Configured',
  ATTENTION: 'Needs attention',
  LINKED: 'Managed on its own screens',
};

const STATUS_TONE: Record<CategoryStatus, SfBadgeTone> = {
  DEFAULT: 'neutral',
  CONFIGURED: 'success',
  ATTENTION: 'warning',
  LINKED: 'info',
};

@Component({
  selector: 'sf-settings-centre',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    SfPageHeaderComponent,
    SfBadgeComponent,
    SfDrawerComponent,
    SfEmptyStateComponent,
    SfSkeletonComponent,
    SfIconComponent,
    AutoNumberingPanelComponent,
    GradingBandsPanelComponent,
    DocumentVisibilityPanelComponent,
    ListTablesPanelComponent,
    FormLayoutsPanelComponent,
    TerminologyLabelsPanelComponent,
  ],
  templateUrl: './settings-centre.component.html',
  styleUrl: './settings-centre.component.scss',
})
export class SettingsCentreComponent implements OnInit, OnDestroy {
  protected readonly api = inject(ApiService);
  protected readonly auth = inject(AuthSessionService);
  protected readonly entitlements = inject(EntitlementsService);
  protected readonly runtimeHealth = inject(ModuleRuntimeHealthService);
  protected readonly tenant = inject(TenantContextService);
  protected readonly dialog = inject(DialogService);
  protected readonly route = inject(ActivatedRoute);
  protected readonly router = inject(Router);
  private readonly subs = new Subscription();

  readonly role = roleKey(this.auth.getRole());
  readonly permissions = this.auth.getPermissions();
  readonly ownerAdminView = isConfigAdmin(this.role) && this.role !== 'PRINCIPAL';

  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly centre = signal<ControlCentre | null>(null);
  readonly selectedKey = signal('');
  readonly query = signal('');
  readonly flags = signal<Record<string, boolean> | null>(null);

  readonly docs = signal<Record<string, any>>({});
  readonly edited = signal<Record<string, SettingValues>>({});
  readonly docsLoading = signal(false);
  readonly saving = signal(false);
  readonly saveMessage = signal('');
  readonly saveError = signal('');

  readonly historyOpen = signal(false);
  readonly historyLoading = signal(false);
  readonly historyError = signal('');
  readonly history = signal<HistoryEntry[]>([]);
  readonly rollbackBusy = signal(false);

  /** Only the standard page shell offers the tier choice. The classic page never reads or sends it. */
  protected readonly tierAware: boolean = false;
  /** Server switch for tier-aware reads and writes. Off unless the settings service says otherwise. */
  readonly tiersEnabled = signal(false);
  readonly writeTier = signal<ScopeTierName>('SESSION');
  readonly tierRows = signal<Record<string, TierRowInfo[]>>({});
  private tierCapability$?: Observable<boolean>;

  /** Server said the caller may change settings; falls back to the role rule when the status call failed. */
  readonly canEdit = computed(
    () => this.centre()?.canEdit ?? canEditSettings(this.role, this.permissions),
  );

  readonly categories = computed<SettingsCategoryDef[]>(() => {
    const live = this.centre();
    const mine = visibleCategories(this.role, this.permissions);
    if (!live) {
      return mine;
    }
    const allowed = new Set(live.categories.map((c) => c.key));
    return SETTINGS_CATEGORIES.filter((c) => allowed.has(c.key));
  });

  readonly selected = computed(() => findCategory(this.selectedKey()));
  readonly selectedLive = computed(() => this.centre()?.categories.find((c) => c.key === this.selectedKey()));
  readonly modules = computed<ServerModule[]>(() => this.selectedLive()?.modules ?? []);

  readonly fieldsByCategory = computed<Record<string, SettingFieldDef[]>>(() => {
    const out: Record<string, SettingFieldDef[]> = {};
    for (const c of this.centre()?.categories ?? []) {
      out[c.key] = c.modules.flatMap((m) => m.fields);
    }
    return out;
  });

  readonly hits = computed<SettingsSearchHit[]>(() =>
    searchSettings(this.query(), this.categories(), this.fieldsByCategory()).slice(0, 30),
  );

  readonly links = computed(() => {
    const cat = this.selected();
    if (!cat) return [];
    // Re-read unhealthy so desk deep-links hide when Library/Hostel are down (D7).
    this.runtimeHealth.unhealthy();
    return linksOnPlan(cat, this.flags()).filter(
      (link) => !this.runtimeHealth.isNavPathUnhealthy(link.route),
    );
  });

  readonly shortcuts = computed(() => {
    const cat = this.selected();
    if (!cat) return [];
    this.runtimeHealth.unhealthy();
    return shortcutsOnPlan(cat, this.flags()).filter(
      (link) => !this.runtimeHealth.isNavPathUnhealthy(link.route),
    );
  });

  readonly errors = computed<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const m of this.modules()) {
      const found = validateAll(m.fields, this.edited()[m.moduleKey] ?? {});
      for (const [key, message] of Object.entries(found)) {
        out[`${m.moduleKey}.${key}`] = message;
      }
    }
    return out;
  });

  readonly dirtyModules = computed(() =>
    this.modules().filter((m) => {
      const edited = this.edited()[m.moduleKey] ?? {};
      const stored = this.docs()[m.moduleKey];
      if (changedKeys(m.fields, stored?.settings, edited).length > 0) {
        return true;
      }
      if (edited['enabled'] !== undefined && edited['enabled'] !== (stored?.settings?.enabled ?? true)) {
        return true;
      }
      if (
        edited['disableMode'] !== undefined &&
        edited['disableMode'] !== (stored?.disableMode ?? 'HIDE_NAV_READ_HISTORY')
      ) {
        return true;
      }
      return false;
    }),
  );
  readonly dirty = computed(() => this.dirtyModules().length > 0);
  readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);

  readonly status = computed<CategoryStatus>(() => this.selectedLive()?.status ?? 'LINKED');
  readonly statusLabel = computed(() =>
    this.status() === 'LINKED' && this.selected()?.overview
      ? this.selected()!.overview!.linkedStatusLabel
      : STATUS_LABEL[this.status()],
  );
  readonly statusTone = computed(() => STATUS_TONE[this.status()]);

  readonly canSeeHistory = computed(
    () => this.ownerAdminView && this.flags()?.['FEATURE_AUDIT_LOGS'] === true && this.modules().length > 0,
  );

  readonly admissionPreview = computed(() => {
    const values = this.edited()['admission'];
    if (!values || !this.modules().some((m) => m.moduleKey === 'admission')) {
      return '';
    }
    return previewAdmissionNumber(
      {
        admissionNoPrefix: String(values['admissionNoPrefix'] ?? ''),
        admissionNoSeparator: String(values['admissionNoSeparator'] ?? ''),
        admissionNoYearDigits: Number(values['admissionNoYearDigits'] ?? 4),
        admissionNoIncludeBranch: values['admissionNoIncludeBranch'] !== false,
        admissionNoWidth: Number(values['admissionNoWidth'] ?? 4),
      },
      this.auth.getBranchId(),
      42,
    );
  });

  ngOnInit(): void {
    const cached = this.entitlements.current();
    if (cached?.loadState === 'ready') {
      this.flags.set(cached.featureFlags ?? null);
    } else {
      this.subs.add(this.entitlements.load().subscribe((e) => this.flags.set(e.loadState === 'ready' ? (e.featureFlags ?? null) : null)));
    }
    this.subs.add(
      this.tenant.whenCampusReady().subscribe(() => {
        this.loadCentre();
      }),
    );
    this.subs.add(
      this.route.paramMap.subscribe((params) => {
        const key = params.get('category') ?? '';
        this.selectedKey.set(key);
        this.saveMessage.set('');
        this.saveError.set('');
        this.historyOpen.set(false);
        if (this.centre() || this.loadError()) {
          this.onCategoryChanged();
        }
      }),
    );
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  title(): string {
    return this.selected()?.title ?? 'Settings';
  }

  badgeLabel(key: string): string {
    const status = this.centre()?.categories.find((c) => c.key === key)?.status;
    return status ? STATUS_LABEL[status] : '';
  }

  badgeTone(key: string): SfBadgeTone {
    const status = this.centre()?.categories.find((c) => c.key === key)?.status;
    return status ? STATUS_TONE[status] : 'neutral';
  }

  loadCentre(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.api.get<ControlCentre>('/api/config/settings/categories').subscribe({
      next: (centre) => {
        this.centre.set(centre);
        this.loading.set(false);
        this.onCategoryChanged();
      },
      error: () => {
        this.centre.set(null);
        this.loadError.set(
          'Live status could not be loaded, so the typed forms are unavailable. The screens each category links to still work.',
        );
        this.loading.set(false);
        this.onCategoryChanged();
      },
    });
  }

  private onCategoryChanged(): void {
    const key = this.selectedKey();
    if (!key) {
      return;
    }
    const def = findCategory(key);
    if (!def || !canViewCategory(def, this.role, this.permissions) || (this.centre() && !this.categories().some((c) => c.key === key))) {
      void this.router.navigateByUrl('/admin/settings');
      return;
    }
    this.loadDocs();
  }

  private loadDocs(): void {
    const mods = this.modules();
    this.docs.set({});
    this.edited.set({});
    this.tierRows.set({});
    if (!mods.length) {
      return;
    }
    this.docsLoading.set(true);
    const results$: Observable<any[]> = this.tierAware
      ? this.tierCapability().pipe(switchMap((on) => this.fetchDocs(mods, on)))
      : this.fetchDocs(mods, false);
    results$.subscribe((results) => {
      const docs: Record<string, any> = {};
      const edited: Record<string, SettingValues> = {};
      mods.forEach((m, i) => {
        docs[m.moduleKey] = results[i];
        edited[m.moduleKey] = this.initialValues(m, results[i]);
      });
      this.docs.set(docs);
      this.edited.set(edited);
      this.docsLoading.set(false);
      this.revealFragment();
    });
  }

  private initialValues(m: ServerModule, doc: any): SettingValues {
    const stored = (doc?.settings ?? {}) as SettingValues;
    const values: SettingValues = {};
    for (const f of m.fields) {
      values[f.key] = currentValue(f, stored);
    }
    return values;
  }

  /**
   * With the tier switch on, reads use the non-seeding peek call, so opening a page no longer
   * creates a row at the caller's campus and session as a side effect.
   */
  private fetchDocs(mods: ServerModule[], peek: boolean): Observable<any[]> {
    return forkJoin(
      mods.map((m) =>
        this.api
          .get<any>(`/api/config/modules/${m.moduleKey}${peek ? '?peek=true' : ''}`)
          .pipe(
            map((r) => this.splitPeek(m.moduleKey, r, peek)),
            catchError(() => of(null)),
          ),
      ),
    );
  }

  private splitPeek(moduleKey: string, response: any, peek: boolean): any {
    if (!peek) {
      return response;
    }
    this.tierRows.update((all) => ({ ...all, [moduleKey]: (response?.tiers ?? []) as TierRowInfo[] }));
    return response?.effective ?? null;
  }

  private tierCapability(): Observable<boolean> {
    if (!this.tierCapability$) {
      this.tierCapability$ = this.api.get<{ enabled?: boolean }>('/api/config/modules/catalog/scope-tiers').pipe(
        map((r) => r?.enabled === true),
        catchError(() => of(false)),
        shareReplay(1),
      );
      this.subs.add(this.tierCapability$.subscribe((on) => this.tiersEnabled.set(on)));
    }
    return this.tierCapability$;
  }

  /** Opened from global search: scroll to the setting named in the URL fragment and focus it. */
  private revealFragment(): void {
    const id = this.route.snapshot.fragment;
    if (!id) {
      return;
    }
    setTimeout(() => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ block: 'center' });
        el.focus({ preventScroll: true });
      }
    }, 50);
  }

  groups(m: ServerModule): { group: string; fields: SettingFieldDef[] }[] {
    return groupFields(m.fields);
  }

  value(moduleKey: string, field: SettingFieldDef): unknown {
    return this.edited()[moduleKey]?.[field.key];
  }

  errorFor(moduleKey: string, field: SettingFieldDef): string {
    return this.errors()[`${moduleKey}.${field.key}`] ?? '';
  }

  isChanged(m: ServerModule, field: SettingFieldDef): boolean {
    return changedKeys([field], this.docs()[m.moduleKey]?.settings, this.edited()[m.moduleKey] ?? {}).length > 0;
  }

  setValue(moduleKey: string, field: SettingFieldDef, value: unknown): void {
    this.saveMessage.set('');
    this.edited.update((all) => ({ ...all, [moduleKey]: { ...(all[moduleKey] ?? {}), [field.key]: value } }));
  }

  onNumber(moduleKey: string, field: SettingFieldDef, raw: string): void {
    this.setValue(moduleKey, field, raw.trim() === '' ? null : Number(raw));
  }

  onNumberChoice(moduleKey: string, field: SettingFieldDef, raw: string): void {
    this.setValue(moduleKey, field, Number(raw));
  }

  listHas(moduleKey: string, field: SettingFieldDef, option: string): boolean {
    const v = this.value(moduleKey, field);
    return Array.isArray(v) && v.includes(option);
  }

  toggleListOption(moduleKey: string, field: SettingFieldDef, option: string, on: boolean): void {
    const current = (this.value(moduleKey, field) as string[] | undefined) ?? [];
    const next = on ? [...new Set([...current, option])] : current.filter((v) => v !== option);
    this.setValue(moduleKey, field, next);
  }

  listOptions(moduleKey: string, field: SettingFieldDef): string[] {
    const stored = (this.value(moduleKey, field) as string[] | undefined) ?? [];
    return [...new Set([...(field.options ?? []), ...stored])];
  }

  listText(moduleKey: string, field: SettingFieldDef): string {
    return listToText(this.value(moduleKey, field));
  }

  onListText(moduleKey: string, field: SettingFieldDef, raw: string): void {
    this.setValue(moduleKey, field, textToList(raw));
  }

  numberStep(field: SettingFieldDef): string {
    return field.max !== undefined && field.max <= 1 ? '0.05' : '1';
  }

  async goTo(key: string): Promise<void> {
    if (key === this.selectedKey()) {
      return;
    }
    if (this.dirty() && !(await this.confirmDiscard())) {
      return;
    }
    this.query.set('');
    void this.router.navigateByUrl(this.keepLayoutQuery(categoryUrl(key)));
  }

  async openHit(hit: SettingsSearchHit): Promise<void> {
    if (this.dirty() && !(await this.confirmDiscard())) {
      return;
    }
    this.query.set('');
    void this.router.navigateByUrl(this.keepLayoutQuery(hit.route));
  }

  /** Moving between category pages keeps `?legacy=1` / `?v2=1`, so a chosen layout stays chosen. */
  protected keepLayoutQuery(url: string): string {
    return carryLayoutQuery(url, this.route.snapshot.queryParamMap);
  }

  protected confirmDiscard(): Promise<boolean> {
    return this.dialog.confirm('You have changes that are not saved. Leave without saving?', {
      title: 'Unsaved changes',
      confirmLabel: 'Leave',
      tone: 'danger',
    });
  }

  discard(): void {
    this.saveError.set('');
    this.saveMessage.set('');
    this.loadDocs();
  }

  resetDefaults(): void {
    this.saveMessage.set('');
    this.edited.update((all) => {
      const next = { ...all };
      for (const m of this.modules()) {
        next[m.moduleKey] = { ...(next[m.moduleKey] ?? {}), ...resetToDefaults(m.fields) };
      }
      return next;
    });
  }

  async save(): Promise<void> {
    if (!this.canEdit() || this.hasErrors() || !this.dirty() || this.saving()) {
      return;
    }
    const tier = this.activeWriteTier();
    if (tier !== 'SESSION' && !(await this.confirmWiderWrite(tier))) {
      return;
    }
    this.saving.set(true);
    this.saveError.set('');
    this.saveMessage.set('');
    const todo = this.dirtyModules();
    const calls = todo.map((m) => {
      const stored = this.docs()[m.moduleKey];
      const edited = this.edited()[m.moduleKey] ?? {};
      const settings = buildSettingsPayload(m.fields, stored?.settings, edited);
      if (edited['enabled'] !== undefined) {
        settings['enabled'] = edited['enabled'];
      }
      if (edited['disableMode'] !== undefined) {
        settings['disableMode'] = edited['disableMode'];
      }
      const body = {
        ...stored,
        moduleKey: m.moduleKey,
        disableMode: edited['disableMode'] ?? stored?.disableMode ?? 'HIDE_NAV_READ_HISTORY',
        settings,
      };
      return this.api.put<any>(`/api/config/modules/${m.moduleKey}${tierQuery(this.tiersEnabled(), tier)}`, body);
    });
    forkJoin(calls).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.saveMessage.set(savedMessage(todo.length));
        const docs = { ...this.docs() };
        todo.forEach((m, i) => (docs[m.moduleKey] = saved[i]));
        this.docs.set(docs);
        this.refreshStatus();
        if (this.tiersEnabled()) {
          this.reloadPeek(todo);
        }
      },
      error: (err) => {
        this.saving.set(false);
        this.saveError.set(saveErrorMessage(err));
      },
    });
  }

  /** Tier the next save writes to. Always the default unless the server switch is on. */
  protected activeWriteTier(): ScopeTierName {
    return this.tierAware && this.tiersEnabled() ? this.writeTier() : 'SESSION';
  }

  protected confirmWiderWrite(tier: ScopeTierName): Promise<boolean> {
    return this.dialog.confirm(writeConfirmMessage(tier, this.dirtyModules().length), {
      title: `Save for ${tier === 'ORG' ? 'the whole school' : 'this campus, every session'}?`,
      confirmLabel: 'Save',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
  }

  /** After a write, show what this campus and session now resolve to, not the row that was written. */
  private reloadPeek(mods: ServerModule[]): void {
    this.fetchDocs(mods, true).subscribe((results) => {
      const docs = { ...this.docs() };
      const edited = { ...this.edited() };
      mods.forEach((m, i) => {
        if (results[i]) {
          docs[m.moduleKey] = results[i];
          edited[m.moduleKey] = this.initialValues(m, results[i]);
        }
      });
      this.docs.set(docs);
      this.edited.set(edited);
    });
  }

  /** Removes the override stored at the chosen level, so this module falls back to the next wider one. */
  async removeOverride(m: ServerModule): Promise<void> {
    const tier = this.writeTier();
    if (!this.canEdit() || !this.tiersEnabled() || this.saving()) {
      return;
    }
    const ok = await this.dialog.confirm(removeConfirmMessage(tier), {
      title: `Remove ${tierLabel(tier).toLowerCase()} values?`,
      confirmLabel: 'Remove',
      cancelLabel: 'Keep',
      tone: 'danger',
    });
    if (!ok) {
      return;
    }
    this.saving.set(true);
    this.saveError.set('');
    this.saveMessage.set('');
    this.api.delete<any>(`/api/config/modules/${m.moduleKey}?tier=${tier}`).subscribe({
      next: (peek) => {
        this.saving.set(false);
        this.saveMessage.set('Removed. This now uses the next wider level.');
        this.tierRows.update((all) => ({ ...all, [m.moduleKey]: (peek?.tiers ?? []) as TierRowInfo[] }));
        this.docs.update((all) => ({ ...all, [m.moduleKey]: peek?.effective ?? all[m.moduleKey] }));
        this.edited.update((all) => ({ ...all, [m.moduleKey]: this.initialValues(m, peek?.effective) }));
        this.refreshStatus();
      },
      error: (err) => {
        this.saving.set(false);
        this.saveError.set(saveErrorMessage(err));
      },
    });
  }

  private refreshStatus(): void {
    this.api.get<ControlCentre>('/api/config/settings/categories').subscribe({
      next: (centre) => this.centre.set(centre),
      error: () => undefined,
    });
  }

  fieldFor(moduleKey: string, key: string): SettingFieldDef | undefined {
    return this.modules().find((m) => m.moduleKey === moduleKey)?.fields.find((f) => f.key === key);
  }

  openHistory(): void {
    this.historyOpen.set(true);
    this.loadHistory();
  }

  closeHistory(): void {
    this.historyOpen.set(false);
  }

  loadHistory(): void {
    this.historyLoading.set(true);
    this.historyError.set('');
    const mods = this.modules();
    forkJoin(
      mods.map((m) =>
        this.api
          .get<any[]>(`/api/audit/config-changes?entityType=MODULE_SETTINGS&entityKey=${encodeURIComponent(m.moduleKey)}`)
          .pipe(catchError(() => of(null as any[] | null))),
      ),
    ).subscribe((lists) => {
      if (lists.every((l) => l === null)) {
        this.historyError.set('History could not be loaded.');
      }
      const entries: HistoryEntry[] = [];
      lists.forEach((list, i) => {
        for (const row of list ?? []) {
          entries.push({
            id: row.id,
            moduleKey: mods[i].moduleKey,
            changedBy: row.changedBy ?? 'unknown',
            at: row.timestamp ?? row.createdAt ?? '',
            status: row.status ?? '',
            reason: row.reason ?? '',
            rollbackOf: row.rollbackOf ?? undefined,
          });
        }
      });
      entries.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
      this.history.set(entries.slice(0, 50));
      this.historyLoading.set(false);
    });
  }

  showDiff(entry: HistoryEntry): void {
    if (entry.diffs || entry.loadingDiff) {
      return;
    }
    this.patchEntry(entry.id, { loadingDiff: true });
    this.api.get<any>(`/api/audit/config-changes/${entry.id}`).subscribe({
      next: (detail) => {
        const fields = this.modules().find((m) => m.moduleKey === entry.moduleKey)?.fields ?? [];
        const diffs = diffSettings(fields, detail?.oldValue?.settings ?? null, detail?.newValue?.settings ?? null);
        this.patchEntry(entry.id, { diffs, loadingDiff: false });
      },
      error: () => this.patchEntry(entry.id, { diffs: [], loadingDiff: false }),
    });
  }

  private patchEntry(id: string, patch: Partial<HistoryEntry>): void {
    this.history.update((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  canRollback(entry: HistoryEntry): boolean {
    return this.canEdit() && !entry.rollbackOf && (entry.status === 'APPROVED' || entry.status === 'PENDING_APPROVAL');
  }

  async rollback(entry: HistoryEntry): Promise<void> {
    if (this.dirty() && !(await this.confirmDiscard())) {
      return;
    }
    const ok = await this.dialog.confirm(
      'This puts the settings back to what they were before that change. The change stays in the history. Continue?',
      { title: 'Roll back change', confirmLabel: 'Roll back', tone: 'danger' },
    );
    if (!ok) {
      return;
    }
    this.rollbackBusy.set(true);
    this.api
      .post(`/api/audit/config-changes/${entry.id}/rollback`, {})
      .subscribe({
        next: () => {
          this.rollbackBusy.set(false);
          this.saveMessage.set('Rolled back.');
          this.loadDocs();
          this.refreshStatus();
          this.loadHistory();
        },
        error: (err) => {
          this.rollbackBusy.set(false);
          this.historyError.set(err?.error?.message ?? 'Roll back failed.');
        },
      });
  }

  at(entry: HistoryEntry): string {
    return formatIst(entry.at);
  }

  moduleLabel(moduleKey: string): string {
    return moduleKey.replace(/_/g, ' ');
  }

  moduleEnabled(moduleKey: string): boolean {
    const v = this.edited()[moduleKey]?.['enabled'];
    return v !== false;
  }

  setModuleEnabled(moduleKey: string, on: boolean): void {
    this.saveMessage.set('');
    this.edited.update((all) => ({
      ...all,
      [moduleKey]: { ...(all[moduleKey] ?? {}), enabled: on },
    }));
  }

  disableMode(moduleKey: string): string {
    const fromDoc = this.docs()[moduleKey]?.disableMode;
    const fromEdited = this.edited()[moduleKey]?.['disableMode'];
    return String(fromEdited ?? fromDoc ?? 'HIDE_NAV_READ_HISTORY');
  }

  setDisableMode(moduleKey: string, mode: string): void {
    this.saveMessage.set('');
    this.edited.update((all) => ({
      ...all,
      [moduleKey]: { ...(all[moduleKey] ?? {}), disableMode: mode },
    }));
  }

  dependencyWarnings(moduleKey: string): string[] {
    const raw = this.docs()[moduleKey]?.dependencyWarnings;
    return Array.isArray(raw) ? raw.map(String) : [];
  }

  readonly onPrintingFlag = (key: string, value: boolean): void => {
    const field = this.fieldFor('printing', key) || ({ key, type: 'BOOLEAN', defaultValue: value } as SettingFieldDef);
    this.setValue('printing', field, value);
  };

  hitKindLabel(kind: SettingsSearchHit['kind']): string {
    return kind === 'category' ? 'Category' : kind === 'setting' ? 'Setting' : 'Screen';
  }

  trackKey(_: number, item: { key: string }): string {
    return item.key;
  }
}
