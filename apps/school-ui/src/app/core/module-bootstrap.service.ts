import { Injectable, inject } from '@angular/core';
import { Observable, shareReplay, switchMap, tap, throwError, timer } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from './api.service';
import {
  bootstrapErrorCode,
  bootstrapErrorMessage,
  isBootstrapConfigMissing,
  isBootstrapFeatureDisabled,
  isBootstrapServiceUnavailable,
} from './module-bootstrap.util';
import {
  SESSION_ACADEMIC_KEY,
  SESSION_BRANCH_KEY,
  SESSION_TENANT_KEY,
} from './session-keys';

type CacheEntry = {
  tenantKey: string;
  epoch: number;
  value: any | null;
  stream$: Observable<any> | null;
};

/**
 * Shared module bootstrap loader: campus-scoped cache, one settle retry on failure,
 * and optional warm after login so Fee/Admission/etc. open faster.
 */
@Injectable({ providedIn: 'root' })
export class ModuleBootstrapService {
  private readonly api = inject(ApiService);
  private readonly cache = new Map<string, CacheEntry>();
  /** Bumped on invalidate so in-flight demo-school responses cannot overwrite HCP cache. */
  private epoch = 0;

  private tenantKey(): string {
    return [
      localStorage.getItem(SESSION_TENANT_KEY) || '',
      localStorage.getItem(SESSION_BRANCH_KEY) || 'main',
      localStorage.getItem(SESSION_ACADEMIC_KEY) || '2025-26',
    ].join('|');
  }

  invalidate(path?: string): void {
    this.epoch += 1;
    if (path) {
      this.cache.delete(path);
      return;
    }
    this.cache.clear();
  }

  peek(path: string): any | null {
    const entry = this.cache.get(path);
    if (!entry || entry.tenantKey !== this.tenantKey() || entry.epoch !== this.epoch) {
      return null;
    }
    return entry.value;
  }

  /** Prefetch several bootstraps (fire-and-forget). */
  warm(paths: string[]): void {
    for (const path of paths) {
      this.load(path).subscribe({ error: () => undefined });
    }
  }

  /**
   * Load bootstrap JSON. Retries once after 900ms on transport/5xx failures.
   * Pass force=true to bypass cache.
   */
  load(path: string, force = false): Observable<any> {
    const tenantKey = this.tenantKey();
    const epoch = this.epoch;
    const existing = this.cache.get(path);
    if (
      !force &&
      existing?.stream$ &&
      existing.tenantKey === tenantKey &&
      existing.epoch === epoch
    ) {
      return existing.stream$;
    }

    const once = () => this.api.get<any>(path);

    const stream$ = once().pipe(
      catchError(() =>
        timer(900).pipe(
          switchMap(() => once()),
          catchError((err) => throwError(() => err)),
        ),
      ),
      tap({
        next: (boot) => {
          if (epoch !== this.epoch) {
            return;
          }
          this.cache.set(path, { tenantKey, epoch, value: boot, stream$ });
        },
        error: () => {
          if (epoch === this.epoch) {
            this.cache.delete(path);
          }
        },
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    this.cache.set(path, { tenantKey, epoch, value: null, stream$ });
    return stream$;
  }

  static errorCode(err: any): string {
    return bootstrapErrorCode(err);
  }

  static isConfigMissing(err: any): boolean {
    return isBootstrapConfigMissing(err);
  }

  /** True only when API explicitly says the plan feature is off. */
  static isFeatureDisabled(err: any): boolean {
    return isBootstrapFeatureDisabled(err);
  }

  /** True when the gateway/runtime cannot reach the module (down / no instances). */
  static isServiceUnavailable(err: any): boolean {
    return isBootstrapServiceUnavailable(err);
  }

  static errorMessage(err: any, fallback: string): string {
    return bootstrapErrorMessage(err, fallback);
  }
}
