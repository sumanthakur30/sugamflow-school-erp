import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { EntitlementsService } from '../../core/entitlements.service';
import { ModuleRuntimeHealthService } from '../../core/module-runtime-health.service';
import { TenantContextService } from '../../core/tenant-context.service';
import { ThemeService } from '../../core/theme.service';
import { AccessContext } from './settings-access';
import { SettingFieldDef } from './settings-form.util';

/** The part of `GET /api/config/settings/categories` the landing page and search use. */
interface CentreCategory {
  key: string;
  status?: 'DEFAULT' | 'CONFIGURED' | 'ATTENTION' | 'LINKED';
  modules?: { moduleKey: string; fields: SettingFieldDef[] }[];
}

/**
 * Shared state for the landing and area pages: who is signed in, which plan flags apply, which
 * categories the server lets this person see, and the campus and session in use. It only reads
 * from existing endpoints; nothing here writes.
 */
@Injectable({ providedIn: 'root' })
export class SettingsContextService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly entitlements = inject(EntitlementsService);
  private readonly health = inject(ModuleRuntimeHealthService);
  private readonly tenant = inject(TenantContextService);
  private readonly theme = inject(ThemeService);

  readonly loading = signal(true);
  readonly flags = signal<Record<string, boolean> | null>(null);
  private readonly categories = signal<CentreCategory[] | null>(null);
  private readonly campusName = signal('');

  readonly serverCategoryKeys = computed<ReadonlySet<string> | null>(() => {
    const list = this.categories();
    return list ? new Set(list.map((c) => c.key)) : null;
  });

  readonly fieldsByCategory = computed<Record<string, SettingFieldDef[]>>(() => {
    const out: Record<string, SettingFieldDef[]> = {};
    for (const c of this.categories() ?? []) {
      out[c.key] = (c.modules ?? []).flatMap((m) => m.fields ?? []);
    }
    return out;
  });

  readonly attentionKeys = computed<ReadonlySet<string>>(
    () => new Set((this.categories() ?? []).filter((c) => c.status === 'ATTENTION').map((c) => c.key)),
  );

  readonly access = computed<AccessContext>(() => {
    this.health.unhealthy();
    return {
      role: this.auth.getRole(),
      tokenPermissions: this.auth.getPermissions(),
      hasAnyPermission: (codes) => this.auth.hasAnyPermission(codes ? [...codes] : null),
      flags: this.flags(),
      serverCategoryKeys: this.serverCategoryKeys(),
      isUnhealthyRoute: (route) => this.health.isNavPathUnhealthy(route),
    };
  });

  organisationName(): string {
    return this.theme.theme()?.branding?.['schoolName']?.trim() ?? '';
  }

  campusLabel(): string {
    const key = this.auth.getBranchId();
    return this.campusName() || (key === 'main' ? 'Main Campus' : key);
  }

  sessionLabel(): string {
    return this.auth.getSessionId();
  }

  /** Loads plan flags, the visible categories and the campus name. Safe to call on every page open. */
  load(): void {
    this.loading.set(true);
    const cached = this.entitlements.current();
    if (cached?.loadState === 'ready') {
      this.flags.set(cached.featureFlags ?? null);
    } else {
      this.entitlements
        .load()
        .subscribe((e) => this.flags.set(e.loadState === 'ready' ? (e.featureFlags ?? null) : null));
    }
    this.tenant.whenCampusReady().subscribe(() => {
      this.api
        .get<{ categories?: CentreCategory[] }>('/api/config/settings/categories')
        .pipe(catchError(() => of(null)))
        .subscribe((centre) => {
          this.categories.set(centre?.categories ?? null);
          this.loading.set(false);
        });
    });
    this.loadCampusName();
  }

  /** Reads the display name of the campus in use. Used alone by pages that load their own data. */
  loadCampusName(): void {
    this.tenant.whenCampusReady().subscribe(() => {
      this.api
        .get<{ branches?: { branchKey?: string; name?: string }[] }>('/api/config/branches/bootstrap')
        .pipe(catchError(() => of(null)))
        .subscribe((boot) => {
          const key = this.auth.getBranchId();
          const found = boot?.branches?.find((b) => String(b.branchKey || '') === key);
          this.campusName.set(found?.name?.trim() ?? '');
        });
    });
  }
}
