import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import {
  EffectiveListConfig,
  ListPageSummary,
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

  schoolConfig(pageKey: string): Observable<EffectiveListConfig> {
    const key = encodeURIComponent(pageKey);
    return this.api.get<EffectiveListConfig>(`/api/config/lists/config/${key}`);
  }

  saveSchoolConfig(pageKey: string, body: SchoolListConfigSaveRequest): Observable<EffectiveListConfig> {
    const key = encodeURIComponent(pageKey);
    return this.api.put<EffectiveListConfig>(`/api/config/lists/config/${key}`, body);
  }

  resetSchoolConfig(pageKey: string): Observable<EffectiveListConfig> {
    const key = encodeURIComponent(pageKey);
    return this.api.delete<EffectiveListConfig>(`/api/config/lists/config/${key}`);
  }
}
