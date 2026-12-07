import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { canManageStudents } from '../../core/student-access.util';
import {
  SfEmptyStateComponent,
  SfErrorBannerComponent,
  SfPageHeaderComponent,
  SfSkeletonComponent,
  mapHttpError,
  type SfHttpErrorView,
} from '../../shared/ui';
import { StudentsWorkspaceComponent } from './students-workspace.component';
import {
  WELLNESS_SEVERITIES,
  WELLNESS_STATUSES,
  WellnessRecord,
  WellnessStudent,
  WellnessSummary,
  categoryClass,
  draftValid,
  formatOccurredAt,
  recordTypeLabel,
  recordTypesFor,
  statusClass,
  toDateInputValue,
} from './wellness.util';

type WellnessDesk = {
  featureEnabled?: boolean;
  canManage?: boolean;
  categories?: string[];
  statuses?: string[];
  severities?: string[];
  recordTypes?: Record<string, string[]>;
  filters?: {
    category?: string;
    status?: string;
    studentId?: string;
    q?: string;
  };
  summary?: WellnessSummary;
  records?: WellnessRecord[];
  emptyHint?: string;
};

@Component({
  selector: 'sf-wellness',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    StudentsWorkspaceComponent,
    SfPageHeaderComponent,
    SfSkeletonComponent,
    SfErrorBannerComponent,
    SfEmptyStateComponent,
  ],
  templateUrl: './wellness.component.html',
  styleUrls: ['../../shared/admin-page.scss', './wellness.component.scss'],
})
export class WellnessComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** Shell Module › Slot crumbs come from sf-students-workspace (PRE-STU). */
  readonly breadcrumbs: { label: string; link?: string }[] = [];

  readonly statuses = WELLNESS_STATUSES;
  readonly severities = WELLNESS_SEVERITIES;
  readonly statusClass = statusClass;
  readonly categoryClass = categoryClass;
  readonly recordTypeLabel = recordTypeLabel;
  readonly formatOccurredAt = formatOccurredAt;
  readonly recordTypesFor = recordTypesFor;

  loading = signal(true);
  busy = signal(false);
  error = signal<SfHttpErrorView | null>(null);
  statusMsg = signal('');

  canManage = false;
  records: WellnessRecord[] = [];
  summary: WellnessSummary | null = null;
  emptyHint = '';

  filterCategory = '';
  filterStatus = '';
  filterQ = '';

  studentQuery = '';
  studentHits: WellnessStudent[] = [];
  selectedStudent: WellnessStudent | null = null;

  draftCategory: 'HEALTH' | 'DISCIPLINE' = 'HEALTH';
  draftRecordType = 'INFIRMARY_VISIT';
  draftSeverity = 'LOW';
  draftStatus = 'OPEN';
  draftTitle = '';
  draftNotes = '';
  draftOccurredAt = toDateInputValue(null);

  editingId: string | null = null;
  editStatus = 'OPEN';
  editNotes = '';
  editTitle = '';

  ngOnInit(): void {
    this.canManage = canManageStudents(this.auth.getRole(), this.auth.getPermissions());
    const params = this.route.snapshot.queryParamMap;
    this.filterCategory = params.get('category') || '';
    this.filterStatus = params.get('status') || '';
    this.filterQ = params.get('q') || '';
    this.reload();
  }

  reload(): void {
    this.loading.set(true);
    this.error.set(null);
    const qs = new URLSearchParams();
    if (this.filterCategory) qs.set('category', this.filterCategory);
    if (this.filterStatus) qs.set('status', this.filterStatus);
    if (this.filterQ.trim()) qs.set('q', this.filterQ.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    this.api.get<WellnessDesk>(`/api/student/wellness/desk${suffix}`).subscribe({
      next: (desk) => {
        this.canManage = Boolean(desk.canManage) || this.canManage;
        this.records = desk.records || [];
        this.summary = desk.summary || null;
        this.emptyHint = desk.emptyHint || '';
        this.loading.set(false);
        this.syncQuery();
      },
      error: (err) => {
        this.error.set(mapHttpError(err));
        this.loading.set(false);
      },
    });
  }

  applyFilters(): void {
    this.reload();
  }

  clearFilters(): void {
    this.filterCategory = '';
    this.filterStatus = '';
    this.filterQ = '';
    this.reload();
  }

  onCategoryChange(): void {
    const types = recordTypesFor(this.draftCategory);
    if (!types.some((row) => row.value === this.draftRecordType)) {
      this.draftRecordType = types[0]?.value || '';
    }
  }

  searchStudents(): void {
    const q = this.studentQuery.trim();
    if (q.length < 2) {
      this.studentHits = [];
      return;
    }
    this.api
      .get<WellnessStudent[]>(`/api/student/wellness/students?q=${encodeURIComponent(q)}`)
      .subscribe({
        next: (rows) => {
          this.studentHits = rows || [];
        },
        error: (err) => this.error.set(mapHttpError(err)),
      });
  }

  pickStudent(student: WellnessStudent): void {
    this.selectedStudent = student;
    this.studentQuery = student.fullName || student.admissionNo || '';
    this.studentHits = [];
  }

  clearStudent(): void {
    this.selectedStudent = null;
    this.studentQuery = '';
    this.studentHits = [];
  }

  createRecord(): void {
    if (!this.canManage || this.busy()) return;
    const draft = {
      studentId: this.selectedStudent?.id || '',
      category: this.draftCategory,
      recordType: this.draftRecordType,
      title: this.draftTitle,
    };
    if (!draftValid(draft)) {
      this.statusMsg.set('Student, category, type, and title are required.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.statusMsg.set('');
    this.api
      .post<WellnessRecord>('/api/student/wellness/records', {
        studentId: draft.studentId,
        category: this.draftCategory,
        recordType: this.draftRecordType,
        severity: this.draftSeverity || null,
        status: this.draftStatus,
        title: this.draftTitle.trim(),
        notes: this.draftNotes.trim(),
        occurredAt: this.draftOccurredAt || undefined,
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.statusMsg.set('Record saved.');
          this.draftTitle = '';
          this.draftNotes = '';
          this.draftOccurredAt = toDateInputValue(null);
          this.reload();
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(mapHttpError(err));
        },
      });
  }

  startEdit(row: WellnessRecord): void {
    this.editingId = row.id || null;
    this.editStatus = (row.status as string) || 'OPEN';
    this.editTitle = row.title || '';
    this.editNotes = row.notes || '';
  }

  cancelEdit(): void {
    this.editingId = null;
  }

  saveEdit(row: WellnessRecord): void {
    if (!this.canManage || !row.id || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api
      .put<WellnessRecord>(`/api/student/wellness/records/${encodeURIComponent(row.id)}`, {
        status: this.editStatus,
        title: this.editTitle.trim(),
        notes: this.editNotes.trim(),
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.editingId = null;
          this.statusMsg.set('Record updated.');
          this.reload();
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(mapHttpError(err));
        },
      });
  }

  private syncQuery(): void {
    const queryParams: Record<string, string | null> = {
      category: this.filterCategory || null,
      status: this.filterStatus || null,
      q: this.filterQ.trim() || null,
    };
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
