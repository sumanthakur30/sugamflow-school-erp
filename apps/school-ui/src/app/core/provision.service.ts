import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, switchMap, tap, timeout } from 'rxjs';
import { ApiService } from './api.service';
import { AuthSessionService } from './auth-session.service';
import { HttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';

export interface ProvisionResult {
  organizationId: string;
  provisioned: boolean;
  alreadyProvisioned?: boolean;
  schoolName?: string;
  themeStatus?: string;
  planId?: string;
}

const DONE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface PublicShop {
  shopId?: string;
  shopName?: string;
}

/**
 * Idempotent first-login bootstrap: main campus, Design Studio schoolName from shop registry,
 * starter subscription. Safe to call on every authenticated session start.
 */
@Injectable({ providedIn: 'root' })
export class ProvisionService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  private inFlight: Observable<ProvisionResult | null> | null = null;
  private lastOrg: string | null = null;

  /** Run once per org per browser session (in-memory); still idempotent server-side. */
  ensureProvisioned(): Observable<ProvisionResult | null> {
    const org = this.auth.getOrganizationId();
    if (!org || org.length < 2) {
      return of(null);
    }
    if (this.lastOrg === org && this.inFlight) {
      return this.inFlight;
    }
    if (this.isMarkedDone(org)) {
      return of({ organizationId: org, provisioned: true, alreadyProvisioned: true });
    }

    this.lastOrg = org;
    this.inFlight = this.resolveSchoolName(org).pipe(
      switchMap((schoolName) =>
        this.api.post<ProvisionResult>(
          '/api/config/provision',
          schoolName ? { schoolName } : {},
        ),
      ),
      timeout(8000),
      tap((result) => {
        if (result && (result.provisioned || result.alreadyProvisioned)) {
          this.markDone(org);
        }
      }),
      catchError(() => {
        this.lastOrg = null;
        this.inFlight = null;
        return of(null);
      }),
      shareReplay(1),
    );
    return this.inFlight;
  }

  private doneKey(org: string): string {
    return `school-provisioned:${org}`;
  }

  private isMarkedDone(org: string): boolean {
    try {
      const at = Number(localStorage.getItem(this.doneKey(org)));
      return Number.isFinite(at) && at > 0 && Date.now() - at < DONE_TTL_MS;
    } catch {
      return false;
    }
  }

  private markDone(org: string): void {
    try {
      localStorage.setItem(this.doneKey(org), String(Date.now()));
    } catch {
      /* storage unavailable: fall back to in-memory once-per-load */
    }
  }

  private resolveSchoolName(org: string): Observable<string | null> {
    return this.http.get<PublicShop>(`${this.base}/api/v1/public/shops/${encodeURIComponent(org)}`).pipe(
      map((shop) => (shop?.shopName && shop.shopName.trim() ? shop.shopName.trim() : null)),
      catchError(() => of(null)),
    );
  }
}
