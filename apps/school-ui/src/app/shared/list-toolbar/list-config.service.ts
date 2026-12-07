import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { EffectiveListConfig } from './list-config.models';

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
}
