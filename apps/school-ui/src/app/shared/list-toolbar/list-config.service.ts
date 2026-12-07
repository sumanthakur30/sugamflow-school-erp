import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import {
  EffectiveListConfig,
  ListConfigQuery,
  ListPageSummary,
  ListSavedView,
  ListSavedViewSaveRequest,
  SchoolListConfigSaveRequest,
} from './list-config.models';

@Injectable({ providedIn: 'root' })
export class ListConfigService {
  private readonly api = inject(ApiService);

  /** Resolved columns/sort/pageSize for a registered list page. Fail-soft to null. */
  effective(pageKey: string): Observable<EffectiveListConfig | null> {
    const key = encodeURIComponent(pageKey);
    return this.api.get<EffectiveListConfig>(`/api/config/lists/effective/${key}`).pipe(
      catchError(() => of(null)),
    );
  }

  listPages(module?: string | null): Observable<ListPageSummary[]> {
    const q = module ? `?module=${encodeURIComponent(module)}` : '';
    return this.api.get<ListPageSummary[]>(`/api/config/lists/pages${q}`).pipe(
      catchError(() => of([])),
    );
  }

  schoolConfig(pageKey: string, query: ListConfigQuery = {}): Observable<EffectiveListConfig> {
    const key = encodeURIComponent(pageKey);
    return this.api.get<EffectiveListConfig>(`/api/config/lists/config/${key}${this.qs(query)}`);
  }

  saveSchoolConfig(
    pageKey: string,
    body: SchoolListConfigSaveRequest,
    query: ListConfigQuery = {},
  ): Observable<EffectiveListConfig> {
    const key = encodeURIComponent(pageKey);
    return this.api.put<EffectiveListConfig>(`/api/config/lists/config/${key}${this.qs(query)}`, body);
  }

  resetSchoolConfig(pageKey: string, query: ListConfigQuery = {}): Observable<EffectiveListConfig> {
    const key = encodeURIComponent(pageKey);
    return this.api.delete<EffectiveListConfig>(`/api/config/lists/config/${key}${this.qs(query)}`);
  }

  /** Thin USER prefs — non-locked fields only. */
  saveUserConfig(
    pageKey: string,
    body: SchoolListConfigSaveRequest,
  ): Observable<EffectiveListConfig> {
    const key = encodeURIComponent(pageKey);
    return this.api.put<EffectiveListConfig>(`/api/config/lists/config/${key}/me`, body);
  }

  resetUserConfig(pageKey: string): Observable<EffectiveListConfig> {
    const key = encodeURIComponent(pageKey);
    return this.api.delete<EffectiveListConfig>(`/api/config/lists/config/${key}/me`);
  }

  listSavedViews(pageKey: string): Observable<ListSavedView[]> {
    const key = encodeURIComponent(pageKey);
    return this.api.get<ListSavedView[]>(`/api/config/lists/views/${key}`).pipe(
      catchError(() => of([])),
    );
  }

  createSavedView(
    pageKey: string,
    body: ListSavedViewSaveRequest,
  ): Observable<ListSavedView> {
    const key = encodeURIComponent(pageKey);
    return this.api.post<ListSavedView>(`/api/config/lists/views/${key}`, body);
  }

  updateSavedView(
    pageKey: string,
    viewId: number,
    body: ListSavedViewSaveRequest,
  ): Observable<ListSavedView> {
    const key = encodeURIComponent(pageKey);
    return this.api.put<ListSavedView>(`/api/config/lists/views/${key}/${viewId}`, body);
  }

  deleteSavedView(pageKey: string, viewId: number): Observable<{ deleted?: boolean }> {
    const key = encodeURIComponent(pageKey);
    return this.api.delete<{ deleted?: boolean }>(`/api/config/lists/views/${key}/${viewId}`);
  }

  private qs(query: ListConfigQuery): string {
    const parts: string[] = [];
    if (query.scope) parts.push(`scope=${encodeURIComponent(query.scope)}`);
    if (query.branchId) parts.push(`branchId=${encodeURIComponent(query.branchId)}`);
    if (query.roleCode) parts.push(`roleCode=${encodeURIComponent(query.roleCode)}`);
    return parts.length ? `?${parts.join('&')}` : '';
  }
}
