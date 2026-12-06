import { Component, OnInit, inject } from '@angular/core';
import { DialogService } from '../../shared/ui/dialog.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from '../../core/api.service';
import { TerminologyService } from '../../core/terminology.service';
import { activeClassesInOrder } from '../../shared/academic/academic-class-order';
import { TermPipe } from '../../shared/terminology/term.pipe';
import {
  SfEmptyStateComponent,
  SfSkeletonComponent,
} from '../../shared/ui/layout-primitives.component';
import {
  DATE_SHEET_SEED,
  DATE_SHEET_STATUSES,
  DateSheetStatus,
  ExamDateSheet,
} from './date-sheet.model';

interface SheetDraft {
  title: string;
  className: string;
  year: string;
  from: string;
  to: string;
  students: string;
  subjects: string;
  status: DateSheetStatus;
  subjectNames: string;
}

interface AcademicClass {
  id: string;
  name: string;
  sequenceNo?: number;
  status?: string;
}

interface AcademicSection {
  id: string;
  classId: string;
  name: string;
  studentLabel?: string;
  status?: string;
}

@Component({
  selector: 'sf-exam-date-sheet',
  standalone: true,
  imports: [CommonModule, FormsModule, TermPipe, SfEmptyStateComponent, SfSkeletonComponent],
  templateUrl: './date-sheet.component.html',
  styleUrl: './date-sheet.component.scss',
})
export class ExamDateSheetComponent implements OnInit {
  readonly statuses = DATE_SHEET_STATUSES;
  /** Placeholders while academic class catalog loads and the list is empty. */
  readonly skeletonSlots = [1, 2, 3];

  /** Section studentLabels from academic API (D9) — not DATE_SHEET_CLASSES. */
  classOptions: string[] = [];
  catalogLoading = true;
  catalogError = '';

  sheets: ExamDateSheet[] = DATE_SHEET_SEED.map((row) => ({
    ...row,
    subjectNames: [...row.subjectNames],
  }));

  query = '';
  className = '';
  from = '';
  to = '';
  status = '';
  applied = { query: '', className: '', from: '', to: '', status: '' };

  editorOpen = false;
  editingId: string | null = null;
  viewing: ExamDateSheet | null = null;
  draft: SheetDraft = this.emptyDraft();

  private readonly dialog = inject(DialogService);
  private readonly api = inject(ApiService);
  private readonly terminology = inject(TerminologyService);
  private readonly router = inject(Router);

  ngOnInit(): void {
    this.loadAcademicOptions();
  }

  get visible(): ExamDateSheet[] {
    const q = this.applied.query.trim().toLowerCase();
    return this.sheets.filter((sheet) => {
      if (q && !sheet.title.toLowerCase().includes(q)) return false;
      if (this.applied.className && sheet.className !== this.applied.className) return false;
      if (this.applied.status && sheet.status !== this.applied.status) return false;
      if (this.applied.from && sheet.to < this.applied.from) return false;
      if (this.applied.to && sheet.from > this.applied.to) return false;
      return true;
    });
  }

  search(): void {
    this.applied = {
      query: this.query,
      className: this.className,
      from: this.from,
      to: this.to,
      status: this.status,
    };
    this.viewing = null;
  }

  reset(): void {
    this.query = '';
    this.className = '';
    this.from = '';
    this.to = '';
    this.status = '';
    this.search();
  }

  goBack(): void {
    void this.router.navigate(['/admin/dashboard']);
  }

  openCreate(): void {
    this.editingId = null;
    this.viewing = null;
    this.draft = this.emptyDraft();
    this.editorOpen = true;
  }

  openEdit(sheet: ExamDateSheet): void {
    this.editingId = sheet.id;
    this.viewing = null;
    this.draft = {
      title: sheet.title,
      className: sheet.className,
      year: sheet.year,
      from: sheet.from,
      to: sheet.to,
      students: sheet.students == null ? '' : String(sheet.students),
      subjects: String(sheet.subjects),
      status: sheet.status,
      subjectNames: sheet.subjectNames.join(', '),
    };
    this.editorOpen = true;
  }

  cancelEditor(): void {
    this.editorOpen = false;
    this.editingId = null;
  }

  save(): void {
    const title = this.draft.title.trim();
    const names = this.draft.subjectNames
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean);
    const subjects = Number(this.draft.subjects) || names.length || 0;
    const studentsRaw = this.draft.students.trim();
    const next: ExamDateSheet = {
      id: this.editingId || `ds-${Date.now()}`,
      title: title || 'Untitled date sheet',
      className: this.draft.className || this.classOptions[0] || '',
      year: this.draft.year.trim() || '2026',
      from: this.draft.from || this.draft.to || '2026-01-01',
      to: this.draft.to || this.draft.from || '2026-01-01',
      students: studentsRaw === '' ? null : Number(studentsRaw),
      subjects,
      status: this.draft.status,
      subjectNames: names.length ? names : [this.terminology.term('subject')],
    };
    if (this.editingId) {
      this.sheets = this.sheets.map((sheet) => (sheet.id === this.editingId ? next : sheet));
    } else {
      this.sheets = [next, ...this.sheets];
    }
    this.cancelEditor();
  }

  view(sheet: ExamDateSheet): void {
    this.editorOpen = false;
    this.viewing = sheet;
  }

  closeView(): void {
    this.viewing = null;
  }

  print(sheet: ExamDateSheet): void {
    this.viewing = sheet;
    setTimeout(() => window.print(), 50);
  }

  async remove(sheet: ExamDateSheet): Promise<void> {
    if (
      !(await this.dialog.confirm(`Delete “${sheet.title}” for ${sheet.className}?`, {
        title: 'Delete date sheet',
        confirmLabel: 'Delete',
        tone: 'danger',
      }))
    )
      return;
    this.sheets = this.sheets.filter((row) => row.id !== sheet.id);
    if (this.viewing?.id === sheet.id) this.viewing = null;
  }

  studentLabel(sheet: ExamDateSheet): string {
    return sheet.students == null ? 'N/A' : String(sheet.students);
  }

  formatDay(iso: string): string {
    const date = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(date.getTime())) return iso;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  private loadAcademicOptions(): void {
    this.catalogLoading = true;
    this.catalogError = '';
    forkJoin({
      classes: this.api
        .get<{ items?: AcademicClass[] } | AcademicClass[]>('/api/academic/classes')
        .pipe(catchError(() => of([]))),
      sections: this.api
        .get<{ items?: AcademicSection[] } | AcademicSection[]>('/api/academic/sections')
        .pipe(catchError(() => of([]))),
    }).subscribe({
      next: ({ classes, sections }) => {
        const classRows = activeClassesInOrder(this.unwrapList<AcademicClass>(classes));
        const classById = new Map(classRows.map((row) => [row.id, row]));
        const sectionRows = this.unwrapList<AcademicSection>(sections).filter(
          (s) => String(s.status || 'ACTIVE').toUpperCase() !== 'INACTIVE',
        );
        const labels = new Set<string>();
        for (const section of sectionRows) {
          const studentLabel = String(section.studentLabel || '').trim();
          if (studentLabel) {
            labels.add(studentLabel);
            continue;
          }
          const parent = classById.get(section.classId);
          const name = String(section.name || '').trim();
          if (parent?.name && name) {
            labels.add(`${parent.name}-${name}`);
          } else if (parent?.name) {
            labels.add(parent.name);
          } else if (name) {
            labels.add(name);
          }
        }
        for (const row of classRows) {
          if (row.name?.trim()) labels.add(row.name.trim());
        }
        // Keep demo seed rows filterable until a list API replaces them.
        for (const sheet of this.sheets) {
          if (sheet.className?.trim()) labels.add(sheet.className.trim());
        }
        this.classOptions = [...labels].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        this.catalogLoading = false;
      },
      error: () => {
        this.catalogLoading = false;
        this.catalogError = 'Could not load academic classes for filters.';
        this.classOptions = [
          ...new Set(this.sheets.map((s) => s.className).filter(Boolean)),
        ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      },
    });
  }

  private unwrapList<T>(payload: { items?: T[] } | T[] | null | undefined): T[] {
    if (Array.isArray(payload)) return payload;
    if (payload && Array.isArray(payload.items)) return payload.items;
    return [];
  }

  private emptyDraft(): SheetDraft {
    return {
      title: '',
      className: this.classOptions[0] || '',
      year: '2026',
      from: '',
      to: '',
      students: '',
      subjects: '',
      status: 'Draft',
      subjectNames: '',
    };
  }
}
