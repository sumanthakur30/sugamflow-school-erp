import { Injectable, inject, signal } from '@angular/core';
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

/** Per-user pinned favorites, recently visited pages and the desktop rail state, kept in this browser. */
@Injectable({ providedIn: 'root' })
export class NavPrefsService {
  private readonly auth = inject(AuthSessionService);
  readonly favorites = signal<string[]>([]);
  readonly recent = signal<string[]>([]);
  readonly collapsed = signal<boolean>(this.read(COLLAPSED_KEY) === '1');

  load(): void {
    const prefs = this.parse(this.read(this.userKey()));
    this.favorites.set(prefs.favorites);
    this.recent.set(prefs.recent);
  }

  isFavorite(href: string): boolean {
    return this.favorites().includes(href);
  }

  toggleFavorite(href: string): void {
    const list = this.favorites();
    this.favorites.set(
      list.includes(href) ? list.filter((item) => item !== href) : [...list, href].slice(-MAX_FAVORITES),
    );
    this.save();
  }

  recordVisit(href: string): void {
    if (!href || href === '/admin/dashboard') return;
    this.recent.set([href, ...this.recent().filter((item) => item !== href)].slice(0, MAX_RECENT));
    this.save();
  }

  setCollapsed(value: boolean): void {
    this.collapsed.set(value);
    this.write(COLLAPSED_KEY, value ? '1' : '0');
  }

  private userKey(): string {
    const org = this.auth.getOrganizationId() || 'school';
    const user = this.auth.getSession()?.username || 'user';
    return `${PREFIX}.${org}.${user}`;
  }

  private save(): void {
    this.write(this.userKey(), JSON.stringify({ favorites: this.favorites(), recent: this.recent() }));
  }

  private parse(raw: string | null): StoredPrefs {
    try {
      const value = JSON.parse(raw || '{}');
      const strings = (list: unknown) =>
        Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : [];
      return { favorites: strings(value?.favorites), recent: strings(value?.recent) };
    } catch {
      return { favorites: [], recent: [] };
    }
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
