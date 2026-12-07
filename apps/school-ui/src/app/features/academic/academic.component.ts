import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { DialogService } from '../../shared/ui/dialog.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, Subscription, forkJoin, of, switchMap } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { canManageAcademicStructure } from '../../core/academic-access.util';
import { ApiService, PageResult } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { TenantContextService } from '../../core/tenant-context.service';
import { ModuleBootstrapService } from '../../core/module-bootstrap.service';
import { TerminologyService } from '../../core/terminology.service';
import { TermPipe } from '../../shared/terminology/term.pipe';
import {
  addFirstSectionCtaLabel,
  aggregateEnrollmentStats,
  classHardDeleteBlockReason,
  classHardDeleteConfirmMessage,
  classSectionSummary,
  classShowsDirectEnrollmentEmptyState,
  DeskEnrollmentStats,
  DeskStudentLabelRow,
  directEnrollmentCopy,
  directEnrollmentHeadline,
  sectionHardDeleteBlockReason,
  sectionHardDeleteConfirmMessage,
  sectionsForClass,
  sectionStudentSummary,
  smartCreateFirstSectionError,
  suggestedSectionLabel,
} from './academic-desk.util';
import {
  classStatusFeedback,
  nextAcademicStatus,
  sectionDisplayLabel,
  sectionStatusFeedback,
} from './academic-structure-status.util';
import { AcademicsWorkspaceComponent } from './academics-workspace.component';

@Component({
  selector: 'sf-academic',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TermPipe, AcademicsWorkspaceComponent],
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
  /** All sections (desk cards + assignment picker + labels). */
  allSections: any[] = [];
  subjects: any[] = [];
  assignments: any[] = [];

  /** CSR-1: which class cards are expanded. */
  private expandedClassIds = new Set<string>();

  /** CSR-3 / D5a: label-matched student counts from student directory. */
  enrollmentStats: DeskEnrollmentStats = { byClassId: {}, bySectionId: {} };
  statsError = '';

  selectedClassId: string | null = null;

  editingClassId: string | null = null;
  editingSectionId: string | null = null;
  editingSubjectId: string | null = null;

  /** Smart create / edit overlays on the Classes & Sections desk. */
  showClassForm = false;
  showSectionForm = false;
  /** When creating a class, optionally create the first section in the same flow. */
  addFirstSectionNow = false;

  classDraft = { name: '', code: '', sequenceNo: 0 };
  firstSectionDraft = { name: '', code: '', studentLabel: '' };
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
    this.statsError = '';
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
        this.syncExpandedClasses();
        this.loading = false;
        this.error = [
          this.classesError,
          this.sectionsError,
          this.subjectsError,
          this.assignmentsError,
        ]
          .filter(Boolean)
          .join(' · ');
        this.refreshEnrollmentStats();
      },
      error: () => {
        this.loading = false;
        this.error = 'Failed to load academic lists';
      },
    });
  }

  /** CSR-3: page ACTIVE directory rows and aggregate by classApplied/classSection/classGrade. */
  private refreshEnrollmentStats(): void {
    this.statsError = '';
    this.loadDirectoryStudentsForStats()
      .pipe(
        catchError(() => {
          this.statsError = 'Student counts unavailable';
          this.enrollmentStats = { byClassId: {}, bySectionId: {} };
          return of([] as DeskStudentLabelRow[]);
        }),
      )
      .subscribe((students: DeskStudentLabelRow[]) => {
        this.enrollmentStats = aggregateEnrollmentStats(this.classes, this.allSections, students);
      });
  }

  private loadDirectoryStudentsForStats(): Observable<DeskStudentLabelRow[]> {
    const pageSize = 200;
    const maxPages = 10;
    const loadPage = (
      page: number,
      acc: DeskStudentLabelRow[],
    ): Observable<DeskStudentLabelRow[]> =>
      this.api
        .getPage<DeskStudentLabelRow>('/api/student/directory/students', page, pageSize, {
          status: 'ACTIVE',
          includeDeleted: 'false',
        })
        .pipe(
          switchMap((result: PageResult<DeskStudentLabelRow>): Observable<DeskStudentLabelRow[]> => {
            const items = result.items ?? [];
            const merged = acc.concat(items);
            const more =
              page + 1 < maxPages &&
              items.length > 0 &&
              (result.hasNext === true ||
                (result.hasNext !== false &&
                  items.length >= pageSize &&
                  (result.totalElements == null || merged.length < Number(result.totalElements))));
            if (more) {
              return loadPage(page + 1, merged);
            }
            return of(merged);
          }),
        );
    return loadPage(0, []);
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

  /** Drop stale expand ids; expand the first class on first paint. */
  private syncExpandedClasses(): void {
    const valid = new Set(this.classes.map((row) => String(row.id)));
    for (const id of [...this.expandedClassIds]) {
      if (!valid.has(id)) this.expandedClassIds.delete(id);
    }
    if (!this.expandedClassIds.size && this.classes.length) {
      this.expandedClassIds.add(String(this.classes[0].id));
    }
  }

  setDeskTab(tab: 'classes' | 'subjects' | 'calendar'): void {
    this.deskTab = tab;
  }

  refreshSections(): void {
    this.sectionsError = '';
    this.api.get<any[]>('/api/academic/sections').subscribe({
      next: (items) => {
        this.allSections = items ?? [];
        this.refreshEnrollmentStats();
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

  isClassExpanded(id: string | null | undefined): boolean {
    return !!id && this.expandedClassIds.has(String(id));
  }

  toggleClassExpanded(id: string, event?: Event): void {
    event?.stopPropagation();
    const key = String(id);
    if (this.expandedClassIds.has(key)) this.expandedClassIds.delete(key);
    else this.expandedClassIds.add(key);
  }

  expandClass(id: string): void {
    this.expandedClassIds.add(String(id));
  }

  sectionsOf(classId: string | null | undefined): any[] {
    return sectionsForClass(this.allSections, classId);
  }

  /** CSR-1 / CSR-6 — expanded class with 0 sections shows Direct enrollment empty state. */
  showsDirectEnrollment(classId: string | null | undefined): boolean {
    return classShowsDirectEnrollmentEmptyState(this.sectionsOf(classId).length);
  }

  directEnrollmentTitle(): string {
    return directEnrollmentHeadline();
  }

  directEnrollmentBody(className: string | null | undefined): string {
    return directEnrollmentCopy(className, this.terminology.termPlural('section'));
  }

  addFirstSectionLabel(): string {
    return addFirstSectionCtaLabel(this.terminology.term('section'));
  }

  sectionSummary(classId: string | null | undefined): string {
    const id = classId != null ? String(classId) : '';
    const students = id ? this.enrollmentStats.byClassId[id] : undefined;
    return classSectionSummary(this.sectionsOf(classId).length, students ?? 0);
  }

  sectionCountLine(section: { id?: string | null; capacity?: number | null }): string {
    const id = section?.id != null ? String(section.id) : '';
    const count = id ? this.enrollmentStats.bySectionId[id] ?? 0 : 0;
    return sectionStudentSummary(count, section?.capacity);
  }

  openAddClass(): void {
    this.editingClassId = null;
    this.classDraft = { name: '', code: '', sequenceNo: 0 };
    this.addFirstSectionNow = false;
    this.firstSectionDraft = { name: '', code: '', studentLabel: '' };
    this.showClassForm = true;
  }

  startEditClass(c: any, event?: Event): void {
    event?.stopPropagation();
    this.editingClassId = c.id;
    this.classDraft = {
      name: c.name || '',
      code: c.code || '',
      sequenceNo: Number(c.sequenceNo) || 0,
    };
    this.addFirstSectionNow = false;
    this.firstSectionDraft = { name: '', code: '', studentLabel: '' };
    this.showClassForm = true;
  }

  cancelEditClass(): void {
    this.editingClassId = null;
    this.showClassForm = false;
    this.addFirstSectionNow = false;
    this.classDraft = { name: '', code: '', sequenceNo: 0 };
    this.firstSectionDraft = { name: '', code: '', studentLabel: '' };
  }

  openAddSection(classId: string, asFirst = false): void {
    this.selectedClassId = String(classId);
    this.expandClass(classId);
    this.editingSectionId = null;
    this.sectionDraft = {
      name: '',
      code: '',
      studentLabel: '',
      classTeacherUsername: '',
      room: '',
      capacity: null,
    };
    this.showSectionForm = true;
    if (asFirst) {
      this.status = '';
    }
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

  setClassStatus(row: any, event?: Event): void {
    event?.stopPropagation();
    const status = nextAcademicStatus(row?.status);
    this.busy = true;
    this.api.put(`/api/academic/classes/${row.id}`, { status }).subscribe({
      next: () => {
        this.busy = false;
        this.status = classStatusFeedback(String(row?.name || 'Class'), status);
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
    const status = nextAcademicStatus(row?.status);
    this.busy = true;
    this.error = '';
    this.api.put(`/api/academic/sections/${row.id}`, { status }).subscribe({
      next: () => {
        this.busy = false;
        this.status = sectionStatusFeedback(sectionDisplayLabel(row), status);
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
    const firstSectionError = smartCreateFirstSectionError(
      this.addFirstSectionNow,
      !!this.editingClassId,
      this.firstSectionDraft.name,
    );
    if (firstSectionError) {
      this.error = firstSectionError;
      return;
    }
    this.busy = true;
    this.error = '';
    const className = this.classDraft.name.trim();
    const body = {
      name: className,
      code: this.classDraft.code.trim() || undefined,
      sequenceNo: this.classDraft.sequenceNo || 0,
    };
    const wantFirstSection = !this.editingClassId && this.addFirstSectionNow;
    const firstName = this.firstSectionDraft.name.trim();
    const firstCode = this.firstSectionDraft.code.trim() || firstName;
    const firstLabel =
      this.firstSectionDraft.studentLabel.trim() ||
      suggestedSectionLabel(className, firstName);
    const editingId = this.editingClassId;
    let createdClassId: string | null = editingId ? String(editingId) : null;

    const req = editingId
      ? this.api.put<any>(`/api/academic/classes/${editingId}`, body)
      : this.api.post<any>('/api/academic/classes', body);

    const flow = wantFirstSection
      ? req.pipe(
          switchMap((created) => {
            const classId = String(created?.id || '');
            if (!classId) {
              throw new Error('Class created without id');
            }
            createdClassId = classId;
            return this.api.post('/api/academic/sections', {
              classId,
              name: firstName,
              code: firstCode || undefined,
              studentLabel: firstLabel,
            });
          }),
        )
      : req.pipe(
          switchMap((created) => {
            if (!editingId) {
              createdClassId = String(created?.id || '') || null;
            }
            return of(created);
          }),
        );

    flow.subscribe({
      next: () => {
        this.busy = false;
        this.status = editingId
          ? `Class ${className} updated`
          : wantFirstSection
            ? `Class ${className} created with section ${firstName}`
            : `Class ${className} created`;
        this.cancelEditClass();
        if (createdClassId) this.expandClass(createdClassId);
        this.reload();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? err?.message ?? 'Save class failed';
      },
    });
  }

  async deleteClass(id: string, event?: Event): Promise<void> {
    event?.stopPropagation();
    const classId = String(id);
    const sectionCount = sectionsForClass(this.allSections, classId).length;
    const studentCount = this.enrollmentStats.byClassId[classId] ?? 0;
    const blocked = classHardDeleteBlockReason(sectionCount, studentCount);
    if (blocked) {
      this.error = blocked;
      return;
    }
    if (
      !(await this.dialog.confirm(classHardDeleteConfirmMessage(), {
        title: 'Delete class',
        confirmLabel: 'Delete permanently',
        tone: 'danger',
      }))
    )
      return;
    this.busy = true;
    this.error = '';
    this.api.delete(`/api/academic/classes/${id}`).subscribe({
      next: () => {
        this.busy = false;
        this.status = 'Class deleted';
        this.expandedClassIds.delete(classId);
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
    if (this.selectedClassId) this.expandClass(this.selectedClassId);
    this.sectionDraft = {
      name: s.name || '',
      code: s.code || '',
      studentLabel: s.studentLabel || '',
      classTeacherUsername: s.classTeacherUsername || '',
      room: s.room || '',
      capacity: s.capacity ?? null,
    };
    this.showSectionForm = true;
  }

  cancelEditSection(): void {
    this.editingSectionId = null;
    this.showSectionForm = false;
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
      suggestedSectionLabel(this.className(classId), this.sectionDraft.name.trim());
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
        if (classId) this.expandClass(String(classId));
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
    const sectionId = String(id);
    const blocked = sectionHardDeleteBlockReason(this.enrollmentStats.bySectionId[sectionId] ?? 0);
    if (blocked) {
      this.error = blocked;
      return;
    }
    if (
      !(await this.dialog.confirm(sectionHardDeleteConfirmMessage(), {
        title: 'Delete section',
        confirmLabel: 'Delete permanently',
        tone: 'danger',
      }))
    )
      return;
    this.busy = true;
    this.error = '';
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
    const s = this.allSections.find((x) => x.id === id);
    return s ? s.studentLabel || s.name : id;
  }

  subjectName(id: string | null): string {
    if (!id) return '—';
    return this.subjects.find((s) => s.id === id)?.name ?? id;
  }

  suggestedLabel(): string {
    if (!this.selectedClassId || !this.sectionDraft.name.trim()) return '';
    return suggestedSectionLabel(this.className(this.selectedClassId), this.sectionDraft.name.trim());
  }

  suggestedFirstSectionLabel(): string {
    return suggestedSectionLabel(this.classDraft.name, this.firstSectionDraft.name);
  }
}
