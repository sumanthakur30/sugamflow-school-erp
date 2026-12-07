import { Injectable, inject, signal } from '@angular/core';
import { catchError, of } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthSessionService } from '../core/auth-session.service';

const MAX_FAVORITES = 8;
const MAX_RECENT = 6;
/** `sfu.` keys survive sign-out (which wipes `sf.*`) and are scoped per school + user. */
const PREFIX = 'sfu.nav';
const COLLAPSED_KEY = `${PREFIX}.collapsed`;

interface StoredPrefs {
  favorites: string[];
  recent: string[];
}

/** Per-user pinned favorites, recently visited pages and the desktop rail state. */
@Injectable({ providedIn: 'root' })
export class NavPrefsService {
  private readonly auth = inject(AuthSessionService);
  private readonly api = inject(ApiService);
  readonly favorites = signal<string[]>([]);
  readonly recent = signal<string[]>([]);
  /** Org-level Show Recently Visited (module_settings.navigation); default ON. */
  readonly showRecentlyVisited = signal(true);
  readonly collapsed = signal<boolean>(this.read(COLLAPSED_KEY) === '1');
  private syncTimer: ReturnType<typeof setTimeout> | null = null;

  load(): void {
    const local = this.parse(this.read(this.userKey()));
    this.favorites.set(local.favorites);
    this.recent.set(local.recent);
    this.api
      .get<StoredPrefs>('/api/config/ui/nav-prefs')
      .pipe(catchError(() => of(null)))
      .subscribe((remote) => {
        if (!remote) return;
        const favorites = this.strings(remote.favorites);
        const recent = this.strings(remote.recent);
        if (!favorites.length && !recent.length) {
          // Seed server from this browser when the account has no cloud prefs yet.
          if (local.favorites.length || local.recent.length) {
            this.persistRemote();
          }
          return;
        }
        this.favorites.set(favorites.slice(-MAX_FAVORITES));
        this.recent.set(recent.slice(0, MAX_RECENT));
        this.saveLocal();
      });
    this.api
      .get<{ settings?: Record<string, unknown> }>('/api/config/modules/navigation')
      .pipe(catchError(() => of(null)))
      .subscribe((doc) => {
        // Missing/failed/absent key → ON for backward compatibility.
        this.showRecentlyVisited.set(doc?.settings?.['showRecentlyVisited'] !== false);
      });
  }

  isFavorite(href: string): boolean {
    return this.favorites().includes(href);
  }

  toggleFavorite(href: string): void {
    const list = this.favorites();
    this.favorites.set(
      list.includes(href) ? list.filter((item) => item !== href) : [...list, href].slice(-MAX_FAVORITES),
    );
    this.saveLocal();
    this.scheduleRemoteSave();
  }

  recordVisit(href: string): void {
    if (!this.showRecentlyVisited()) return;
    if (!href || href === '/admin/dashboard') return;
    this.recent.set([href, ...this.recent().filter((item) => item !== href)].slice(0, MAX_RECENT));
    this.saveLocal();
    this.scheduleRemoteSave();
  }

  setCollapsed(value: boolean): void {
    this.collapsed.set(value);
    this.write(COLLAPSED_KEY, value ? '1' : '0');
  }

  private scheduleRemoteSave(): void {
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => this.persistRemote(), 400);
  }

  private persistRemote(): void {
    this.api
      .put<StoredPrefs>('/api/config/ui/nav-prefs', {
        favorites: this.favorites(),
        recent: this.recent(),
      })
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  private userKey(): string {
    const org = this.auth.getOrganizationId() || 'school';
    const user = this.auth.getSession()?.username || 'user';
    return `${PREFIX}.${org}.${user}`;
  }

  private saveLocal(): void {
    this.write(this.userKey(), JSON.stringify({ favorites: this.favorites(), recent: this.recent() }));
  }

  private parse(raw: string | null): StoredPrefs {
    try {
      const value = JSON.parse(raw || '{}');
      return { favorites: this.strings(value?.favorites), recent: this.strings(value?.recent) };
    } catch {
      return { favorites: [], recent: [] };
    }
  }

  private strings(list: unknown): string[] {
    return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : [];
  }

  private read(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private write(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Private mode / quota — preferences are optional.
    }
  }
}
