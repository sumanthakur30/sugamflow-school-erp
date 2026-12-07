import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from '../../core/api.service';
import {
  headerSortIndicator,
  nextHeaderSort,
  pageMeta,
  sortRows,
} from '../../shared/list-toolbar/list-controls';
import {
  SfErrorBannerComponent,
  mapHttpError,
  type SfHttpErrorView,
} from '../../shared/ui';
import {
  AssignmentFilter,
  HomeworkRow,
  HomeworkSubmission,
  daysUntil,
  isDueSoon,
  isOverdue,
  matchHomework,
  normalizedStatus,
  statusClass,
  statusLabel,
  submissionStatusLabel,
} from './lms.util';
import { AcademicsWorkspaceComponent } from '../academic/academics-workspace.component';

type LmsView = 'assignments' | 'publish' | 'settings';

interface AcademicClass {
  id: string;
  name?: string;
}

interface AcademicSection {
  id: string;
  classId?: string;
  name?: string;
  studentLabel?: string;
}

interface AcademicSubject {
  id: string;
  name?: string;
  code?: string;
}

@Component({
  selector: 'sf-lms',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SfErrorBannerComponent, AcademicsWorkspaceComponent],
  templateUrl: './lms.component.html',
  styleUrls: [
    '../../shared/admin-page.scss',
    '../../shared/list-toolbar/list-toolbar.component.scss',
    './lms.component.scss',
  ],
})
export class LmsComponent implements OnInit {
  private readonly api = inject(ApiService);

  loading = true;
  saving = false;
  grading = false;
  error: SfHttpErrorView | null = null;
  message = '';
  academicWarning = '';
  settings: Record<string, unknown> = {};
  classes: AcademicClass[] = [];
  sections: AcademicSection[] = [];
  subjects: AcademicSubject[] = [];
  items: HomeworkRow[] = [];

  view: LmsView = 'assignments';
  formSubmitted = false;
  form = this.emptyForm();
  publishAs: 'PUBLISHED' | 'DRAFT' = 'PUBLISHED';

  q = '';
  sectionFilter = '';
  subjectFilter = '';
  statusFilter: AssignmentFilter = '';
  sortBy = 'createdAt';
  sortDir: 'ASC' | 'DESC' = 'DESC';
  pageIndex = 0;
  pageSize = 25;

  selectedId = '';
  selectedTitle = '';
  submissions: HomeworkSubmission[] = [];
  submissionsLoading = false;

  readonly statusClass = statusClass;
  readonly statusLabel = statusLabel;
  readonly submissionStatusLabel = submissionStatusLabel;
  readonly assignmentStatus = normalizedStatus;

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.loading = true;
    this.error = null;
    this.academicWarning = '';

    forkJoin({
      config: this.api.get<{ settings?: Record<string, unknown> }>('/api/config/modules/lms').pipe(
        catchError((err) => {
          this.academicWarning =
            err?.error?.message ?? 'LMS settings are unavailable; homework remains accessible.';
          return of(null);
        }),
      ),
      classes: this.api.get<AcademicClass[]>('/api/academic/classes').pipe(
        catchError(() => {
          this.academicWarning = 'Some academic choices could not be loaded. Try refreshing.';
          return of([]);
        }),
      ),
      sections: this.api.get<AcademicSection[]>('/api/academic/sections').pipe(
        catchError(() => {
          this.academicWarning = 'Some academic choices could not be loaded. Try refreshing.';
          return of([]);
        }),
      ),
      subjects: this.api.get<AcademicSubject[]>('/api/academic/subjects').pipe(
        catchError(() => {
          this.academicWarning = 'Some academic choices could not be loaded. Try refreshing.';
          return of([]);
        }),
      ),
      homework: this.api.get<HomeworkRow[]>('/api/exam/homework').pipe(
        catchError((err) => {
          this.error = mapHttpError(err, 'Failed to load assignments');
          return of([] as HomeworkRow[]);
        }),
      ),
    }).subscribe({
      next: ({ config, classes, sections, subjects, homework }) => {
        this.settings = config?.settings || {};
        this.classes = classes ?? [];
        this.sections = sections ?? [];
        this.subjects = subjects ?? [];
        this.items = Array.isArray(homework) ? homework : [];
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.error = mapHttpError(err, 'Failed to load assignments');
      },
    });
  }

  loadHomework(showLoading = false): void {
    if (showLoading) this.loading = true;
    this.api.get<HomeworkRow[]>('/api/exam/homework').subscribe({
      next: (rows) => {
        this.items = rows ?? [];
        this.loading = false;
        if (this.selectedId && !this.items.some((item) => item.id === this.selectedId)) {
          this.clearSelection();
        }
      },
      error: (err) => {
        this.loading = false;
        this.error = mapHttpError(err, 'Failed to load assignments');
      },
    });
  }

  selectView(view: LmsView): void {
    this.view = view;
    this.error = null;
  }

  openSummary(filter: AssignmentFilter): void {
    this.view = 'assignments';
    this.statusFilter = filter;
    this.pageIndex = 0;
    this.error = null;
  }

  get homeworkEnabled(): boolean {
    return this.settings['homeworkEnabled'] !== false;
  }

  get publishedCount(): number {
    return this.items.filter((item) => normalizedStatus(item) === 'PUBLISHED').length;
  }

  get dueSoonCount(): number {
    return this.items.filter((item) => isDueSoon(item)).length;
  }

  get overdueCount(): number {
    return this.items.filter((item) => isOverdue(item)).length;
  }

  get draftCount(): number {
    return this.items.filter((item) => normalizedStatus(item) === 'DRAFT').length;
  }

  get minDueDate(): string {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }

  get formValid(): boolean {
    return (
      !!this.form.title.trim() &&
      !!this.form.sectionId &&
      !!this.form.subjectId &&
      !!this.form.dueDate &&
      !this.isPastDate(this.form.dueDate)
    );
  }

  create(): void {
    this.formSubmitted = true;
    this.error = null;
    this.message = '';
    if (!this.formValid) {
      this.error = {
        message: 'Complete the required fields and choose a due date that is not in the past.',
      };
      return;
    }

    const section = this.sections.find((item) => item.id === this.form.sectionId);
    const subject = this.subjects.find((item) => item.id === this.form.subjectId);
    if (!section || !subject) {
      this.error = {
        message: 'The selected section or subject is no longer available. Refresh and try again.',
      };
      return;
    }

    this.saving = true;
    this.api
      .post<HomeworkRow>('/api/exam/homework', {
        title: this.form.title.trim(),
        description: this.form.description.trim() || null,
        subjectKey: subject.code?.trim() || subject.name?.trim() || 'general',
        sectionId: section.id,
        classSection: this.sectionLabel(section),
        dueDate: this.form.dueDate,
        status: this.publishAs,
      })
      .subscribe({
        next: () => {
          this.saving = false;
          this.formSubmitted = false;
          const verb = this.publishAs === 'DRAFT' ? 'saved as draft' : 'published';
          this.message = `“${this.form.title.trim()}” was ${verb} successfully.`;
          this.form = this.emptyForm();
          this.publishAs = 'PUBLISHED';
          this.view = 'assignments';
          this.statusFilter = '';
          this.loadHomework();
        },
        error: (err) => {
          this.saving = false;
          this.error = mapHttpError(err, 'Homework could not be published');
        },
      });
  }

  openAssignment(item: HomeworkRow): void {
    this.selectedId = item.id;
    this.selectedTitle = item.title || 'Untitled assignment';
    this.submissions = [];
    this.submissionsLoading = true;
    this.error = null;
    this.api.get<HomeworkSubmission[]>(`/api/exam/homework/${item.id}/submissions`).subscribe({
      next: (rows) => {
        this.submissions = (rows ?? []).map((row) => ({
          ...row,
          _marks: row.gradedMarks ?? '',
          _feedback: row.feedback ?? '',
        }));
        this.submissionsLoading = false;
      },
      error: (err) => {
        this.submissionsLoading = false;
        this.error = mapHttpError(err, 'Failed to load submissions');
      },
    });
  }

  clearSelection(): void {
    this.selectedId = '';
    this.selectedTitle = '';
    this.submissions = [];
  }

  setStatus(item: HomeworkRow, status: 'PUBLISHED' | 'DRAFT' | 'CLOSED'): void {
    this.error = null;
    this.saving = true;
    this.api.post<HomeworkRow>(`/api/exam/homework/${item.id}/status`, { status }).subscribe({
      next: () => {
        this.saving = false;
        this.message = `Assignment marked ${status.toLowerCase()}.`;
        this.loadHomework();
        if (this.selectedId === item.id) {
          this.openAssignment({ ...item, status });
        }
      },
      error: (err) => {
        this.saving = false;
        this.error = mapHttpError(err, 'Could not update assignment status');
      },
    });
  }

  grade(sub: HomeworkSubmission): void {
    this.error = null;
    this.grading = true;
    this.api
      .post<HomeworkSubmission>(`/api/exam/homework/submissions/${sub.id}/grade`, {
        marks: sub._marks === '' || sub._marks == null ? null : sub._marks,
        feedback: sub._feedback ?? '',
      })
      .subscribe({
        next: (updated) => {
          this.grading = false;
          sub.status = updated?.status || 'GRADED';
          sub.gradedMarks = updated?.gradedMarks ?? sub._marks;
          sub.feedback = updated?.feedback ?? sub._feedback;
          this.message = `Graded ${sub.studentName || sub.admissionNo || 'submission'}.`;
        },
        error: (err) => {
          this.grading = false;
          this.error = mapHttpError(err, 'Grading failed');
        },
      });
  }

  sectionLabel(sectionOrId: AcademicSection | string | null | undefined): string {
    const section =
      typeof sectionOrId === 'string'
        ? this.sections.find((item) => item.id === sectionOrId)
        : sectionOrId;
    if (!section) return 'Section unavailable';
    if (section.studentLabel?.trim()) return section.studentLabel.trim();
    const className = this.classes.find((item) => item.id === section.classId)?.name?.trim();
    return [className, section.name?.trim()].filter(Boolean).join(' · ') || 'Unnamed section';
  }

  assignmentSection(item: HomeworkRow): string {
    const section = item.sectionId
      ? this.sections.find((candidate) => candidate.id === item.sectionId)
      : undefined;
    return section ? this.sectionLabel(section) : item.classSection?.trim() || 'All sections';
  }

  subjectLabel(key: string | null | undefined): string {
    const value = String(key || '').trim();
    if (!value || value.toLowerCase() === 'general') return 'General';
    const subject = this.subjects.find(
      (item) =>
        item.id === value ||
        item.code?.toLowerCase() === value.toLowerCase() ||
        item.name?.toLowerCase() === value.toLowerCase(),
    );
    if (subject) return subject.name?.trim() || subject.code?.trim() || 'Subject';
    if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(value)) return 'Subject unavailable';
    return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  fmtDate(value?: string): string {
    if (!value) return 'No due date';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }

  dueHint(item: HomeworkRow): string {
    if (!item.dueAt) return 'No deadline';
    const days = daysUntil(item.dueAt);
    if (days < 0) return `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} overdue`;
    if (days === 0) return 'Due today';
    if (days === 1) return 'Due tomorrow';
    return `Due in ${days} days`;
  }

  sortAssignmentsBy(key: string): void {
    const next = nextHeaderSort(this.sortBy, this.sortDir, key);
    this.sortBy = next.sortBy;
    this.sortDir = next.sortDir;
    this.pageIndex = 0;
  }

  sortIcon(key: string): string {
    return headerSortIndicator(this.sortBy, this.sortDir, key);
  }

  private matchingAssignments(): HomeworkRow[] {
    return matchHomework(this.items, {
      q: this.q,
      sectionId: this.sectionFilter,
      subjectKey: this.subjectFilter,
      status: this.statusFilter,
      subjectLabel: (key) => this.subjectLabel(key),
      sectionLabel: (item) => this.assignmentSection(item),
    });
  }

  get filteredAssignments(): HomeworkRow[] {
    const rows = sortRows(this.matchingAssignments(), this.sortBy, this.sortDir, (row, key) => {
      if (key === 'section') return this.assignmentSection(row);
      if (key === 'subject') return this.subjectLabel(row.subjectKey);
      if (key === 'status') return statusLabel(row);
      return row[key as keyof HomeworkRow];
    });
    const start = this.pageIndex * this.pageSize;
    return rows.slice(start, start + this.pageSize);
  }

  get filteredTotal(): number {
    return this.matchingAssignments().length;
  }

  get pageLabel(): string {
    const meta = pageMeta(this.pageIndex, this.pageSize, this.filteredTotal);
    return meta.from ? `${meta.from}–${meta.to} of ${this.filteredTotal}` : '0 assignments';
  }

  get filtersActive(): boolean {
    return !!(this.q || this.sectionFilter || this.subjectFilter || this.statusFilter);
  }

  clearFilters(): void {
    this.q = '';
    this.sectionFilter = '';
    this.subjectFilter = '';
    this.statusFilter = '';
    this.sortBy = 'createdAt';
    this.sortDir = 'DESC';
    this.pageIndex = 0;
  }

  subjectOptionKey(subject: AcademicSubject): string {
    return subject.code?.trim() || subject.name?.trim() || subject.id;
  }

  private isPastDate(value: string): boolean {
    return !!value && value < this.minDueDate;
  }

  private emptyForm(): {
    title: string;
    description: string;
    subjectId: string;
    sectionId: string;
    dueDate: string;
  } {
    return { title: '', description: '', subjectId: '', sectionId: '', dueDate: '' };
  }
}
