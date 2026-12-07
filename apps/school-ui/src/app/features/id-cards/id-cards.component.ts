import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { ListStatusOption } from '../../shared/list-toolbar/list-controls';
import { ListPagerComponent } from '../../shared/list-toolbar/list-pager.component';
import { ListToolbarComponent } from '../../shared/list-toolbar/list-toolbar.component';
import { SfPageHeaderComponent } from '../../shared/ui';
import { CertificateTypeRow } from '../certificates/certificate-types.component';
import { CertificateRegisterRow } from '../certificates/all-certificates.component';
import { canEditSettings } from '../settings-centre/settings-categories';
import { StudentsWorkspaceComponent } from '../students/students-workspace.component';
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

@Component({
  selector: 'sf-id-cards',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    StudentsWorkspaceComponent,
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

  /** Shell Module › Slot crumbs come from sf-students-workspace (PRE-STU). */
  readonly breadcrumbs: { label: string; link?: string }[] = [];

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
  issuedLoading = signal(false);
  issuedError = signal('');

  /** IC-CFG-1 — Configure fields / ID Card Settings panel. */
  showFieldsPanel = false;

  ngOnInit(): void {
    this.reload();
    this.reloadIssued();
    // IC-CFG-5 — Settings Centre deep-link `/admin/id-cards?configure=fields`.
    this.configureSub = this.route.queryParamMap.subscribe((params) => {
      if (isIdCardConfigureFieldsParam(params.get('configure'))) {
        this.openFieldsPanel();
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
}
