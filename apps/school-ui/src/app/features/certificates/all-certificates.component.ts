import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { ListStatusOption } from '../../shared/list-toolbar/list-controls';
import { ListPagerComponent } from '../../shared/list-toolbar/list-pager.component';
import { ListToolbarComponent } from '../../shared/list-toolbar/list-toolbar.component';
import { SfPageHeaderComponent } from '../../shared/ui';

export interface CertificateRegisterRow {
  id: string;
  studentId: string;
  admissionNo?: string | null;
  documentType: string;
  templateKey?: string | null;
  referenceNo: string;
  status: string;
  fileName?: string | null;
  issuedAt?: string | null;
  revokedAt?: string | null;
  studentName?: string | null;
  classSection?: string | null;
  verifyUrl?: string | null;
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
  ],
  templateUrl: './all-certificates.component.html',
  styleUrls: ['../../shared/admin-page.scss', './all-certificates.component.scss'],
})
export class AllCertificatesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);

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

  ngOnInit(): void {
    const status = this.route.snapshot.queryParamMap.get('status');
    if (status && (status === 'ISSUED' || status === 'REVOKED')) {
      this.status = status;
    }
    this.reload();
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

  download(doc: CertificateRegisterRow): void {
    if (!doc?.id || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.api.getBlob(`/api/student/documents/${doc.id}/pdf`).subscribe({
      next: (blob) => {
        this.busy.set(false);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = doc.fileName || `certificate-${doc.referenceNo || doc.id}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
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
}
