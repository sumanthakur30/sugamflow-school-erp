import { Component, HostListener, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { AsyncPipe, NgTemplateOutlet } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { Observable, map, of } from 'rxjs';
import { catchError, filter, switchMap } from 'rxjs/operators';
import { AuthSessionService } from '../core/auth-session.service';
import { EntitlementsService } from '../core/entitlements.service';
import { DashboardCacheService } from '../features/dashboard/dashboard-cache.service';
import { OfflineQueueService } from '../core/offline-queue.service';
import { ProvisionService } from '../core/provision.service';
import { ThemeService } from '../core/theme.service';
import { AdmissionBootstrapService } from '../core/admission-bootstrap.service';
import { ModuleBootstrapService } from '../core/module-bootstrap.service';
import { ModuleRuntimeHealthService } from '../core/module-runtime-health.service';
import { BranchSwitcherComponent } from '../features/branches/branch-switcher.component';
import { ApiService } from '../core/api.service';
import { applySavedMenu, keepStudentImportLink, SavedMenuNode } from './menu-drive';
import { consolidateSettingsNav, SETTINGS_NAV_STORAGE_KEY, useConsolidatedSettingsNav } from './settings-nav-consolidation';
import { environment } from '../environments/environment';
import { NavGroup, NavItem, SIDE_NAV, TOP_NAV, navHref } from './nav-catalog';
import { NavSection, buildNavSections, findActiveNav } from './nav-groups';
import { applyHybridSidebar } from './hybrid-sidebar';
import { findCategory, settingsPaletteEntries, visibleCategories } from '../features/settings-centre/settings-categories';
import { NavPrefsService } from './nav-prefs.service';
import { AcademicSessionSwitcherComponent } from './academic-session-switcher.component';
import { InstitutionPresetService } from '../core/institution-preset.service';
import { TerminologyService } from '../core/terminology.service';
import { roleKey, roleLabel as displayRole } from '../core/role-label';
import { SfIconComponent } from '../shared/ui/icon.component';
import { SfBreadcrumbsComponent, SfCrumb } from '../shared/ui/layout-primitives.component';
import { PaletteEntry, SfCommandPaletteComponent } from '../shared/ui/command-palette.component';
import { DialogService } from '../shared/ui/dialog.service';
import {
  ModuleWorkspaceChromeService,
  moduleWorkspaceCrumbs,
} from '../shared/module-workspace';

interface QuickAction {
  label: string;
  url: string;
  /** The page that must be visible to this user for the action to show. */
  needs: string;
}

const QUICK_ACTIONS: QuickAction[] = [
  { label: 'Add student', url: '/admin/students?add=1', needs: '/admin/students?add=1' },
  { label: 'New application', url: '/admin/admission?new=1', needs: '/admin/admission' },
  { label: 'New enquiry', url: '/admin/leads', needs: '/admin/leads' },
  { label: 'Collect fee', url: '/admin/finance-workspace?tab=collection&new=1', needs: '/admin/finance-workspace' },
  { label: 'Mark attendance', url: '/admin/attendance?new=1', needs: '/admin/attendance' },
  { label: 'Send notice', url: '/admin/notifications', needs: '/admin/notifications' },
  { label: 'Add staff', url: '/admin/staff-directory/add', needs: '/admin/staff-directory/add' },
  { label: 'Report issue', url: '/admin/support/new', needs: '/admin/support/new' },
];

interface StudentHit {
  id: string;
  fullName?: string;
  admissionNo?: string;
  fatherName?: string;
  parentName?: string;
  classSection?: string;
}

@Component({
  selector: 'sf-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    AsyncPipe,
    NgTemplateOutlet,
    BranchSwitcherComponent,
    AcademicSessionSwitcherComponent,
    SfIconComponent,
    SfBreadcrumbsComponent,
    SfCommandPaletteComponent,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent implements OnInit {
  private readonly auth = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly entitlements = inject(EntitlementsService);
  private readonly dashboardCache = inject(DashboardCacheService);
  private readonly provision = inject(ProvisionService);
  private readonly admissionBootstrap = inject(AdmissionBootstrapService);
  private readonly modules = inject(ModuleBootstrapService);
  private readonly runtimeHealth = inject(ModuleRuntimeHealthService);
  private readonly api = inject(ApiService);
  private readonly presets = inject(InstitutionPresetService);
  private readonly terminology = inject(TerminologyService);
  private readonly dialogs = inject(DialogService);
  readonly prefs = inject(NavPrefsService);
  readonly themeService = inject(ThemeService);
  readonly offlineQueue = inject(OfflineQueueService);
  private readonly moduleWorkspaceChrome = inject(ModuleWorkspaceChromeService);

  readonly theme$ = this.themeService.theme$;
  readonly online$ = this.offlineQueue.isOnline$;
  readonly offlineItems$ = this.offlineQueue.items$;
  readonly navHref = navHref;

  private readonly catalog: NavGroup[] = [...TOP_NAV, ...SIDE_NAV];
  private savedMenus: SavedMenuNode[] = [];

  readonly sections = signal<NavSection[]>([]);
  readonly currentUrl = signal(this.router.url);
  readonly expandedSection = signal<string | null>(null);
  readonly mobileNavOpen = signal(false);
  readonly paletteOpen = signal(false);
  readonly quickOpen = signal(false);
  readonly workspaceOpen = signal(false);
  readonly isMobile = signal(this.mobileQuery());

  readonly active = computed(() => findActiveNav(this.sections(), this.currentUrl()));
  readonly activeHref = computed(() => {
    const hit = this.active();
    return hit ? navHref(hit.item) : '';
  });
  readonly crumbs = computed<SfCrumb[]>(() => {
    // PRE-SHELL: Module › Slot when a workspace host is mounted.
    const workspace = this.moduleWorkspaceChrome.state();
    if (workspace) {
      return moduleWorkspaceCrumbs(
        workspace.moduleLabel,
        workspace.slotLabel,
        workspace.modulePath,
        workspace.moduleQueryParams,
      );
    }
    const hit = this.active();
    if (!hit || hit.item.path === '/admin/dashboard') return [];
    const crumbs: SfCrumb[] = [];
    const first = hit.section.items[0];
    if (hit.section.label !== hit.item.label) {
      crumbs.push({ label: hit.section.label, link: first.path, queryParams: first.queryParams });
    }
    const urlPath = this.currentUrl().split('?')[0];
    const settingsKey = urlPath.startsWith('/admin/settings/') ? urlPath.split('/')[3] : '';
    const settingsCategory = settingsKey ? findCategory(settingsKey) : undefined;
    const onItem = urlPath === hit.item.path || !!settingsCategory;
    crumbs.push({
      label: hit.item.label,
      link: onItem ? undefined : hit.item.path,
      queryParams: hit.item.queryParams,
    });
    if (settingsCategory) {
      crumbs[crumbs.length - 1] = { label: hit.item.label, link: hit.item.path };
      crumbs.push({ label: settingsCategory.title });
    }
    return crumbs;
  });

  private readonly itemsByHref = computed(() => {
    const out = new Map<string, { item: NavItem; section: NavSection }>();
    for (const section of this.sections()) {
      for (const item of section.items) out.set(navHref(item), { item, section });
    }
    return out;
  });
  readonly favoriteItems = computed(() =>
    this.prefs
      .favorites()
      .map((href) => this.itemsByHref().get(href))
      .filter((row): row is { item: NavItem; section: NavSection } => !!row),
  );
  readonly recentItems = computed(() =>
    this.prefs
      .recent()
      .map((href) => this.itemsByHref().get(href))
      .filter((row): row is { item: NavItem; section: NavSection } => !!row),
  );
  readonly workspaces = computed(() => {
    const spaces: Array<{ label: string; url: string }> = [];
    if (this.itemsByHref().has('/admin/dashboard')) {
      spaces.push({ label: 'Admin desk', url: '/admin/dashboard' });
    }
    if (this.itemsByHref().has('/parent') || this.entitlements.isEnabled('FEATURE_PARENT_APP')) {
      spaces.push({ label: 'Parent app', url: '/parent' });
    }
    if (this.itemsByHref().has('/student') || this.entitlements.isEnabled('FEATURE_PARENT_APP')) {
      spaces.push({ label: 'Student app', url: '/student' });
    }
    if (this.itemsByHref().has('/teacher') || this.entitlements.isEnabled('FEATURE_TEACHER_APP')) {
      spaces.push({ label: 'Teacher app', url: '/teacher' });
    }
    return spaces;
  });
  readonly noticesVisible = computed(() => this.itemsByHref().has('/admin/notifications'));
  readonly approvalsVisible = computed(() => this.itemsByHref().has('/admin/approvals'));
  readonly approvalPending = signal(0);
  readonly quickActions = computed(() => QUICK_ACTIONS.filter((action) => this.itemsByHref().has(action.needs)));
  readonly paletteEntries = computed<PaletteEntry[]>(() => {
    const pages: PaletteEntry[] = [];
    for (const section of this.sections()) {
      for (const item of section.items) {
        const href = navHref(item);
        pages.push({
          id: href,
          label: item.label,
          group: 'Pages',
          url: href,
          hint: section.label,
          icon: section.icon,
          keywords: `${section.label} ${this.catalogLabel(href)}`,
        });
      }
    }
    const actions = this.quickActions().map<PaletteEntry>((action) => ({
      id: action.url,
      label: action.label,
      group: 'Actions',
      url: action.url,
      icon: 'action',
    }));
    const settings = this.itemsByHref().has('/admin/settings')
      ? settingsPaletteEntries(visibleCategories(this.auth.getRole(), this.auth.getPermissions()))
      : [];
    return [...actions, ...pages, ...settings];
  });
  readonly paletteSuggestions = computed<PaletteEntry[]>(() => {
    const toEntry = (group: string, icon: string) => (href: string): PaletteEntry | null => {
      const row = this.itemsByHref().get(href);
      return row ? { id: href, label: row.item.label, group, url: href, hint: row.section.label, icon } : null;
    };
    return [
      ...this.prefs.favorites().map(toEntry('Favorites', 'star')),
      ...(this.prefs.showRecentlyVisited()
        ? this.prefs.recent().map(toEntry('Recent', 'clock'))
        : []),
    ].filter((entry): entry is PaletteEntry => !!entry);
  });
  readonly studentSearch = (q: string): Observable<PaletteEntry[]> => {
    if (
      !this.itemsByHref().has('/admin/students') &&
      !this.itemsByHref().has('/admin/students?add=1') &&
      !this.itemsByHref().has('/admin/student-directory')
    ) {
      return of([]);
    }
    return this.api.getPage<StudentHit>('/api/student/students/search', 0, 8, { q }).pipe(
      map((page) =>
        (page.items ?? []).map<PaletteEntry>((hit) => ({
          id: hit.id,
          label: hit.fullName || hit.admissionNo || 'Student',
          group: 'Students',
          url: `/admin/students/${encodeURIComponent(hit.id)}/360`,
          hint: [hit.admissionNo, hit.classSection, hit.fatherName || hit.parentName].filter(Boolean).join(' · '),
          icon: 'user',
        })),
      ),
      catchError(() => of([] as PaletteEntry[])),
    );
  };

  constructor() {
    // Hide Library/Hostel nav entries when runtime probes mark them unhealthy.
    effect(() => {
      this.runtimeHealth.unhealthy();
      untracked(() => this.refreshNav());
    });
  }

  ngOnInit(): void {
    this.prefs.load();
    this.provision
      .ensureProvisioned()
      .pipe(switchMap(() => this.themeService.loadAuthenticated()))
      .subscribe((theme) => {
        // If a previous school's branding is still painted, force reload for this session.
        if (!this.themeService.matchesSessionOrg(theme)) {
          this.themeService.clearToFallback();
          this.themeService.loadAuthenticated().subscribe();
        }
      });
    this.presets.load();
    this.terminology.load();
    this.presets.preset$.subscribe(() => this.refreshNav());
    this.entitlements.load().subscribe(() => {
      this.refreshNav();
      this.runtimeHealth.probe(this.runtimeHealth.bootstrapProbePaths());
    });
    this.api.get<SavedMenuNode[]>('/api/config/menus').subscribe({
      next: (menus) => {
        this.savedMenus = menus || [];
        this.refreshNav();
      },
      error: () => this.refreshNav(),
    });
    this.refreshApprovalBadge();
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.currentUrl.set(this.router.url);
      this.mobileNavOpen.set(false);
      this.quickOpen.set(false);
      this.expandActiveSection();
      const href = this.activeHref();
      if (href) this.prefs.recordVisit(href);
      this.refreshApprovalBadge();
    });
  }

  private refreshApprovalBadge(): void {
    if (!this.auth.isLoggedIn()) {
      this.approvalPending.set(0);
      return;
    }
    this.api.get<{ pending?: number }>('/api/workflows/runtime/inbox/count').subscribe({
      next: (row) => this.approvalPending.set(Number(row?.pending ?? 0)),
      error: () => this.approvalPending.set(0),
    });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-sf-nav-keep]')) {
      return;
    }
    this.quickOpen.set(false);
    if (this.mobileNavOpen() && !target?.closest('aside.sidebar')) {
      this.mobileNavOpen.set(false);
    }
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    const key = event.key;
    if ((event.ctrlKey || event.metaKey) && !event.altKey && key.toLowerCase() === 'k') {
      event.preventDefault();
      this.togglePalette();
      return;
    }
    if (key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !this.isTyping(event.target)) {
      event.preventDefault();
      this.openPalette();
      return;
    }
    if (key === 'Escape') {
      if (this.paletteOpen()) {
        this.paletteOpen.set(false);
        return;
      }
      this.quickOpen.set(false);
      this.workspaceOpen.set(false);
      this.mobileNavOpen.set(false);
    }
  }

  @HostListener('window:resize')
  onResize(): void {
    const mobile = this.mobileQuery();
    if (mobile !== this.isMobile()) {
      this.isMobile.set(mobile);
      this.mobileNavOpen.set(false);
    }
  }

  private readSettingsNavOverride(): string | null {
    try {
      return localStorage.getItem(SETTINGS_NAV_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  refreshNav(): void {
    const role = roleKey(this.auth.getRole());
    const teacherPortal = role === 'TEACHER';

    const keep = (item: NavItem): boolean => {
      if (role === 'PARENT' || role === 'GUARDIAN') return item.path === '/parent';
      if (role === 'STUDENT') return item.path === '/student';
      if (teacherPortal) {
        return item.path === '/teacher' || item.path === '/admin/dashboard';
      }
      if (!this.entitlements.isEnabled(item.feature)) return false;
      if (this.runtimeHealth.isNavPathUnhealthy(item.path)) {
        return false;
      }
      const hasRoleGate = !!item.roles?.length;
      const hasPermGate = !!item.permissions?.length;
      if (hasRoleGate || hasPermGate) {
        const roleOk = !hasRoleGate || item.roles!.map((r) => roleKey(r)).includes(role);
        const permOk = !hasPermGate || this.auth.hasAnyPermission(item.permissions);
        const ok =
          item.access === 'any'
            ? (hasRoleGate && roleOk) || (hasPermGate && permOk)
            : roleOk && permOk;
        if (!ok) return false;
      }
      return true;
    };

    const saved = keepStudentImportLink(
      [...applySavedMenu(TOP_NAV, this.savedMenus, keep), ...applySavedMenu(SIDE_NAV, this.savedMenus, keep)],
      this.catalog,
      this.savedMenus,
      keep,
    );
    const groups = consolidateSettingsNav(saved, {
      enabled: useConsolidatedSettingsNav(environment.settingsCentreSidebar, this.readSettingsNavOverride()),
      saved: this.savedMenus,
      ctx: {
        role: this.auth.getRole(),
        tokenPermissions: this.auth.getPermissions(),
        hasAnyPermission: (codes) => this.auth.hasAnyPermission(codes ? [...codes] : null),
        flags: this.entitlements.current()?.loadState === 'ready' ? (this.entitlements.current()?.featureFlags ?? null) : null,
        isUnhealthyRoute: (route) => this.runtimeHealth.isNavPathUnhealthy(route),
      },
    });
    // D3c hybrid: opted-in modules keep primary List/Home child; siblings live in-page.
    this.sections.set(
      applyHybridSidebar(buildNavSections(this.presets.current(), groups, this.catalog, keep)),
    );
    this.expandActiveSection();
  }

  /** Navigate to a list path, always landing on the clean list URL (clears ?new / ?id). */
  goNav(path: string, event?: MouseEvent): void {
    if (event && (event.ctrlKey || event.metaKey || event.shiftKey || event.button === 1)) {
      return;
    }
    event?.preventDefault();
    event?.stopPropagation();
    const target = path || '/';
    const clean = target.split('?')[0];
    const current = this.router.url.split('?')[0];
    const hasQuery = this.router.url.includes('?') || target.includes('?');
    this.quickOpen.set(false);
    this.workspaceOpen.set(false);
    if (current === clean && !hasQuery) {
      this.mobileNavOpen.set(false);
      // Same list URL with stuck in-memory form/detail — force remount.
      void this.router.navigateByUrl('/', { skipLocationChange: true }).then(() => {
        void this.router.navigateByUrl(clean);
      });
      return;
    }
    void this.router.navigateByUrl(target).then(() => this.mobileNavOpen.set(false));
  }

  isExpanded(section: NavSection): boolean {
    return this.expandedSection() === section.id;
  }

  isSectionActive(section: NavSection): boolean {
    return this.active()?.section.id === section.id;
  }

  toggleSection(section: NavSection, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.prefs.collapsed() && !this.isMobile()) {
      this.prefs.setCollapsed(false);
      this.expandedSection.set(section.id);
      return;
    }
    this.expandedSection.set(this.isExpanded(section) ? null : section.id);
  }

  toggleFavorite(item: NavItem, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.prefs.toggleFavorite(navHref(item));
  }

  toggleSidebar(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.isMobile()) {
      this.mobileNavOpen.update((open) => !open);
    } else {
      this.prefs.setCollapsed(!this.prefs.collapsed());
    }
  }

  closeMobileNav(): void {
    this.mobileNavOpen.set(false);
  }

  toggleQuick(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.workspaceOpen.set(false);
    this.quickOpen.update((open) => !open);
  }

  toggleWorkspace(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.quickOpen.set(false);
    this.workspaceOpen.update((open) => !open);
  }

  openCustomiseMenu(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.workspaceOpen.set(false);
    this.openPalette();
    this.dialogs.toast('Star any page in the sidebar, or pick Favourites / Recent in Search (Ctrl+K).', 'info', 5200);
  }

  openPalette(): void {
    this.quickOpen.set(false);
    this.workspaceOpen.set(false);
    this.mobileNavOpen.set(false);
    this.paletteOpen.set(true);
  }

  togglePalette(): void {
    if (this.paletteOpen()) {
      this.paletteOpen.set(false);
    } else {
      this.openPalette();
    }
  }

  onPaletteChoose(entry: PaletteEntry): void {
    this.paletteOpen.set(false);
    this.goNav(entry.url);
  }

  schoolName(theme: { organizationId?: string; branding?: Record<string, string> } | null): string {
    const org = this.auth.getOrganizationId();
    // Never show another school's Design Studio name for this session.
    if (!this.themeService.matchesSessionOrg(theme as any, org)) {
      return org || 'School Admin';
    }
    return theme?.branding?.['schoolName'] || org || 'School Admin';
  }

  brandInitial(theme: { organizationId?: string; branding?: Record<string, string> } | null): string {
    const name = this.schoolName(theme);
    return (name.charAt(0) || 'S').toUpperCase();
  }

  /** Broken logo URL → show letter mark instead of empty img. */
  onBrandLogoError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (!img) return;
    img.style.display = 'none';
    const mark = document.createElement('span');
    mark.className = img.classList.contains('sidebar-brand-logo')
      ? 'sidebar-brand-mark'
      : 'context-brand-mark';
    mark.textContent = (
      img.alt?.trim()?.charAt(0) ||
      this.schoolName(this.themeService.theme()).charAt(0) ||
      'S'
    ).toUpperCase();
    img.parentElement?.insertBefore(mark, img.nextSibling);
  }

  sessionChip(): string {
    const s = this.auth.getSession();
    if (!s) return '';
    return s.username || s.role || 'User';
  }

  userInitial(): string {
    return (this.sessionChip().trim().charAt(0) || 'U').toUpperCase();
  }

  roleLabel(): string {
    return displayRole(this.auth.getRole());
  }

  onBranchChanged(): void {
    this.reloadActiveView();
  }

  onSessionChanged(label: string): void {
    this.reloadActiveView();
    this.dialogs.toast(`Academic session switched to ${label}`, 'success');
  }

  logout(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    try {
      this.mobileNavOpen.set(false);
      this.auth.logout();
      this.entitlements.clear();
      this.dashboardCache.clear();
      this.admissionBootstrap.invalidate();
      this.modules.invalidate();
      this.runtimeHealth.clear();
      // Wipe any leftover sf.* keys so login never inherits HCP theme/session.
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith('sf.')) {
          localStorage.removeItem(key);
        }
      }
      sessionStorage.clear();
      // Drop inline theme vars so a failed paint is not a mint blank page.
      document.documentElement.removeAttribute('style');
      document.title = 'SugamFlow School';
    } catch {
      // Still leave the app even if a cache clear throws.
    }
    // replace (not assign) — no back-button return into a half-cleared session.
    window.location.replace('/login');
  }

  private reloadActiveView(): void {
    this.admissionBootstrap.invalidate();
    this.modules.invalidate();
    const url = this.router.url;
    this.router.navigateByUrl('/', { skipLocationChange: true }).then(() => {
      this.router.navigateByUrl(url);
    });
  }

  private expandActiveSection(): void {
    const hit = this.active();
    if (hit && hit.section.items.length > 1) {
      this.expandedSection.set(hit.section.id);
    }
  }

  private catalogLabel(href: string): string {
    for (const group of this.catalog) {
      const item = group.items.find((candidate) => navHref(candidate) === href);
      if (item) return item.label;
    }
    return '';
  }

  private isTyping(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  private mobileQuery(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches;
  }
}
