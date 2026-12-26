import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { TenantContextService } from '../../core/tenant-context.service';
import { StudentsWorkspaceComponent } from '../students/students-workspace.component';

type ClassGenderRow = {
  className: string;
  total: number;
  boys: number;
  girls: number;
  unspecified: number;
};

type ClassGenderReport = {
  rows: ClassGenderRow[];
  totals: ClassGenderRow;
  scope?: { branchId?: string; academicSessionId?: string };
};

type ClassOption = { name: string };

@Component({
  selector: 'sf-class-gender-report',
  standalone: true,
  imports: [CommonModule, FormsModule, StudentsWorkspaceComponent],
  templateUrl: './class-gender-report.component.html',
  styleUrls: ['../../shared/admin-page.scss', './class-gender-report.component.scss'],
})
export class ClassGenderReportComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly tenantContext = inject(TenantContextService);
  private campusSub?: Subscription;

  loading = true;
  error = '';
  status = '';
  className = '';
  classes: string[] = [];
  rows: ClassGenderRow[] = [];
  totals: ClassGenderRow = { className: 'Total', total: 0, boys: 0, girls: 0, unspecified: 0 };
  branchId = '';
  academicSessionId = '';

  ngOnInit(): void {
    this.campusSub = this.tenantContext.whenCampusReady().subscribe(() => this.reload());
  }

  ngOnDestroy(): void {
    this.campusSub?.unsubscribe();
  }

  reload(): void {
    this.loading = true;
    this.error = '';
    const params = this.query();
    this.api.get<{ classes?: ClassOption[] }>(`/api/student/directory/class-options${params}`).subscribe({
      next: (res) => {
        this.classes = (res?.classes ?? []).map((item) => item.name).filter(Boolean);
      },
      error: () => {
        this.classes = [];
      },
    });
    this.api.get<ClassGenderReport>(`/api/student/directory/class-gender${params}`).subscribe({
      next: (report) => {
        this.rows = report?.rows ?? [];
        this.totals = report?.totals ?? this.totals;
        this.branchId = report?.scope?.branchId ?? '';
        this.academicSessionId = report?.scope?.academicSessionId ?? '';
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message ?? 'Could not load the class-wise Boys and Girls report';
      },
    });
  }

  exportCsv(): void {
    this.api.getBlob(`/api/student/directory/class-gender.csv${this.query()}`).subscribe({
      next: (blob) => this.saveBlob(blob, 'class-gender-count.csv'),
      error: (err) => (this.error = err?.error?.message ?? 'CSV export failed'),
    });
  }

  exportFile(format: 'EXCEL' | 'PDF'): void {
    const params = this.query();
    const join = params ? '&' : '?';
    this.api
      .get<{ contentBase64?: string; contentType?: string; fileName?: string }>(
        `/api/student/directory/class-gender/export${params}${join}format=${format}`,
      )
      .subscribe({
        next: (res) => {
          const b64 = String(res?.contentBase64 || '');
          if (!b64) {
            this.error = `${format} export returned empty content`;
            return;
          }
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const blob = new Blob([bytes], {
            type:
              res.contentType ||
              (format === 'PDF'
                ? 'application/pdf'
                : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
          });
          this.saveBlob(blob, res.fileName || (format === 'PDF' ? 'class-gender-count.pdf' : 'class-gender-count.xlsx'));
        },
        error: (err) => (this.error = err?.error?.message ?? `${format} export failed`),
      });
  }

  barWidth(value: number): string {
    const max = Math.max(this.totals.total, 1);
    return `${Math.round((Math.max(value, 0) / max) * 100)}%`;
  }

  private query(): string {
    const params = new URLSearchParams();
    if (this.status) params.set('status', this.status);
    if (this.className) params.set('className', this.className);
    const text = params.toString();
    return text ? `?${text}` : '';
  }

  private saveBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  }
}
