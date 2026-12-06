import { Injectable, computed, signal } from '@angular/core';
import { catchError, of } from 'rxjs';
import { ApiService } from './api.service';
import { defaultPlural } from '../features/settings-centre/terminology-labels.util';

/** School-mode defaults when the terminology API is unreachable. */
export const TERMINOLOGY_DEFAULTS: Record<string, string> = {
  class: 'Class',
  section: 'Section',
  subject: 'Subject',
  rollNo: 'Roll No.',
  classTeacher: 'Class Teacher',
  parent: 'Parent/Guardian',
  term: 'Term',
  reportCard: 'Report Card',
  transferCertificate: 'Transfer Certificate',
  academicStructure: 'Academic Structure',
  staff: 'Staff',
  exams: 'Exams',
  student: 'Student',
  admissionNo: 'Admission No.',
};

export type TerminologyKey = keyof typeof TERMINOLOGY_DEFAULTS | string;

@Injectable({ providedIn: 'root' })
export class TerminologyService {
  private readonly singular = signal<Record<string, string>>({ ...TERMINOLOGY_DEFAULTS });
  private readonly plurals = signal<Record<string, string>>({});
  private readonly loaded = signal(false);

  readonly labels = computed(() => this.singular());
  readonly ready = computed(() => this.loaded());

  constructor(private readonly api: ApiService) {}

  /** Singular chrome label for a registry key (defaults if unset). */
  term(key: TerminologyKey): string {
    const labels = this.singular();
    const value = labels[key];
    if (value && value.trim()) {
      return value.trim();
    }
    return TERMINOLOGY_DEFAULTS[key] || String(key);
  }

  /** Plural chrome label; derived from singular when no override. */
  termPlural(key: TerminologyKey): string {
    const override = this.plurals()[key];
    if (override && override.trim()) {
      return override.trim();
    }
    return defaultPlural(this.term(key));
  }

  /** ``${term('class')} 7-A`` style applied label (D8). */
  classAppliedLabel(grade: string, section: string): string {
    if (!grade || !section) return '';
    return `${this.term('class')} ${grade}-${section}`;
  }

  load(): void {
    this.api
      .get<{
        labels?: Record<string, string>;
        plurals?: Record<string, string>;
        defaults?: Record<string, string>;
      }>('/api/config/institution/terminology?detail=true')
      .pipe(catchError(() => of(null)))
      .subscribe((detail) => {
        if (!detail) {
          this.singular.set({ ...TERMINOLOGY_DEFAULTS });
          this.plurals.set({});
          this.loaded.set(true);
          return;
        }
        const next = { ...TERMINOLOGY_DEFAULTS, ...(detail.defaults || {}), ...(detail.labels || {}) };
        this.singular.set(next);
        this.plurals.set({ ...(detail.plurals || {}) });
        this.loaded.set(true);
      });
  }

  /** Call after Settings save/reset so open desks pick up new nouns. */
  reload(): void {
    this.load();
  }
}
