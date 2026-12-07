import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import {
  EffectiveFormLayout,
  FormLayoutSummary,
  SchoolFormLayoutSaveRequest,
} from './form-layout-config.models';

@Injectable({ providedIn: 'root' })
export class FormLayoutConfigService {
  private readonly api = inject(ApiService);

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

  schoolConfig(formKey: string): Observable<EffectiveFormLayout> {
    const key = encodeURIComponent(formKey);
    return this.api.get<EffectiveFormLayout>(
      `/api/config/form-layouts/config/${key}?scope=SCHOOL`,
    );
  }

  saveSchoolConfig(
    formKey: string,
    body: SchoolFormLayoutSaveRequest,
  ): Observable<EffectiveFormLayout> {
    const key = encodeURIComponent(formKey);
    return this.api.put<EffectiveFormLayout>(
      `/api/config/form-layouts/config/${key}?scope=SCHOOL`,
      body,
    );
  }

  resetSchoolConfig(formKey: string): Observable<EffectiveFormLayout> {
    const key = encodeURIComponent(formKey);
    return this.api.delete<EffectiveFormLayout>(
      `/api/config/form-layouts/config/${key}?scope=SCHOOL`,
    );
  }
}
