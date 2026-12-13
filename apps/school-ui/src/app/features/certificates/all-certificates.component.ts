import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { ListStatusOption } from '../../shared/list-toolbar/list-controls';
import { ListPagerComponent } from '../../shared/list-toolbar/list-pager.component';
import { ListToolbarComponent } from '../../shared/list-toolbar/list-toolbar.component';
import { SfPageHeaderComponent } from '../../shared/ui';
import { PdfPreviewService } from '../../shared/ui/pdf-preview.service';
import { documentVerifyHref } from '../id-cards/document-verify-href.util';
import { CertificatesWorkspaceComponent } from './certificates-workspace.component';

export interface CertificateRegisterRow {
  id: string;
  studentId?: string | null;
  subjectType?: string | null;
  subjectId?: string | null;
  staffId?: string | null;
  admissionNo?: string | null;
  employeeNo?: string | null;
  documentType: string;
  templateKey?: string | null;
  referenceNo: string;
  status: string;
  fileName?: string | null;
  issuedAt?: string | null;
  revokedAt?: string | null;
  studentName?: string | null;
  staffName?: string | null;
  designation?: string | null;
  department?: string | null;
  classSection?: string | null;
  verifyUrl?: string | null;
  verificationToken?: string | null;
  downloadPath?: string | null;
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

interface BulkStudentRow {
  id: string;
  name: string;
  admissionNo: string;
  classSection: string;
  selected: boolean;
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

const MAX_BULK_ISSUE = 80;

@Component({
  selector: 'sf-all-certificates',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    SfPageHeaderComponent,
    ListToolbarComponent,
    ListPagerComponent,
    CertificatesWorkspaceComponent,
  ],
  templateUrl: './all-certificates.component.html',
  styleUrls: ['../../shared/admin-page.scss', './all-certificates.component.scss'],
})
export class AllCertificatesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly pdfPreview = inject(PdfPreviewService);

  /** Shell Module › Slot crumbs come from sf-certificates-workspace (PRE-HR+ Crt). */
  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Certificates', link: '/admin/certificates/dashboard' },
    { label: 'All Certificates' },
  ];

  readonly statusOptions: ListStatusOption[] = [
    { value: '', label: 'All statuses' },
    { value: 'ISSUED', label: 'Issued' },
    { value: 'REVOKED', label: 'Revoked' },
  ];

  readonly typeOptions: ListStatusOption[] = [
    { value: '', label: 'All types' },
    { value: 'ID_CARD', label: 'ID card' },
    { value: 'BONAFIDE', label: 'Bonafide' },
    { value: 'CHARACTER_CERTIFICATE', label: 'Character' },
    { value: 'TRANSFER_CERTIFICATE', label: 'Transfer certificate' },
  ];

  readonly issueTypeOptions: ListStatusOption[] = [
    { value: 'BONAFIDE', label: 'Bonafide' },
    { value: 'ID_CARD', label: 'ID card' },
    { value: 'CHARACTER_CERTIFICATE', label: 'Character' },
  ];

  rows: CertificateRegisterRow[] = [];
  totalElements = 0;
  pageIndex = 0;
  pageSize = 20;
  q = '';
  status = '';
  type = '';
  admission = '';
  classSection = '';
  issuedFrom = '';
  issuedTo = '';
  filtersOpen = true;
  loading = signal(true);
  busy = signal(false);
  error = signal('');
  info = signal('');

  bulkOpen = false;
  bulkType = 'BONAFIDE';
  bulkClassId = '';
  bulkSectionId = '';
  bulkClasses: ClassOption[] = [];
  bulkSections: SectionOption[] = [];
  bulkStudents: BulkStudentRow[] = [];
  bulkLoading = false;
  bulkNote = '';
  bulkFailures: BulkIssueFailure[] = [];

  ngOnInit(): void {
    const status = this.route.snapshot.queryParamMap.get('status');
    if (status && (status === 'ISSUED' || status === 'REVOKED')) {
      this.status = status;
    }
    const type = this.route.snapshot.queryParamMap.get('type');
    if (type) {
      const upper = type.trim().toUpperCase();
      if (this.typeOptions.some((opt) => opt.value === upper)) {
        this.type = upper;
      }
      if (upper === 'ID_CARD') {
        this.bulkType = 'ID_CARD';
      }
    }
    this.reload();
    // SPA-401: `/admin/certificates?type=ID_CARD#bulk` opens the bulk modal.
    const fragment = this.route.snapshot.fragment;
    if (fragment === 'bulk' && this.canBulkIssue) {
      void this.openBulkIssue();
    }
  }

  get canBulkIssue(): boolean {
    return this.auth.hasPermission('MANAGE_CERTIFICATES');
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

  reload(): void {
    this.loading.set(true);
    this.error.set('');
    this.api
      .getPage<CertificateRegisterRow>('/api/student/documents', this.pageIndex, this.pageSize, {
        q: this.q || undefined,
        status: this.status || undefined,
        type: this.type || undefined,
        admission: this.admission || undefined,
        classSection: this.classSection || undefined,
        issuedFrom: this.issuedFrom || undefined,
        issuedTo: this.issuedTo || undefined,
      })
      .subscribe({
        next: (page) => {
          const raw = page as CertificateRegisterPage;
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
          this.error.set(err?.error?.message ?? 'Could not load certificates.');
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
    this.type = '';
    this.admission = '';
    this.classSection = '';
    this.issuedFrom = '';
    this.issuedTo = '';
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

  documentLabel(type: string | null | undefined): string {
    const t = String(type || '').toUpperCase();
    if (t === 'ID_CARD') return 'ID card';
    if (t === 'BONAFIDE') return 'Bonafide';
    if (t === 'CHARACTER_CERTIFICATE') return 'Character';
    if (t === 'TRANSFER_CERTIFICATE') return 'Transfer certificate';
    return String(type || 'Document');
  }

  verifyHref(doc: CertificateRegisterRow): string {
    return documentVerifyHref(doc);
  }

  download(doc: CertificateRegisterRow): void {
    if (!doc?.id || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.api.getBlob(`/api/student/documents/${doc.id}/pdf`).subscribe({
      next: (blob) => {
        this.busy.set(false);
        const fileName =
          doc.fileName || `certificate-${doc.referenceNo || doc.id}.pdf`;
        this.pdfPreview.openBlob(blob, {
          fileName,
          title: `${this.documentLabel(doc.documentType)} · ${doc.referenceNo || doc.id}`,
        });
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(err?.error?.message ?? 'PDF download failed');
      },
    });
  }

  revoke(doc: CertificateRegisterRow): void {
    if (!doc?.id || this.busy() || doc.status !== 'ISSUED') return;
    if (!confirm(`Revoke ${this.documentLabel(doc.documentType)} ${doc.referenceNo}?`)) {
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.api
      .post<CertificateRegisterRow>(`/api/student/documents/${doc.id}/revoke`, {
        reason: 'Revoked from All Certificates register',
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.info.set(`Revoked ${doc.referenceNo}.`);
          this.reload();
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.message ?? 'Revoke failed');
        },
      });
  }

  async openBulkIssue(): Promise<void> {
    if (!this.canBulkIssue) {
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
      await this.loadBulkCatalogs();
    }
  }

  closeBulkIssue(): void {
    this.bulkOpen = false;
  }

  onBulkClassChange(): void {
    if (
      this.bulkSectionId &&
      !this.bulkSectionChoices.some((section) => section.id === this.bulkSectionId)
    ) {
      this.bulkSectionId = '';
    }
    void this.loadBulkStudents();
  }

  selectAllBulk(selected: boolean): void {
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
        id: String(item.id),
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
        } ready. Issue creates register rows with QR.`;
      }
    } catch (err: any) {
      this.bulkStudents = [];
      this.bulkNote = err?.error?.message ?? 'Could not load students.';
    } finally {
      this.bulkLoading = false;
    }
  }

  async runBulkIssue(): Promise<void> {
    if (!this.canBulkIssue || this.busy()) {
      return;
    }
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
    this.bulkNote = `Issuing ${chosen.length} ${this.documentLabel(this.bulkType)} certificates…`;
    this.bulkFailures = [];
    this.error.set('');
    try {
      const result = await firstValueFrom(
        this.api.post<BulkIssueResult>('/api/student/documents/bulk-issue', {
          type: this.bulkType,
          studentIds: chosen.map((student) => student.id),
        }),
      );
      const issuedCount = result?.issuedCount ?? 0;
      const failureCount = result?.failureCount ?? 0;
      this.bulkFailures = result?.failures ?? [];
      const summary = `Issued ${issuedCount} of ${result?.requested ?? chosen.length}. ${
        failureCount ? `${failureCount} failed — see list below.` : 'All succeeded.'
      }`;
      this.bulkNote = summary;
      this.info.set(summary);
      if (issuedCount > 0) {
        this.reload();
      }
      if (!failureCount) {
        this.bulkOpen = false;
      }
    } catch (err: any) {
      this.bulkNote = err?.error?.message ?? 'Bulk issue failed';
      this.bulkFailures = [];
    } finally {
      this.busy.set(false);
    }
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
    });
  }

  get hasNext(): boolean {
    return (this.pageIndex + 1) * this.pageSize < this.totalElements;
  }

  get clearEnabled(): boolean {
    return !!(
      this.q ||
      this.status ||
      this.type ||
      this.admission ||
      this.classSection ||
      this.issuedFrom ||
      this.issuedTo
    );
  }

  private async loadBulkCatalogs(): Promise<void> {
    try {
      const groups =
        (await firstValueFrom(
          this.api.get<{ classes?: StudentClassGroup[] }>('/api/student/directory/class-options'),
        ))?.classes ?? [];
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
