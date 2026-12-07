import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { SfPageHeaderComponent } from '../../shared/ui';
import { CertificatesWorkspaceComponent } from './certificates-workspace.component';

export interface IssuedByTypeRow {
  documentType: string;
  count: number;
}

export interface ExpiringRow {
  id: string;
  documentType?: string;
  admissionNo?: string | null;
  studentName?: string | null;
  referenceNo?: string;
  expiresAt?: string;
  daysToExpiry?: number;
}

export interface CertificatesDashboard {
  issuedTotal: number;
  revokedTotal: number;
  expiringCount: number;
  issuedByType: IssuedByTypeRow[];
  expiring: ExpiringRow[];
}

@Component({
  selector: 'sf-certificates-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, SfPageHeaderComponent, CertificatesWorkspaceComponent],
  templateUrl: './certificates-dashboard.component.html',
  styleUrls: ['../../shared/admin-page.scss', './certificates-dashboard.component.scss'],
})
export class CertificatesDashboardComponent implements OnInit {
  private readonly api = inject(ApiService);

  /** Shell Module › Slot crumbs come from sf-certificates-workspace (PRE-HR+ Crt). */
  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Certificates' },
  ];

  loading = signal(true);
  error = signal('');
  dash = signal<CertificatesDashboard | null>(null);

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.get<CertificatesDashboard>('/api/student/documents/dashboard').subscribe({
      next: (data) => {
        this.dash.set(data ?? null);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || err?.message || 'Failed to load certificates dashboard.');
        this.loading.set(false);
      },
    });
  }

  typeLabel(type: string | undefined | null): string {
    const t = (type || '').toUpperCase();
    switch (t) {
      case 'ID_CARD':
        return 'ID card';
      case 'BONAFIDE':
        return 'Bonafide';
      case 'CHARACTER_CERTIFICATE':
        return 'Character';
      case 'TRANSFER_CERTIFICATE':
        return 'Transfer certificate';
      default:
        return type || '—';
    }
  }
}
