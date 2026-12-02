import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, tap, of, catchError, finalize, map, shareReplay } from 'rxjs';
import { ApiService } from './api.service';

const CACHE_TTL_MS = 30_000;

export interface Entitlements {
  planId?: string;
  featureFlags?: Record<string, boolean>;
  limits?: Record<string, number>;
  /** Set by this client. `unavailable` means the plan could not be read. */
  loadState?: 'ready' | 'unavailable';
}

@Injectable({ providedIn: 'root' })
export class EntitlementsService {
  private readonly api = inject(ApiService);
  private readonly subject = new BehaviorSubject<Entitlements | null>(null);
  private inFlight: Observable<Entitlements> | null = null;
  private loadedAt = 0;
  private generation = 0;

  readonly entitlements$ = this.subject.asObservable();

  /**
   * Concurrent callers share one request. A successful result is reused for
   * {@link CACHE_TTL_MS}; failures are never cached. Pass `force` after a plan change.
   */
  load(force = false): Observable<Entitlements> {
    if (!force) {
      const cached = this.subject.value;
      if (cached?.loadState === 'ready' && Date.now() - this.loadedAt < CACHE_TTL_MS) {
        return of(cached);
      }
      if (this.inFlight) {
        return this.inFlight;
      }
    }
    const generation = this.generation;
    const request$ = this.api.get<Entitlements>('/api/subscription/tenants/current/entitlements').pipe(
      map((e) => this.normalize(e)),
      catchError(() => of<Entitlements>({ loadState: 'unavailable' })),
      tap((e) => {
        if (generation !== this.generation) {
          return;
        }
        this.loadedAt = e.loadState === 'ready' ? Date.now() : 0;
        this.subject.next(e);
      }),
      finalize(() => {
        if (this.inFlight === request$) {
          this.inFlight = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.inFlight = request$;
    return request$;
  }

  clear(): void {
    this.generation += 1;
    this.inFlight = null;
    this.loadedAt = 0;
    this.subject.next(null);
  }

  current(): Entitlements | null {
    return this.subject.value;
  }

  isEnabled(flag: string | undefined | null): boolean {
    if (!flag) {
      return true;
    }
    const flags = this.subject.value?.featureFlags;
    // Hidden until a real flag map arrives. A missing plan must not show paid modules.
    if (!flags) {
      return false;
    }
    return flags[flag] === true;
  }

  private normalize(raw: Entitlements | null | undefined): Entitlements {
    const flags = raw?.featureFlags;
    if (!flags || typeof flags !== 'object') {
      return { loadState: 'unavailable' };
    }
    return { ...raw, featureFlags: flags, loadState: 'ready' };
  }
}
