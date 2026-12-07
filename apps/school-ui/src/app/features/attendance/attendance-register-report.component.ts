import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { TenantContextService } from '../../core/tenant-context.service';
import { SfPageHeaderComponent, SfSkeletonComponent } from '../../shared/ui';
import {
  AttendancePeriod,
  AttendanceSection,
} from '../../shared/attendance-roster/attendance-roster.models';
import { AttendanceWorkspaceComponent } from './attendance-workspace.component';

@Component({
  selector: 'sf-attendance-register-report',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    SfPageHeaderComponent,
    SfSkeletonComponent,
    AttendanceWorkspaceComponent,
  ],
  templateUrl: './attendance-register-report.component.html',
  styleUrls: ['../../shared/admin-page.scss', './attendance-register-report.component.scss'],
})
export class AttendanceRegisterReportComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly tenantContext = inject(TenantContextService);
  private campusSub?: Subscription;

  /** Shell Module › Slot crumbs come from sf-attendance-workspace (PRE-ATT). */
  readonly breadcrumbs: { label: string; link?: string }[] = [];

  sections: AttendanceSection[] = [];
  periods: AttendancePeriod[] = [];
  sectionId = '';
  periodId = '';
  date = this.todayLocal();
  loading = signal(true);
  busy = signal(false);
  error = signal('');
  status = signal('');

  ngOnInit(): void {
    this.loadPeriods();
    this.campusSub = this.tenantContext.whenCampusReady().subscribe(() => this.loadSections());
  }

  ngOnDestroy(): void {
    this.campusSub?.unsubscribe();
  }

  loadSections(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.get<AttendanceSection[]>('/api/academic/sections').subscribe({
      next: (items) => {
        this.sections = items ?? [];
        if (!this.sectionId && this.sections.length) {
          this.sectionId = this.sections[0].id;
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.message ?? 'Failed to load sections');
      },
    });
  }

  private loadPeriods(): void {
    this.api.get<AttendancePeriod[]>('/api/academic/timetable/periods').subscribe({
      next: (items) => {
        this.periods = (items ?? [])
          .filter((period) => !period.breakPeriod)
          .slice()
          .sort(
            (a, b) =>
              Number(a.periodNo ?? Number.MAX_SAFE_INTEGER) -
              Number(b.periodNo ?? Number.MAX_SAFE_INTEGER),
          );
      },
      error: () => {
        this.periods = [];
      },
    });
  }

  download(format: 'PDF' | 'EXCEL' | 'CSV'): void {
    if (!this.sectionId || !this.date) {
      this.error.set('Pick a section and date first');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.status.set('');
    let path =
      `/api/attendance/roster/register?sectionId=${encodeURIComponent(this.sectionId)}` +
      `&date=${encodeURIComponent(this.date)}&format=${encodeURIComponent(format)}`;
    if (this.periodId) {
      path += `&periodId=${encodeURIComponent(this.periodId)}`;
    }
    this.api.get<any>(path).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.saveBase64File(res);
        this.status.set(`${format} register downloaded`);
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(err?.error?.message ?? 'Register export failed');
      },
    });
  }

  private saveBase64File(res: any): void {
    const b64 = String(res?.contentBase64 || '');
    if (!b64) {
      this.error.set('Export returned empty content');
      return;
    }
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: res.contentType || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = res.fileName || 'attendance-register.pdf';
    a.click();
    URL.revokeObjectURL(url);
  }

  private todayLocal(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}
