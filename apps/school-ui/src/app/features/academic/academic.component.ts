import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { DialogService } from '../../shared/ui/dialog.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { canManageAcademicStructure } from '../../core/academic-access.util';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { TenantContextService } from '../../core/tenant-context.service';
import { ModuleBootstrapService } from '../../core/module-bootstrap.service';
import { TerminologyService } from '../../core/terminology.service';
import { TermPipe } from '../../shared/terminology/term.pipe';

@Component({
  selector: 'sf-academic',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TermPipe],
  templateUrl: './academic.component.html',
  styleUrls: ['../../shared/admin-page.scss', './academic.component.scss'],
})
export class AcademicComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly dialog = inject(DialogService);
  private readonly tenantContext = inject(TenantContextService);
  private readonly modules = inject(ModuleBootstrapService);
  private readonly terminology = inject(TerminologyService);
  private campusReadySub?: Subscription;

  loading = true;
  canManage = false;
  error = '';
  status = '';
  busy = false;

  /** CSM-1 desk tabs: Classes & Sections is primary; subjects/assignments + calendar secondary. */
  deskTab: 'classes' | 'subjects' | 'calendar' = 'classes';

  classesError = '';
  sectionsError = '';
  subjectsError = '';
  assignmentsError = '';

  readonly weekDays = [
    { key: 'MON', label: 'Mon' },
    { key: 'TUE', label: 'Tue' },
    { key: 'WED', label: 'Wed' },
    { key: 'THU', label: 'Thu' },
    { key: 'FRI', label: 'Fri' },
    { key: 'SAT', label: 'Sat' },
    { key: 'SUN', label: 'Sun' },
  ];
  workingDays: string[] = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
  holidays: Array<{ date: string; name: string }> = [];
  holidayDate = '';
  holidayName = '';
  calendarError = '';

  classes: any[] = [];
  /** Suggested ladder steps not yet persisted for this session. */
  missingLadder: Array<{ name: string; sequenceNo: number; ladderKey?: string }> = [];
  levelNoun: 'Grade' | 'Class' | 'Standard' = 'Class';
  /** Sections for the current class filter (table). */
  sections: any[] = [];
  /** All sections (assignment picker + labels). */
  allSections: any[] = [];
  subjects: any[] = [];
  assignments: any[] = [];

  selectedClassId: string | null = null;

  editingClassId: string | null = null;
  editingSectionId: string | null = null;
  editingSubjectId: string | null = null;

  classDraft = { name: '', code: '', sequenceNo: 0 };
  sectionDraft = {
    name: '',
    code: '',
    studentLabel: '',
    classTeacherUsername: '',
    room: '',
    capacity: null as number | null,
  };
  subjectDraft = { name: '', code: '', subjectType: 'CORE' };
  assignmentDraft = {
    sectionId: '',
    subjectId: '',
    teacherUsername: '',
    classTeacher: false,
  };

  ngOnInit(): void {
    this.campusReadySub = this.tenantContext.whenCampusReady().subscribe(() => this.reload());
  }

  ngOnDestroy(): void {
    this.campusReadySub?.unsubscribe();
  }

  reload(): void {
    this.loading = true;
    this.error = '';
    this.classesError = '';
    this.sectionsError = '';
    this.subjectsError = '';
    this.assignmentsError = '';
    const path = '/api/academic/bootstrap';
    const apply = (_boot: any) => {
      // CSM-3 / D6: mirror SchoolPermissions.canManageAcademicStructure (not MANAGE_ADMISSIONS).
      this.canManage = canManageAcademicStructure(this.auth.getRole(), this.auth.getPermissions());
      this.loadLists();
    };
    const peeked = this.modules.peek(path);
    if (peeked) {
      apply(peeked);
      return;
    }
    this.modules.load(path).subscribe({
      next: apply,
      error: (err) => {
        this.loading = false;
        this.error = ModuleBootstrapService.errorMessage(
          err,
          'Failed to load academic structure. Is academic-structure-service running?',
        );
      },
    });
  }

  private loadLists(): void {
    forkJoin({
      classes: this.api.get<any[]>('/api/academic/classes').pipe(
        catchError((err) => {
          this.classesError = err?.error?.message ?? 'Failed to load classes';
          return of([] as any[]);
        }),
      ),
      catalog: this.api.get<any[]>('/api/academic/class-catalog').pipe(catchError(() => of([] as any[]))),
      subjects: this.api.get<any[]>('/api/academic/subjects').pipe(
        catchError((err) => {
          this.subjectsError = err?.error?.message ?? 'Failed to load subjects';
          return of([] as any[]);
        }),
      ),
      sections: this.api.get<any[]>('/api/academic/sections').pipe(
        catchError((err) => {
          this.sectionsError = err?.error?.message ?? 'Failed to load sections';
          return of([] as any[]);
        }),
      ),
      assignments: this.api.get<any[]>('/api/academic/assignments').pipe(
        catchError((err) => {
          this.assignmentsError = err?.error?.message ?? 'Failed to load assignments';
          return of([] as any[]);
        }),
      ),
      calendar: this.api.get<any>('/api/academic/calendar').pipe(
        catchError((err) => {
          this.calendarError = err?.error?.message ?? 'Failed to load the calendar';
          return of(null);
        }),
      ),
    }).subscribe({
      next: ({ classes, catalog, subjects, sections, assignments, calendar }) => {
        this.classes = classes ?? [];
        this.applyCatalog(catalog ?? []);
        this.subjects = subjects ?? [];
        this.allSections = sections ?? [];
        this.assignments = assignments ?? [];
        this.applyCalendar(calendar);
        if (!this.selectedClassId && this.classes.length) {
          this.selectedClassId = String(this.classes[0].id);
        } else if (
          this.selectedClassId &&
          !this.classes.some((row) => String(row.id) === String(this.selectedClassId))
        ) {
          this.selectedClassId = this.classes.length ? String(this.classes[0].id) : null;
        }
        this.applySectionFilter();
        this.loading = false;
        this.error = [
          this.classesError,
          this.sectionsError,
          this.subjectsError,
          this.assignmentsError,
        ]
          .filter(Boolean)
          .join(' · ');
      },
      error: () => {
        this.loading = false;
        this.error = 'Failed to load academic lists';
      },
    });
  }

  get missingLadderPreview(): string {
    const names = this.missingLadder.slice(0, 4).map((row) => row.name).filter(Boolean);
    if (!names.length) return '';
    return names.join(', ') + (this.missingLadder.length > 4 ? '…' : '');
  }

  private applyCatalog(catalog: any[]): void {
    this.missingLadder = (catalog || [])
      .filter((row) => row?.suggested)
      .map((row) => ({
        name: String(row.name || ''),
        sequenceNo: Number(row.sequenceNo) || 0,
        ladderKey: row.ladderKey ? String(row.ladderKey) : undefined,
      }));
    const numbered = (this.classes || [])
      .map((row) => String(row?.name || ''))
      .find((name) => /^(grade|class|std|standard)\s+\d{1,2}$/i.test(name.trim()));
    if (numbered) {
      const lower = numbered.trim().toLowerCase();
      if (lower.startsWith('grade')) this.levelNoun = 'Grade';
      else if (lower.startsWith('standard') || lower.startsWith('std')) this.levelNoun = 'Standard';
      else this.levelNoun = 'Class';
    } else if (this.missingLadder.length) {
      const sample = this.missingLadder.find((row) => /^(grade|class|standard)\s+\d/i.test(row.name));
      if (sample?.name.toLowerCase().startsWith('grade')) this.levelNoun = 'Grade';
      else if (sample?.name.toLowerCase().startsWith('standard')) this.levelNoun = 'Standard';
      else this.levelNoun = 'Class';
    } else {
      const noun = this.terminology.term('class');
      if (noun === 'Grade' || noun === 'Standard' || noun === 'Class') {
        this.levelNoun = noun;
      }
    }
  }

  private applySectionFilter(): void {
    // Focused desk: sections grid is always per selected class (CSM-1).
    if (!this.selectedClassId) {
      this.sections = [];
      return;
    }
    this.sections = this.allSections.filter((s) => s.classId === this.selectedClassId);
  }

  setDeskTab(tab: 'classes' | 'subjects' | 'calendar'): void {
    this.deskTab = tab;
  }

  refreshSections(): void {
    this.sectionsError = '';
    this.api.get<any[]>('/api/academic/sections').subscribe({
      next: (items) => {
        this.allSections = items ?? [];
        this.applySectionFilter();
      },
      error: (err) => {
        this.sectionsError = err?.error?.message ?? 'Failed to load sections';
        this.error = this.sectionsError;
      },
    });
  }

  loadAssignments(): void {
    this.assignmentsError = '';
    this.api.get<any[]>('/api/academic/assignments').subscribe({
      next: (items) => (this.assignments = items ?? []),
      error: (err) => {
        this.assignmentsError = err?.error?.message ?? 'Failed to load assignments';
        this.error = this.assignmentsError;
      },
    });
  }

  selectClass(id: string | null): void {
    this.selectedClassId = id;
    this.editingSectionId = null;
    this.applySectionFilter();
  }

  startEditClass(c: any): void {
    this.editingClassId = c.id;
    this.classDraft = {
      name: c.name || '',
      code: c.code || '',
      sequenceNo: Number(c.sequenceNo) || 0,
    };
  }

  cancelEditClass(): void {
    this.editingClassId = null;
    this.classDraft = { name: '', code: '', sequenceNo: 0 };
  }

  addStandardClasses(): void {
    if (!this.missingLadder.length) {
      this.status = 'Standard classes are already set up for this session.';
      return;
    }
    this.busy = true;
    this.error = '';
    this.status = '';
    this.api
      .post<{ createdCount?: number; levelNoun?: string }>('/api/academic/classes/ensure-ladder', {
        levelNoun: this.levelNoun,
      })
      .subscribe({
        next: (result) => {
          this.busy = false;
          const count = Number(result?.createdCount || 0);
          const noun = result?.levelNoun || this.levelNoun;
          this.status =
            count > 0
              ? `Added ${count} missing ${noun.toLowerCase()} level${count === 1 ? '' : 's'} for this session.`
              : 'Standard classes are already set up for this session.';
          this.reload();
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Could not add the standard classes.';
        },
      });
  }

  setClassStatus(row: any): void {
    const status = row?.status === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE';
    this.busy = true;
    this.api.put(`/api/academic/classes/${row.id}`, { status }).subscribe({
      next: () => {
        this.busy = false;
        this.status = status === 'INACTIVE' ? `${row.name} hidden from admission.` : `${row.name} is active.`;
        this.reload();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Could not update the class.';
      },
    });
  }

  /** Soft-deactivate / activate a section (parity with classes; pickers skip non-ACTIVE). */
  setSectionStatus(row: any): void {
    if (!row?.id) return;
    const status = row?.status === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE';
    this.busy = true;
    this.error = '';
    this.api.put(`/api/academic/sections/${row.id}`, { status }).subscribe({
      next: () => {
        this.busy = false;
        const label = row.studentLabel || row.name || 'Section';
        this.status =
          status === 'INACTIVE'
            ? `${label} hidden from admission and pickers.`
            : `${label} is active.`;
        this.refreshSections();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Could not update the section.';
      },
    });
  }

  saveClass(): void {
    if (!this.classDraft.name.trim()) {
      this.error = 'Class name is required';
      return;
    }
    this.busy = true;
    this.error = '';
    const body = {
      name: this.classDraft.name.trim(),
      code: this.classDraft.code.trim() || undefined,
      sequenceNo: this.classDraft.sequenceNo || 0,
    };
    const req = this.editingClassId
      ? this.api.put(`/api/academic/classes/${this.editingClassId}`, body)
      : this.api.post('/api/academic/classes', body);
    req.subscribe({
      next: () => {
        this.busy = false;
        this.status = this.editingClassId
          ? `Class ${this.classDraft.name} updated`
          : `Class ${this.classDraft.name} created`;
        this.cancelEditClass();
        this.reload();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Save class failed';
      },
    });
  }

  async deleteClass(id: string): Promise<void> {
    if (
      !(await this.dialog.confirm('Delete this class? Sections must be removed first.', {
        title: 'Delete class',
        confirmLabel: 'Delete',
        tone: 'danger',
      }))
    )
      return;
    this.busy = true;
    this.api.delete(`/api/academic/classes/${id}`).subscribe({
      next: () => {
        this.busy = false;
        this.status = 'Class deleted';
        if (this.selectedClassId === id) this.selectedClassId = null;
        if (this.editingClassId === id) this.cancelEditClass();
        this.reload();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Delete class failed';
      },
    });
  }

  startEditSection(s: any): void {
    this.editingSectionId = s.id;
    this.selectedClassId = s.classId || this.selectedClassId;
    this.sectionDraft = {
      name: s.name || '',
      code: s.code || '',
      studentLabel: s.studentLabel || '',
      classTeacherUsername: s.classTeacherUsername || '',
      room: s.room || '',
      capacity: s.capacity ?? null,
    };
  }

  cancelEditSection(): void {
    this.editingSectionId = null;
    this.sectionDraft = {
      name: '',
      code: '',
      studentLabel: '',
      classTeacherUsername: '',
      room: '',
      capacity: null,
    };
  }

  saveSection(): void {
    if (!this.selectedClassId && !this.editingSectionId) {
      this.error = 'Select a class first';
      return;
    }
    if (!this.sectionDraft.name.trim()) {
      this.error = 'Section name is required';
      return;
    }
    this.busy = true;
    this.error = '';
    const classId =
      this.editingSectionId
        ? this.allSections.find((x) => x.id === this.editingSectionId)?.classId || this.selectedClassId
        : this.selectedClassId;
    const label =
      this.sectionDraft.studentLabel.trim() ||
      `${this.className(classId)}-${this.sectionDraft.name.trim()}`;
    const body = {
      classId,
      name: this.sectionDraft.name.trim(),
      code: this.sectionDraft.code.trim() || undefined,
      studentLabel: label,
      classTeacherUsername: this.sectionDraft.classTeacherUsername.trim() || undefined,
      room: this.sectionDraft.room.trim() || undefined,
      capacity: this.sectionDraft.capacity,
    };
    const req = this.editingSectionId
      ? this.api.put(`/api/academic/sections/${this.editingSectionId}`, body)
      : this.api.post('/api/academic/sections', body);
    req.subscribe({
      next: () => {
        this.busy = false;
        this.status = this.editingSectionId
          ? `Section ${this.sectionDraft.name} updated`
          : `Section ${this.sectionDraft.name} created · studentLabel=${label}`;
        this.cancelEditSection();
        this.refreshSections();
        this.loadAssignments();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Save section failed';
      },
    });
  }

  async deleteSection(id: string): Promise<void> {
    if (
      !(await this.dialog.confirm('Delete this section and its teaching assignments?', {
        title: 'Delete section',
        confirmLabel: 'Delete',
        tone: 'danger',
      }))
    )
      return;
    this.busy = true;
    this.api.delete(`/api/academic/sections/${id}`).subscribe({
      next: () => {
        this.busy = false;
        this.status = 'Section deleted';
        if (this.editingSectionId === id) this.cancelEditSection();
        this.refreshSections();
        this.loadAssignments();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Delete section failed';
      },
    });
  }

  startEditSubject(s: any): void {
    this.editingSubjectId = s.id;
    this.subjectDraft = {
      name: s.name || '',
      code: s.code || '',
      subjectType: s.subjectType || 'CORE',
    };
  }

  cancelEditSubject(): void {
    this.editingSubjectId = null;
    this.subjectDraft = { name: '', code: '', subjectType: 'CORE' };
  }

  saveSubject(): void {
    if (!this.subjectDraft.name.trim()) {
      this.error = 'Subject name is required';
      return;
    }
    this.busy = true;
    this.error = '';
    const body = {
      name: this.subjectDraft.name.trim(),
      code: this.subjectDraft.code.trim() || undefined,
      subjectType: this.subjectDraft.subjectType || 'CORE',
    };
    const req = this.editingSubjectId
      ? this.api.put(`/api/academic/subjects/${this.editingSubjectId}`, body)
      : this.api.post('/api/academic/subjects', body);
    req.subscribe({
      next: () => {
        this.busy = false;
        this.status = this.editingSubjectId
          ? `Subject ${this.subjectDraft.name} updated`
          : `Subject ${this.subjectDraft.name} created`;
        this.cancelEditSubject();
        this.reload();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Save subject failed';
      },
    });
  }

  async deleteSubject(id: string): Promise<void> {
    if (
      !(await this.dialog.confirm('Delete this subject?', {
        title: 'Delete subject',
        confirmLabel: 'Delete',
        tone: 'danger',
      }))
    )
      return;
    this.busy = true;
    this.api.delete(`/api/academic/subjects/${id}`).subscribe({
      next: () => {
        this.busy = false;
        this.status = 'Subject deleted';
        if (this.editingSubjectId === id) this.cancelEditSubject();
        this.reload();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Delete subject failed';
      },
    });
  }

  createAssignment(): void {
    if (!this.assignmentDraft.sectionId || !this.assignmentDraft.teacherUsername.trim()) {
      this.error = 'Section and teacher username are required';
      return;
    }
    this.busy = true;
    this.error = '';
    this.api
      .post('/api/academic/assignments', {
        sectionId: this.assignmentDraft.sectionId,
        subjectId: this.assignmentDraft.subjectId || undefined,
        teacherUsername: this.assignmentDraft.teacherUsername.trim(),
        classTeacher: !!this.assignmentDraft.classTeacher,
      })
      .subscribe({
        next: () => {
          this.busy = false;
          this.status = 'Teaching assignment created';
          this.assignmentDraft = {
            sectionId: '',
            subjectId: '',
            teacherUsername: '',
            classTeacher: false,
          };
          this.loadAssignments();
          this.refreshSections();
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Create assignment failed';
        },
      });
  }

  async deleteAssignment(id: string): Promise<void> {
    if (
      !(await this.dialog.confirm('Remove this teaching assignment?', {
        title: 'Remove assignment',
        confirmLabel: 'Remove',
        tone: 'danger',
      }))
    )
      return;
    this.busy = true;
    this.api.delete(`/api/academic/assignments/${id}`).subscribe({
      next: () => {
        this.busy = false;
        this.status = 'Assignment removed';
        this.loadAssignments();
        this.refreshSections();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Delete assignment failed';
      },
    });
  }

  toggleWorkingDay(day: string): void {
    if (!this.canManage) return;
    if (this.workingDays.includes(day)) {
      this.workingDays = this.workingDays.filter((item) => item !== day);
    } else {
      this.workingDays = [...this.workingDays, day];
    }
  }

  addHoliday(): void {
    const date = this.holidayDate.trim();
    const name = this.holidayName.trim();
    if (!date || !name) {
      this.calendarError = 'Holiday date and name are required';
      return;
    }
    if (this.holidays.some((row) => row.date === date)) {
      this.calendarError = 'That date is already a holiday';
      return;
    }
    this.holidays = [...this.holidays, { date, name }].sort((a, b) => a.date.localeCompare(b.date));
    this.holidayDate = '';
    this.holidayName = '';
    this.calendarError = '';
  }

  removeHoliday(date: string): void {
    this.holidays = this.holidays.filter((row) => row.date !== date);
  }

  saveCalendar(): void {
    if (!this.workingDays.length) {
      this.calendarError = 'Choose at least one working day';
      return;
    }
    this.busy = true;
    this.calendarError = '';
    this.api
      .put<any>('/api/academic/calendar', {
        workingDays: this.workingDays,
        holidays: this.holidays,
      })
      .subscribe({
        next: (calendar) => {
          this.busy = false;
          this.applyCalendar(calendar);
          this.status = 'Working days and holidays saved';
        },
        error: (err) => {
          this.busy = false;
          this.calendarError = err?.error?.message ?? 'Could not save the calendar';
        },
      });
  }

  private applyCalendar(calendar: any): void {
    if (!calendar) return;
    const days = Array.isArray(calendar.workingDays) ? calendar.workingDays : [];
    this.workingDays = days.map((day: unknown) => String(day));
    this.holidays = Array.isArray(calendar.holidays)
      ? calendar.holidays.map((row: any) => ({
          date: String(row.date || ''),
          name: String(row.name || ''),
        }))
      : [];
  }

  className(id: string | null | undefined): string {
    if (!id) return '';
    return this.classes.find((c) => c.id === id)?.name ?? '';
  }

  sectionLabel(id: string): string {
    const s = this.allSections.find((x) => x.id === id) || this.sections.find((x) => x.id === id);
    return s ? s.studentLabel || s.name : id;
  }

  subjectName(id: string | null): string {
    if (!id) return '—';
    return this.subjects.find((s) => s.id === id)?.name ?? id;
  }

  suggestedLabel(): string {
    if (!this.selectedClassId || !this.sectionDraft.name.trim()) return '';
    return `${this.className(this.selectedClassId)}-${this.sectionDraft.name.trim()}`;
  }
}
