import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, firstValueFrom, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { ListStatusOption } from '../../shared/list-toolbar/list-controls';
import { ListPagerComponent } from '../../shared/list-toolbar/list-pager.component';
import { ListToolbarComponent } from '../../shared/list-toolbar/list-toolbar.component';
import { SfPageHeaderComponent } from '../../shared/ui';
import { CertificateTypeRow } from '../certificates/certificate-types.component';
import { CertificateRegisterRow } from '../certificates/all-certificates.component';
import { canEditSettings } from '../settings-centre/settings-categories';
import { IdCardFieldsPanelComponent } from './id-card-fields-panel.component';
import { documentVerifyHref } from './document-verify-href.util';
import { formatAcademicSessionLabel } from './id-cards.util';
import { isIdCardConfigureFieldsParam } from './id-cards-route.util';

interface CertificateTypePage {
  items: CertificateTypeRow[];
  page: number;
  size: number;
  totalElements?: number;
  total?: number;
  totalPages?: number;
  hasNext?: boolean;
}

interface CertificateRegisterPage {
  items: CertificateRegisterRow[];
  page: number;
  size: number;
  totalElements?: number;
  total?: number;
  totalPages?: number;
  hasNext?: boolean;
}

export interface IdCardDashboard {
  totalStudents: number;
  cardsIssued: number;
  pendingIssuance: number;
  reissueRequired: number;
  academicSessionId?: string;
}

interface BulkStudentRow {
  id: string;
  name: string;
  admissionNo: string;
  classSection: string;
  selected: boolean;
  hasActiveCard?: boolean;
}

interface BulkIssueFailure {
  studentId?: string;
  admissionNo?: string;
  studentName?: string;
  code?: string;
  message?: string;
}

interface BulkIssueResult {
  issuedCount?: number;
  failureCount?: number;
  requested?: number;
  maxBatch?: number;
  failures?: BulkIssueFailure[];
}

interface ClassOption {
  id: string;
  name: string;
  matchLike: string;
}

interface SectionOption {
  id: string;
  classId: string;
  name: string;
  matchLike: string;
}

interface StudentClassGroup {
  name: string;
  sections?: Array<{ name?: string; label?: string }>;
}

interface IssueSearchHit {
  id: string;
  fullName?: string;
  name?: string;
  admissionNo?: string;
  classSection?: string;
}

const MAX_BULK_ISSUE = 80;

@Component({
  selector: 'sf-id-cards',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    SfPageHeaderComponent,
    ListToolbarComponent,
    ListPagerComponent,
    IdCardFieldsPanelComponent,
  ],
  templateUrl: './id-cards.component.html',
  styleUrls: ['../../shared/admin-page.scss', './id-cards.component.scss'],
})
export class IdCardsComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private configureSub: Subscription | null = null;

  readonly breadcrumbs: { label: string; link?: string }[] = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Admin' },
    { label: 'ID Card Management' },
  ];

  readonly statusOptions: ListStatusOption[] = [
    { value: '', label: 'All statuses' },
    { value: 'PUBLISHED', label: 'Published' },
    { value: 'DRAFT', label: 'Draft' },
    { value: 'ARCHIVED', label: 'Archived' },
  ];

  readonly issuedStatusOptions: ListStatusOption[] = [
    { value: '', label: 'All statuses' },
    { value: 'ISSUED', label: 'Issued' },
    { value: 'REVOKED', label: 'Revoked' },
  ];

  readonly refreshBanner =
    'If you have edited any student, teacher, or employee record, re-issue the ID card so the PDF picks up the new data. Re-issue creates a new issued row and revokes the previous active ID card.';

  rows: CertificateTypeRow[] = [];
  totalElements = 0;
  pageIndex = 0;
  pageSize = 10;
  q = '';
  status = '';
  loading = signal(true);
  busy = signal(false);
  error = signal('');
  info = signal('');
  showAdd = false;
  /** Open audience menu: `${rowId}:students|teacher|employee`. */
  openAudienceMenu: string | null = null;
  issuedSubject: '' | 'STUDENT' | 'STAFF' = '';

  draft = {
    typeKey: '',
    title: '',
    status: 'DRAFT',
    templateKey: '',
  };

  issuedRows: CertificateRegisterRow[] = [];
  issuedTotal = 0;
  issuedPageIndex = 0;
  issuedPageSize = 10;
  issuedQ = '';
  issuedStatus = 'ISSUED';
  issuedClassSection = '';
  issuedLoading = signal(false);
  issuedError = signal('');

  /** IC-CFG-1 — Configure fields / ID Card Settings panel. */
  showFieldsPanel = false;

  dash = signal<IdCardDashboard | null>(null);
  dashLoading = signal(false);
  dashError = signal('');

  issueOpen = false;
  issueMode: 'issue' | 'reissue' = 'issue';
  issueQ = '';
  issueClassId = '';
  issueSectionId = '';
  issueHits: IssueSearchHit[] = [];
  issueSelected: IssueSearchHit | null = null;
  issueLoading = false;
  issueNote = '';
  issueTemplateKey = 'id_card';
  reissueTarget: CertificateRegisterRow | null = null;

  bulkOpen = false;
  bulkClassId = '';
  bulkSectionId = '';
  bulkClasses: ClassOption[] = [];
  bulkSections: SectionOption[] = [];
  bulkStudents: BulkStudentRow[] = [];
  bulkLoading = false;
  bulkNote = '';
  bulkFailures: BulkIssueFailure[] = [];

  ngOnInit(): void {
    this.reloadDashboard();
    this.reload();
    this.reloadIssued();
    // IC-CFG-5 — Settings Centre deep-link `/admin/id-cards?configure=fields`.
    this.configureSub = this.route.queryParamMap.subscribe((params) => {
      if (isIdCardConfigureFieldsParam(params.get('configure'))) {
        this.openFieldsPanel();
      }
      const action = (params.get('action') || '').toLowerCase();
      if (action === 'issue') {
        void this.openIssue('issue');
      } else if (action === 'reissue') {
        void this.openIssue('reissue');
      } else if (action === 'bulk') {
        void this.openBulkIssue();
      }
    });
  }

  ngOnDestroy(): void {
    this.configureSub?.unsubscribe();
  }

  get sessionLabel(): string {
    return formatAcademicSessionLabel(this.auth.getSessionId());
  }

  get canManageCertificates(): boolean {
    return this.auth.hasPermission('MANAGE_CERTIFICATES');
  }

  /** D9 — field panel edits use config-admin / MANAGE_INSTITUTION_SETTINGS. */
  get canConfigureIdCardFields(): boolean {
    return canEditSettings(this.auth.getRole(), this.auth.getPermissions());
  }

  get issueSectionChoices(): SectionOption[] {
    if (!this.issueClassId) {
      return this.bulkSections;
    }
    return this.bulkSections.filter((section) => section.classId === this.issueClassId);
  }

  get bulkSectionChoices(): SectionOption[] {
    if (!this.bulkClassId) {
      return this.bulkSections;
    }
    return this.bulkSections.filter((section) => section.classId === this.bulkClassId);
  }

  get bulkSelectedCount(): number {
    return this.bulkStudents.filter((student) => student.selected).length;
  }

  openFieldsPanel(): void {
    this.showFieldsPanel = true;
    this.info.set('');
    this.error.set('');
  }

  closeFieldsPanel(): void {
    this.showFieldsPanel = false;
    if (this.route.snapshot.queryParamMap.get('configure')) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { configure: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  get hasNext(): boolean {
    return (this.pageIndex + 1) * this.pageSize < this.totalElements;
  }

  get issuedHasNext(): boolean {
    return (this.issuedPageIndex + 1) * this.issuedPageSize < this.issuedTotal;
  }

  reloadDashboard(): void {
    if (!this.canManageCertificates) {
      this.dash.set(null);
      this.dashError.set('');
      return;
    }
    this.dashLoading.set(true);
    this.dashError.set('');
    this.api.get<IdCardDashboard>('/api/student/documents/id-card-dashboard').subscribe({
      next: (data) => {
        this.dash.set(data ?? null);
        this.dashLoading.set(false);
      },
      error: (err) => {
        this.dash.set(null);
        this.dashLoading.set(false);
        this.dashError.set(err?.error?.message ?? 'Could not load ID card stats.');
      },
    });
  }

  reload(): void {
    this.loading.set(true);
    this.error.set('');
    this.api
      .getPage<CertificateTypeRow>('/api/reports/certificate-types', this.pageIndex, this.pageSize, {
        q: this.q || undefined,
        status: this.status || undefined,
        category: 'Identity',
      })
      .subscribe({
        next: (page) => {
          const raw = page as CertificateTypePage;
          this.rows = raw.items ?? [];
          this.totalElements = raw.totalElements ?? raw.total ?? this.rows.length;
          this.pageIndex = raw.page ?? this.pageIndex;
          this.pageSize = raw.size ?? this.pageSize;
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          this.rows = [];
          this.totalElements = 0;
          this.error.set(err?.error?.message ?? 'Could not load ID card designs.');
        },
      });
  }

  reloadIssued(): void {
    this.issuedLoading.set(true);
    this.issuedError.set('');
    this.api
      .getPage<CertificateRegisterRow>(
        '/api/student/documents',
        this.issuedPageIndex,
        this.issuedPageSize,
        {
          q: this.issuedQ || undefined,
          status: this.issuedStatus || undefined,
          type: 'ID_CARD',
          subjectType: this.issuedSubject || undefined,
          classSection: this.issuedClassSection || undefined,
        },
      )
      .subscribe({
        next: (page) => {
          const raw = page as CertificateRegisterPage;
          this.issuedRows = raw.items ?? [];
          this.issuedTotal = raw.totalElements ?? raw.total ?? this.issuedRows.length;
          this.issuedPageIndex = raw.page ?? this.issuedPageIndex;
          this.issuedPageSize = raw.size ?? this.issuedPageSize;
          this.issuedLoading.set(false);
        },
        error: (err) => {
          this.issuedLoading.set(false);
          this.issuedRows = [];
          this.issuedTotal = 0;
          this.issuedError.set(err?.error?.message ?? 'Could not load issued ID cards.');
        },
      });
  }

  onSearch(): void {
    this.pageIndex = 0;
    this.reload();
  }

  onClear(): void {
    this.q = '';
    this.status = '';
    this.pageIndex = 0;
    this.reload();
  }

  onPageSize(size: number): void {
    this.pageSize = size;
    this.pageIndex = 0;
    this.reload();
  }

  onPage(index: number): void {
    this.pageIndex = index;
    this.reload();
  }

  onIssuedSearch(): void {
    this.issuedPageIndex = 0;
    this.reloadIssued();
  }

  onIssuedClear(): void {
    this.issuedQ = '';
    this.issuedStatus = 'ISSUED';
    this.issuedSubject = '';
    this.issuedClassSection = '';
    this.issuedPageIndex = 0;
    this.reloadIssued();
  }

  setIssuedSubject(subject: '' | 'STUDENT' | 'STAFF'): void {
    this.issuedSubject = subject;
    this.issuedPageIndex = 0;
    this.reloadIssued();
  }

  onIssuedPageSize(size: number): void {
    this.issuedPageSize = size;
    this.issuedPageIndex = 0;
    this.reloadIssued();
  }

  onIssuedPage(index: number): void {
    this.issuedPageIndex = index;
    this.reloadIssued();
  }

  openAdd(): void {
    this.showAdd = true;
    this.info.set('');
    this.error.set('');
    this.draft = {
      typeKey: '',
      title: '',
      status: 'DRAFT',
      templateKey: '',
    };
  }

  cancelAdd(): void {
    this.showAdd = false;
  }

  create(): void {
    const typeKey = this.draft.typeKey.trim();
    const title = this.draft.title.trim();
    if (!typeKey || !title) {
      this.error.set('Title and key are required.');
      return;
    }
    const templateKey = this.draft.templateKey.trim() || typeKey;
    this.busy.set(true);
    this.error.set('');
    this.api
      .post<CertificateTypeRow>('/api/reports/certificate-types', {
        typeKey,
        title,
        category: 'Identity',
        status: this.draft.status,
        templateKey,
        cloneFromTemplateKey: 'id_card',
        numberingSeriesId: 'ID',
      })
      .subscribe({
        next: (row) => {
          this.busy.set(false);
          this.showAdd = false;
          this.info.set(`Created “${row.title}”. Opening the designer…`);
          void this.router.navigate(['/admin/reports'], {
            queryParams: { template: row.templateKey || row.typeKey },
          });
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.message ?? 'Could not create ID card design.');
        },
      });
  }

  archive(row: CertificateTypeRow): void {
    if (!confirm(`Archive “${row.title}”? It will hide from issue pickers.`)) {
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.api
      .post<CertificateTypeRow>(
        `/api/reports/certificate-types/${encodeURIComponent(row.typeKey)}/archive`,
        {},
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.info.set(`Archived “${row.title}”.`);
          this.reload();
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.message ?? 'Could not archive ID card design.');
        },
      });
  }

  designerLink(_row: CertificateTypeRow): string[] {
    return ['/admin/reports'];
  }

  designerQuery(row: CertificateTypeRow): Record<string, string> {
    return { template: row.templateKey || row.typeKey };
  }

  toggleAudienceMenu(
    row: CertificateTypeRow,
    audience: 'students' | 'teacher' | 'employee',
    event: Event,
  ): void {
    event.stopPropagation();
    const key = `${row.id}:${audience}`;
    this.openAudienceMenu = this.openAudienceMenu === key ? null : key;
  }

  isAudienceMenuOpen(row: CertificateTypeRow, audience: 'students' | 'teacher' | 'employee'): boolean {
    return this.openAudienceMenu === `${row.id}:${audience}`;
  }

  closeAudienceMenus(): void {
    this.openAudienceMenu = null;
  }

  /** @deprecated use closeAudienceMenus */
  closeStudentsMenu(): void {
    this.closeAudienceMenus();
  }

  scrollToIssued(subject: '' | 'STUDENT' | 'STAFF' = ''): void {
    this.closeAudienceMenus();
    if (subject) {
      this.setIssuedSubject(subject);
    }
    const el = document.getElementById('id-cards-issued');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  staffDirectoryQuery(group: 'TEACHER' | 'NON_TEACHING'): Record<string, string> {
    return { staffGroup: group };
  }

  staffBulkQuery(row: CertificateTypeRow, group: 'TEACHER' | 'NON_TEACHING'): Record<string, string> {
    return {
      template: row.templateKey?.includes('staff') ? row.templateKey : 'staff_id_card',
      staffGroup: group,
    };
  }

  issuedDisplayName(doc: CertificateRegisterRow): string {
    if (doc.subjectType === 'STAFF') {
      return doc.staffName || doc.studentName || 'Staff';
    }
    return doc.studentName || 'Student';
  }

  issuedDisplayMeta(doc: CertificateRegisterRow): string {
    if (doc.subjectType === 'STAFF') {
      const bits = [doc.employeeNo || doc.admissionNo || '—'];
      if (doc.designation || doc.classSection) {
        bits.push(doc.designation || doc.classSection || '');
      }
      return bits.filter(Boolean).join(' · ');
    }
    const bits = [doc.admissionNo || '—'];
    if (doc.classSection) {
      bits.push(doc.classSection);
    }
    return bits.join(' · ');
  }

  /** Same-origin verify path — ignores stale localhost meta.verifyUrl from older issues. */
  verifyHref(doc: CertificateRegisterRow): string {
    return documentVerifyHref(doc);
  }

  download(doc: CertificateRegisterRow): void {
    if (!doc?.id || this.busy() || !this.canManageCertificates) return;
    this.busy.set(true);
    this.issuedError.set('');
    this.api.getBlob(`/api/student/documents/${doc.id}/pdf`).subscribe({
      next: (blob) => {
        this.busy.set(false);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = doc.fileName || `id-card-${doc.referenceNo || doc.id}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (err) => {
        this.busy.set(false);
        this.issuedError.set(err?.error?.message ?? 'PDF download failed');
      },
    });
  }

  formatWhen(raw: string | null | undefined): string {
    if (!raw) {
      return '—';
    }
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) {
      return raw;
    }
    return d.toLocaleString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }

  async openIssue(mode: 'issue' | 'reissue' = 'issue', doc?: CertificateRegisterRow): Promise<void> {
    if (!this.canManageCertificates) {
      this.error.set('Issue needs MANAGE_CERTIFICATES (or campus admin).');
      return;
    }
    this.issueMode = mode;
    this.issueOpen = true;
    this.issueNote = '';
    this.issueHits = [];
    this.issueSelected = null;
    this.issueQ = '';
    this.issueClassId = '';
    this.issueSectionId = '';
    this.reissueTarget = doc ?? null;
    if (doc?.subjectType === 'STAFF') {
      this.issueNote = 'Staff reissue: open Staff Directory and issue from the staff profile.';
      return;
    }
    if (doc?.studentId) {
      this.issueSelected = {
        id: doc.studentId,
        fullName: doc.studentName || undefined,
        admissionNo: doc.admissionNo || undefined,
        classSection: doc.classSection || undefined,
      };
      this.issueNote = `Reissue will revoke the active card ${doc.referenceNo} and issue a new PDF.`;
    }
    if (!this.bulkClasses.length) {
      await this.loadClassCatalogs();
    }
  }

  closeIssue(): void {
    this.issueOpen = false;
    this.reissueTarget = null;
    this.clearActionQuery();
  }

  onIssueClassChange(): void {
    if (
      this.issueSectionId &&
      !this.issueSectionChoices.some((section) => section.id === this.issueSectionId)
    ) {
      this.issueSectionId = '';
    }
  }

  async searchIssueStudents(): Promise<void> {
    const classLike = this.classLikeFor(this.issueClassId, this.issueSectionId);
    const q = this.issueQ.trim();
    if (!q && !classLike) {
      this.issueNote = 'Enter a name / admission search or pick a class.';
      this.issueHits = [];
      return;
    }
    this.issueLoading = true;
    this.issueNote = 'Searching students…';
    try {
      const page = await firstValueFrom(
        this.api.getPage<IssueSearchHit>('/api/student/directory/students', 0, 40, {
          q: q || undefined,
          classLike: classLike || undefined,
          status: 'ACTIVE',
          includeDeleted: 'false',
        }),
      );
      this.issueHits = page.items ?? [];
      this.issueNote = this.issueHits.length
        ? `${this.issueHits.length} student${this.issueHits.length === 1 ? '' : 's'} found.`
        : 'No active students matched.';
    } catch (err: any) {
      this.issueHits = [];
      this.issueNote = err?.error?.message ?? 'Could not search students.';
    } finally {
      this.issueLoading = false;
    }
  }

  selectIssueStudent(hit: IssueSearchHit): void {
    this.issueSelected = hit;
  }

  async confirmIssue(): Promise<void> {
    if (!this.issueSelected?.id || this.busy()) {
      this.issueNote = 'Select a student first.';
      return;
    }
    const name =
      this.issueSelected.fullName || this.issueSelected.name || this.issueSelected.admissionNo || 'student';
    if (this.issueMode === 'reissue') {
      const ok = confirm(
        `Reissue ID card for ${name}? This revokes any previous active ID card and writes an audit reason.`,
      );
      if (!ok) {
        return;
      }
    }
    this.busy.set(true);
    this.issueNote =
      this.issueMode === 'reissue' ? `Reissuing ID card for ${name}…` : `Issuing ID card for ${name}…`;
    try {
      const body: Record<string, string> = {
        type: 'ID_CARD',
        templateKey: this.issueTemplateKey || 'id_card',
      };
      if (this.issueMode === 'reissue') {
        body['revokeReason'] = 'Superseded by reissue from ID Card Management';
      }
      await firstValueFrom(
        this.api.post<CertificateRegisterRow>(
          `/api/student/students/${this.issueSelected.id}/documents`,
          body,
        ),
      );
      this.info.set(
        this.issueMode === 'reissue'
          ? `Reissued ID card for ${name}. Previous active card revoked.`
          : `Issued ID card for ${name}.`,
      );
      this.closeIssue();
      this.reloadDashboard();
      this.reloadIssued();
    } catch (err: any) {
      this.issueNote = err?.error?.message ?? 'Issue failed.';
    } finally {
      this.busy.set(false);
    }
  }

  startReissue(doc: CertificateRegisterRow): void {
    if (doc.status !== 'ISSUED') {
      return;
    }
    void this.openIssue('reissue', doc);
  }

  async openBulkIssue(): Promise<void> {
    if (!this.canManageCertificates) {
      this.error.set('Bulk issue needs MANAGE_CERTIFICATES (or campus admin).');
      return;
    }
    this.bulkOpen = true;
    this.bulkNote = '';
    this.bulkFailures = [];
    this.bulkStudents = [];
    this.bulkClassId = '';
    this.bulkSectionId = '';
    if (!this.bulkClasses.length) {
      await this.loadClassCatalogs();
    }
  }

  closeBulkIssue(): void {
    this.bulkOpen = false;
    this.clearActionQuery();
  }

  onBulkClassChange(): void {
    if (
      this.bulkSectionId &&
      !this.bulkSectionChoices.some((section) => section.id === this.bulkSectionId)
    ) {
      this.bulkSectionId = '';
    }
  }

  setBulkSelectAll(selected: boolean): void {
    for (const student of this.bulkStudents) {
      student.selected = selected;
    }
  }

  async loadBulkStudents(): Promise<void> {
    const classLike = this.classLikeFor(this.bulkClassId, this.bulkSectionId);
    if (!classLike) {
      this.bulkStudents = [];
      this.bulkNote = 'Select a class before issuing. Whole-school async jobs are deferred.';
      return;
    }
    this.bulkLoading = true;
    this.bulkNote = 'Loading students…';
    this.bulkFailures = [];
    try {
      const items = await this.fetchStudents(classLike);
      this.bulkStudents = items.map((item) => ({
        id: item.id,
        name: String(item.fullName || item.name || 'Student'),
        admissionNo: String(item.admissionNo || ''),
        classSection: String(item.classSection || ''),
        selected: true,
      }));
      if (!this.bulkStudents.length) {
        this.bulkNote = 'No active students in this class or section.';
      } else if (this.bulkStudents.length > MAX_BULK_ISSUE) {
        this.bulkNote = `${this.bulkStudents.length} students loaded — select at most ${MAX_BULK_ISSUE} to issue.`;
        for (const student of this.bulkStudents) {
          student.selected = false;
        }
      } else {
        this.bulkNote = `${this.bulkStudents.length} student${
          this.bulkStudents.length === 1 ? '' : 's'
        } ready. Reissue-safe: prior active cards are revoked automatically.`;
      }
    } catch (err: any) {
      this.bulkStudents = [];
      this.bulkNote = err?.error?.message ?? 'Could not load students.';
    } finally {
      this.bulkLoading = false;
    }
  }

  async confirmBulkIssue(): Promise<void> {
    const chosen = this.bulkStudents.filter((student) => student.selected);
    if (!chosen.length) {
      this.bulkNote = 'Select at least one student.';
      return;
    }
    if (chosen.length > MAX_BULK_ISSUE) {
      this.bulkNote = `Issue at most ${MAX_BULK_ISSUE} students at a time (${chosen.length} selected).`;
      return;
    }
    this.busy.set(true);
    this.bulkNote = `Issuing ${chosen.length} ID cards…`;
    this.bulkFailures = [];
    try {
      const result = await firstValueFrom(
        this.api.post<BulkIssueResult>('/api/student/documents/bulk-issue', {
          type: 'ID_CARD',
          studentIds: chosen.map((student) => student.id),
          revokeReason: 'Superseded by bulk reissue from ID Card Management',
        }),
      );
      const issuedCount = result?.issuedCount ?? 0;
      this.bulkFailures = result?.failures ?? [];
      const summary = `Issued ${issuedCount} of ${result?.requested ?? chosen.length}. ${
        this.bulkFailures.length ? `${this.bulkFailures.length} failed.` : 'All succeeded.'
      }`;
      this.bulkNote = summary;
      this.info.set(summary);
      if (issuedCount > 0) {
        this.bulkOpen = false;
        this.reloadDashboard();
        this.reloadIssued();
        this.clearActionQuery();
      }
    } catch (err: any) {
      this.bulkNote = err?.error?.message ?? 'Bulk issue failed';
      this.bulkFailures = [];
    } finally {
      this.busy.set(false);
    }
  }

  private clearActionQuery(): void {
    if (this.route.snapshot.queryParamMap.get('action')) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { action: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  private async loadClassCatalogs(): Promise<void> {
    try {
      const groups =
        (await firstValueFrom(
          this.api.get<StudentClassGroup[]>('/api/academic/class-catalog').pipe(
            catchError(() =>
              this.api
                .get<StudentClassGroup[]>('/api/academic/classes')
                .pipe(catchError(() => of([] as StudentClassGroup[]))),
            ),
          ),
        )) ?? [];
      const classes: ClassOption[] = [];
      const sections: SectionOption[] = [];
      groups.forEach((group, classIdx) => {
        const name = String(group?.name || '').trim();
        if (!name) {
          return;
        }
        const classId = `c-${classIdx}-${this.compact(name)}`;
        classes.push({ id: classId, name, matchLike: this.likeLiteral(name) });
        (group.sections ?? []).forEach((section, sectionIdx) => {
          const sectionName = String(section?.name || '').trim();
          const label = String(section?.label || '').trim();
          if (!sectionName && !label) {
            return;
          }
          sections.push({
            id: `s-${classIdx}-${sectionIdx}-${this.compact(sectionName || label)}`,
            classId,
            name: sectionName || label,
            matchLike: this.likeLiteral(label || `${name} - ${sectionName}`),
          });
        });
      });
      this.bulkClasses = classes;
      this.bulkSections = sections;
      if (!classes.length) {
        this.bulkNote = 'No class options available.';
      }
    } catch (err: any) {
      this.bulkClasses = [];
      this.bulkSections = [];
      this.bulkNote = err?.error?.message ?? 'Could not load class options.';
    }
  }

  private async fetchStudents(
    classLike: string,
  ): Promise<Array<{ id: string; fullName?: string; name?: string; admissionNo?: string; classSection?: string }>> {
    const merged = new Map<
      string,
      { id: string; fullName?: string; name?: string; admissionNo?: string; classSection?: string }
    >();
    for (let page = 0; page < 8; page++) {
      const result = await firstValueFrom(
        this.api.getPage<{
          id: string;
          fullName?: string;
          name?: string;
          admissionNo?: string;
          classSection?: string;
        }>('/api/student/directory/students', page, 200, {
          classLike,
          status: 'ACTIVE',
          includeDeleted: 'false',
        }),
      );
      for (const item of result.items ?? []) {
        if (item.id && !merged.has(item.id)) {
          merged.set(item.id, item);
        }
      }
      if (!result.hasNext) {
        break;
      }
    }
    return [...merged.values()];
  }

  private classLikeFor(classId: string, sectionId: string): string {
    if (sectionId) {
      const section = this.bulkSections.find((item) => item.id === sectionId);
      if (section?.matchLike) {
        return section.matchLike;
      }
    }
    if (!classId) {
      return '';
    }
    return this.bulkClasses.find((item) => item.id === classId)?.matchLike || '';
  }

  private likeLiteral(value: string): string {
    return String(value || '')
      .trim()
      .replace(/[%_]/g, '');
  }

  private compact(value: string): string {
    return String(value || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
  }
}
