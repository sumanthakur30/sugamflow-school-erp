import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { TenantContextService } from '../../core/tenant-context.service';
import { SfPageHeaderComponent, SfSkeletonComponent } from '../../shared/ui';
import { AttendanceSection } from '../../shared/attendance-roster/attendance-roster.models';
import {
  AttendancePercentageRow,
  AttendancePercentageSummary,
  formatPercentage,
  sortPercentageRows,
} from './attendance-percentage-report.model';
import { AttendanceWorkspaceComponent } from './attendance-workspace.component';

@Component({
  selector: 'sf-attendance-percentage-report',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    SfPageHeaderComponent,
    SfSkeletonComponent,
    AttendanceWorkspaceComponent,
  ],
  templateUrl: './attendance-percentage-report.component.html',
  styleUrls: ['../../shared/admin-page.scss', './attendance-percentage-report.component.scss'],
})
export class AttendancePercentageReportComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly tenantContext = inject(TenantContextService);
  private campusSub?: Subscription;

  /** Shell Module › Slot crumbs come from sf-attendance-workspace (PRE-ATT). */
  readonly breadcrumbs: { label: string; link?: string }[] = [];

  sections: AttendanceSection[] = [];
  sectionId = '';
  rows: AttendancePercentageRow[] = [];
  from = '';
  to = '';
  loading = signal(true);
  busy = signal(false);
  error = signal('');
  readonly formatPercentage = formatPercentage;

  ngOnInit(): void {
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
        if (this.sectionId) {
          this.loadSummary();
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.message ?? 'Failed to load sections');
      },
    });
  }

  loadSummary(): void {
    if (!this.sectionId) {
      this.rows = [];
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.api
      .get<AttendancePercentageSummary>(
        `/api/attendance/roster/summary?sectionId=${encodeURIComponent(this.sectionId)}`,
      )
      .subscribe({
        next: (summary) => {
          this.from = String(summary?.from || '');
          this.to = String(summary?.to || '');
          this.rows = sortPercentageRows(summary?.students ?? []);
          this.busy.set(false);
        },
        error: (err) => {
          this.busy.set(false);
          this.rows = [];
          this.error.set(err?.error?.message ?? 'Failed to load attendance percentage');
        },
      });
  }
}
