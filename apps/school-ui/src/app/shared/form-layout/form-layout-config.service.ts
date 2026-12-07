import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import {
  EffectiveFormLayout,
  FormLayoutConfigQuery,
  FormLayoutSummary,
  FormLayoutUserPrefsPatch,
  SchoolFormLayoutSaveRequest,
} from './form-layout-config.models';

@Injectable({ providedIn: 'root' })
export class FormLayoutConfigService {
  private readonly api = inject(ApiService);
  private readonly prefsTimers = new Map<string, ReturnType<typeof setTimeout>>();

  /** Resolved tabs/layoutMode for a registered form. Fail-soft to null. */
  effective(formKey: string): Observable<EffectiveFormLayout | null> {
    const key = encodeURIComponent(formKey);
    return this.api.get<EffectiveFormLayout>(`/api/config/form-layouts/effective/${key}`).pipe(
      catchError(() => of(null)),
    );
  }

  listForms(module?: string | null): Observable<FormLayoutSummary[]> {
    const q = module ? `?module=${encodeURIComponent(module)}` : '';
    return this.api.get<FormLayoutSummary[]>(`/api/config/form-layouts/forms${q}`).pipe(
      catchError(() => of([])),
    );
  }

  schoolConfig(formKey: string, query: FormLayoutConfigQuery = {}): Observable<EffectiveFormLayout> {
    const key = encodeURIComponent(formKey);
    return this.api.get<EffectiveFormLayout>(
      `/api/config/form-layouts/config/${key}${this.qs(query)}`,
    );
  }

  saveSchoolConfig(
    formKey: string,
    body: SchoolFormLayoutSaveRequest,
    query: FormLayoutConfigQuery = {},
  ): Observable<EffectiveFormLayout> {
    const key = encodeURIComponent(formKey);
    return this.api.put<EffectiveFormLayout>(
      `/api/config/form-layouts/config/${key}${this.qs(query)}`,
      body,
    );
  }

  resetSchoolConfig(
    formKey: string,
    query: FormLayoutConfigQuery = {},
  ): Observable<EffectiveFormLayout> {
    const key = encodeURIComponent(formKey);
    return this.api.delete<EffectiveFormLayout>(
      `/api/config/form-layouts/config/${key}${this.qs(query)}`,
    );
  }

  saveUserConfig(
    formKey: string,
    body: SchoolFormLayoutSaveRequest,
  ): Observable<EffectiveFormLayout> {
    const key = encodeURIComponent(formKey);
    return this.api.put<EffectiveFormLayout>(`/api/config/form-layouts/config/${key}/me`, body);
  }

  resetUserConfig(formKey: string): Observable<EffectiveFormLayout> {
    const key = encodeURIComponent(formKey);
    return this.api.delete<EffectiveFormLayout>(`/api/config/form-layouts/config/${key}/me`);
  }

  /**
   * Debounced prefs-only PUT /me (last-active-tab / compact). Soft-fails; does not send tabs.
   */
  scheduleSaveUserPrefs(formKey: string, patch: FormLayoutUserPrefsPatch, delayMs = 400): void {
    if (!formKey) return;
    const prior = this.prefsTimers.get(formKey);
    if (prior) clearTimeout(prior);
    this.prefsTimers.set(
      formKey,
      setTimeout(() => {
        this.prefsTimers.delete(formKey);
        const body: SchoolFormLayoutSaveRequest = {};
        if (patch.lastActiveTabKey !== undefined) {
          body.lastActiveTabKey = patch.lastActiveTabKey;
        }
        if (patch.compact !== undefined) {
          body.compact = patch.compact;
        }
        this.saveUserConfig(formKey, body)
          .pipe(catchError(() => of(null)))
          .subscribe();
      }, delayMs),
    );
  }

  private qs(query: FormLayoutConfigQuery): string {
    const parts: string[] = [];
    if (query.scope) parts.push(`scope=${encodeURIComponent(query.scope)}`);
    if (query.branchId) parts.push(`branchId=${encodeURIComponent(query.branchId)}`);
    if (query.roleCode) parts.push(`roleCode=${encodeURIComponent(query.roleCode)}`);
    return parts.length ? `?${parts.join('&')}` : '';
  }
}
