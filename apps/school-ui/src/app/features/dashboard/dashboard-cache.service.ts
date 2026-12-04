import { Injectable } from '@angular/core';
import { Observable, finalize, of, shareReplay, tap } from 'rxjs';

const TTL_MS = 45_000;

interface Entry {
  at: number;
  value: unknown;
}

/**
 * Short-lived, in-memory cache for dashboard data. Keys carry org, campus, session,
 * role and user, so a switch of any of them reads fresh data. Failures (null) are never
 * cached, and Refresh passes `force` to skip the cache.
 */
@Injectable({ providedIn: 'root' })
export class DashboardCacheService {
  private readonly entries = new Map<string, Entry>();
  private readonly inFlight = new Map<string, Observable<unknown>>();

  fetch<T>(
    key: string,
    load: () => Observable<T | null>,
    options: { force?: boolean; now?: () => number } = {},
  ): Observable<T | null> {
    const now = options.now ?? Date.now;
    if (!options.force) {
      const hit = this.entries.get(key);
      if (hit && now() - hit.at < TTL_MS) {
        return of(hit.value as T);
      }
      const pending = this.inFlight.get(key);
      if (pending) {
        return pending as Observable<T | null>;
      }
    }
    const request$ = load().pipe(
      tap((value) => {
        if (value != null) {
          this.entries.set(key, { at: now(), value });
        }
      }),
      finalize(() => {
        if (this.inFlight.get(key) === request$) {
          this.inFlight.delete(key);
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.inFlight.set(key, request$);
    return request$;
  }

  clear(): void {
    this.entries.clear();
    this.inFlight.clear();
  }
}
