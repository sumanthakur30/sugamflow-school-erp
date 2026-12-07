import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from '../../core/api.service';
import {
  SfErrorBannerComponent,
  SfPageHeaderComponent,
  mapHttpError,
  type SfHttpErrorView,
} from '../../shared/ui';
import {
  CLASSROOM_TABS,
  MEDIA_TYPES,
  ClassroomDraft,
  ClassroomItem,
  ClassroomResponse,
  ClassroomTab,
  draftValid,
  emptyClassroomDraft,
  emptyHintFor,
  filterClassroomItems,
  fmtDate,
  itemDetail,
  payloadText,
  statusClass,
  statusLabel,
  tabMeta,
} from './classroom.util';
import { AcademicsWorkspaceComponent } from '../academic/academics-workspace.component';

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
  selector: 'sf-classroom',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    SfPageHeaderComponent,
    SfErrorBannerComponent,
    AcademicsWorkspaceComponent,
  ],
  templateUrl: './classroom.component.html',
  styleUrls: ['../../shared/admin-page.scss', './classroom.component.scss'],
})
export class ClassroomComponent implements OnInit {
  private readonly api = inject(ApiService);

  /** Shell Module › Slot crumbs come from sf-academics-workspace (PRE-ACAD). */
  readonly breadcrumbs: { label: string; link?: string }[] = [];
  readonly tabs = CLASSROOM_TABS;
  readonly mediaTypes = MEDIA_TYPES;
  readonly statusClass = statusClass;
  readonly statusLabel = statusLabel;
  readonly itemDetail = itemDetail;
  readonly payloadText = payloadText;
  readonly fmtDate = fmtDate;

  tab: ClassroomTab = 'STUDY_MATERIAL';
  items: ClassroomItem[] = [];
  filtered: ClassroomItem[] = [];
  classes: AcademicClass[] = [];
  sections: AcademicSection[] = [];
  subjects: AcademicSubject[] = [];

  loading = true;
  saving = false;
  academicWarning = '';
  error: SfHttpErrorView | null = null;
  message = '';
  formSubmitted = false;

  q = '';
  statusFilter = '';
  draft: ClassroomDraft = emptyClassroomDraft();

  selectedId = '';
  responses: ClassroomResponse[] = [];
  responsesLoading = false;
  marksItemId = '';
  csv = '';
  paperTitle = '';
  paperBusy = false;

  ngOnInit(): void {
    this.bootstrap();
  }

  get tabHint(): string {
    return tabMeta(this.tab).hint;
  }

  get tabLabel(): string {
    return tabMeta(this.tab).label;
  }

  get emptyHint(): string {
    return emptyHintFor(this.tab);
  }

  get formValid(): boolean {
    return draftValid(this.tab, this.draft);
  }

  get showMediaFields(): boolean {
    return this.tab === 'STUDY_MATERIAL' || this.tab === 'GALLERY';
  }

  get showResponses(): boolean {
    return this.tab === 'QUIZ' || this.tab === 'OFFLINE_TEST';
  }

  select(tab: ClassroomTab): void {
    this.tab = tab;
    this.draft = emptyClassroomDraft();
    this.formSubmitted = false;
    this.message = '';
    this.selectedId = '';
    this.responses = [];
    this.marksItemId = '';
    this.csv = '';
    this.paperTitle = '';
    this.q = '';
    this.statusFilter = '';
    this.loadItems(true);
  }

  bootstrap(): void {
    this.loading = true;
    this.error = null;
    this.academicWarning = '';
    forkJoin({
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
      items: this.api.get<ClassroomItem[]>(`/api/exam/classroom/${this.tab}`).pipe(
        catchError((err) => {
          this.error = mapHttpError(err, 'Could not load classroom items');
          return of([] as ClassroomItem[]);
        }),
      ),
    }).subscribe({
      next: ({ classes, sections, subjects, items }) => {
        this.classes = classes ?? [];
        this.sections = sections ?? [];
        this.subjects = subjects ?? [];
        this.applyItems(items ?? []);
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.error = mapHttpError(err, 'Could not load classroom desk');
      },
    });
  }

  loadItems(showLoading = false): void {
    if (showLoading) this.loading = true;
    this.error = null;
    this.api.get<ClassroomItem[]>(`/api/exam/classroom/${this.tab}`).subscribe({
      next: (rows) => {
        this.applyItems(rows ?? []);
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.items = [];
        this.filtered = [];
        this.error = mapHttpError(err, 'Could not load classroom items');
      },
    });
  }

  applyFilters(): void {
    this.filtered = filterClassroomItems(this.items, {
      q: this.q,
      status: this.statusFilter,
    });
  }

  clearFilters(): void {
    this.q = '';
    this.statusFilter = '';
    this.applyFilters();
  }

  sectionLabel(sectionOrId: AcademicSection | string | null | undefined): string {
    const section =
      typeof sectionOrId === 'string'
        ? this.sections.find((item) => item.id === sectionOrId)
        : sectionOrId;
    if (!section) return '';
    if (section.studentLabel?.trim()) return section.studentLabel.trim();
    const className = this.classes.find((item) => item.id === section.classId)?.name?.trim();
    return [className, section.name?.trim()].filter(Boolean).join(' · ') || 'Unnamed section';
  }

  save(): void {
    this.formSubmitted = true;
    this.message = '';
    this.error = null;
    if (!this.formValid) {
      this.error = { message: 'Complete the required fields before saving.' };
      return;
    }

    this.saving = true;
    const payload: Record<string, string> = {};
    if (this.draft.subject.trim()) payload['subject'] = this.draft.subject.trim();
    if (this.draft.mediaType) payload['mediaType'] = this.draft.mediaType;
    if (this.draft.url.trim()) payload['url'] = this.draft.url.trim();
    if (this.draft.eventDate) payload['eventDate'] = this.draft.eventDate;
    if (this.draft.sectionId) {
      const label = this.sectionLabel(this.draft.sectionId);
      if (label) payload['classSection'] = label;
      payload['sectionId'] = this.draft.sectionId;
    }

    this.api
      .post<ClassroomItem>(`/api/exam/classroom/${this.tab}`, {
        title: this.draft.title.trim(),
        note: this.draft.note.trim() || null,
        status: this.draft.status,
        payload,
      })
      .subscribe({
        next: () => {
          this.saving = false;
          this.formSubmitted = false;
          this.message = `“${this.draft.title.trim()}” saved on ${tabMeta(this.tab).label}.`;
          this.draft = emptyClassroomDraft();
          this.loadItems();
        },
        error: (err) => {
          this.saving = false;
          this.error = mapHttpError(err, 'Save failed');
        },
      });
  }

  openItem(item: ClassroomItem): void {
    this.selectedId = item.id;
    this.marksItemId = item.id;
    this.responses = [];
    if (!this.showResponses) return;
    this.responsesLoading = true;
    this.api.get<ClassroomResponse[]>(`/api/exam/classroom/items/${item.id}/responses`).subscribe({
      next: (rows) => {
        this.responses = rows ?? [];
        this.responsesLoading = false;
      },
      error: (err) => {
        this.responsesLoading = false;
        this.error = mapHttpError(err, 'Could not load responses');
      },
    });
  }

  importMarks(): void {
    if (!this.marksItemId) {
      this.error = { message: 'Choose a test before importing marks.' };
      return;
    }
    if (!this.csv.trim()) {
      this.error = { message: 'Paste CSV rows (admission number, marks) before importing.' };
      return;
    }
    this.error = null;
    this.saving = true;
    this.api
      .post<{ saved?: number }>(`/api/exam/classroom/items/${this.marksItemId}/marks`, {
        csv: this.csv,
      })
      .subscribe({
        next: (result) => {
          this.saving = false;
          this.message = `Imported ${result?.saved ?? 0} mark rows.`;
          this.csv = '';
          if (this.selectedId === this.marksItemId) {
            this.openItem({ id: this.marksItemId });
          }
        },
        error: (err) => {
          this.saving = false;
          this.error = mapHttpError(err, 'Mark import failed');
        },
      });
  }

  buildPaper(): void {
    if (this.tab !== 'QUESTION') return;
    if (!this.items.length) {
      this.error = { message: 'Add question-bank items before generating a paper.' };
      return;
    }
    this.paperBusy = true;
    this.error = null;
    this.api
      .post<ClassroomItem>('/api/exam/classroom/paper-builder', {
        title: this.paperTitle.trim() || 'Question paper',
        note: `${this.items.length} questions from bank`,
        questionIds: this.items.map((item) => item.id),
      })
      .subscribe({
        next: (paper) => {
          this.paperBusy = false;
          this.message = `Quiz “${paper?.title || 'Question paper'}” created from the question bank.`;
          this.paperTitle = '';
          this.select('QUIZ');
        },
        error: (err) => {
          this.paperBusy = false;
          this.error = mapHttpError(err, 'Paper builder failed');
        },
      });
  }

  private applyItems(rows: ClassroomItem[]): void {
    this.items = rows;
    this.applyFilters();
    if (!this.marksItemId && this.items[0]) {
      this.marksItemId = this.items[0].id;
    }
    if (this.selectedId && !this.items.some((item) => item.id === this.selectedId)) {
      this.selectedId = '';
      this.responses = [];
    }
  }
}
