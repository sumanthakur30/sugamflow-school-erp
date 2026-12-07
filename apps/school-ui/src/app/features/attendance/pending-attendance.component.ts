import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { TenantContextService } from '../../core/tenant-context.service';
import { AttendanceWorkspaceComponent } from './attendance-workspace.component';

interface PendingCell {
  status: string;
  sessionId?: string | null;
  rosterPath?: string;
}

interface PendingSectionRow {
  sectionId: string;
  sectionLabel: string;
  className?: string;
  sectionName?: string;
  cells: Record<string, PendingCell>;
}

@Component({
  selector: 'sf-pending-attendance',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AttendanceWorkspaceComponent],
  templateUrl: './pending-attendance.component.html',
  styles: [
    `
      .matrix-wrap {
        overflow: auto;
        max-width: 100%;
      }
      table.matrix {
        border-collapse: collapse;
        font-size: 13px;
      }
      table.matrix th,
      table.matrix td {
        border: 1px solid var(--sf-border, #d9e2dc);
        padding: 4px 6px;
        text-align: center;
        white-space: nowrap;
      }
      table.matrix th.section {
        text-align: left;
        min-width: 10rem;
        position: sticky;
        left: 0;
        background: var(--sf-panel, #fff);
        z-index: 1;
      }
      a.cell {
        display: block;
        min-width: 2.25rem;
        min-height: 1.5rem;
        border-radius: 4px;
        text-decoration: none;
        color: inherit;
        font-weight: 600;
        font-size: 11px;
      }
      a.cell.none {
        background: #fecaca;
        color: #7f1d1d;
      }
      a.cell.draft {
        background: #fde68a;
        color: #78350f;
      }
      a.cell.done {
        background: #bbf7d0;
        color: #14532d;
      }
      .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 12px;
        font-size: 13px;
      }
      .legend span {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .swatch {
        width: 14px;
        height: 14px;
        border-radius: 3px;
        display: inline-block;
      }
    `,
  ],
  styleUrls: ['../../shared/admin-page.scss'],
})
export class PendingAttendanceComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly tenantContext = inject(TenantContextService);
  private campusSub?: Subscription;

  loading = false;
  escalating = false;
  error = '';
  status = '';
  from = '';
  to = '';
  dates: string[] = [];
  sections: PendingSectionRow[] = [];
  unmarkedCount = 0;
  draftCount = 0;
  submittedCount = 0;
  pastCutoff = false;
  lateCutoffTime = '';
  escalationMinutes = 30;

  ngOnInit(): void {
    const today = this.todayLocal();
    this.to = today;
    this.from = this.addDays(today, -6);
    this.campusSub = this.tenantContext.whenCampusReady().subscribe(() => this.reload());
  }

  ngOnDestroy(): void {
    this.campusSub?.unsubscribe();
  }

  reload(): void {
    this.loading = true;
    this.error = '';
    const qs = new URLSearchParams({ from: this.from, to: this.to });
    this.api.get<any>(`/api/attendance/roster/pending-grid?${qs}`).subscribe({
      next: (grid) => {
        this.dates = grid?.dates || [];
        this.sections = grid?.sections || [];
        this.unmarkedCount = grid?.unmarkedCount ?? 0;
        this.draftCount = grid?.draftCount ?? 0;
        this.submittedCount = grid?.submittedCount ?? 0;
        this.pastCutoff = !!grid?.pastCutoff;
        this.lateCutoffTime = grid?.lateCutoffTime || '';
        this.escalationMinutes = grid?.escalationMinutes ?? 30;
        if (grid?.from) {
          this.from = grid.from;
        }
        if (grid?.to) {
          this.to = grid.to;
        }
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message ?? 'Could not load pending attendance grid';
      },
    });
  }

  runEscalation(): void {
    this.escalating = true;
    this.error = '';
    this.status = '';
    this.api.post<any>('/api/attendance/roster/pending-escalation/run', {}).subscribe({
      next: (res) => {
        this.escalating = false;
        this.status =
          res?.message ||
          `Escalation: enqueued ${res?.enqueued ?? 0}, dispatched ${res?.dispatched ?? 0}`;
      },
      error: (err) => {
        this.escalating = false;
        this.error = err?.error?.message ?? 'Escalation run failed';
      },
    });
  }

  cellClass(status: string): string {
    const key = (status || 'NONE').toUpperCase();
    if (key === 'DRAFT') {
      return 'draft';
    }
    if (key === 'SUBMITTED' || key === 'LOCKED') {
      return 'done';
    }
    return 'none';
  }

  cellLabel(status: string): string {
    const key = (status || 'NONE').toUpperCase();
    if (key === 'SUBMITTED' || key === 'LOCKED') {
      return key === 'LOCKED' ? 'L' : 'S';
    }
    if (key === 'DRAFT') {
      return 'D';
    }
    return '·';
  }

  rosterQuery(sectionId: string, date: string, cell: PendingCell | undefined): Record<string, string> {
    if (cell?.rosterPath?.includes('sectionId=')) {
      const q = cell.rosterPath.split('?')[1] || '';
      const params = new URLSearchParams(q);
      const sid = params.get('sectionId') || sectionId;
      const d = params.get('date') || date;
      return { sectionId: sid, date: d };
    }
    return { sectionId, date };
  }

  private todayLocal(): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  private addDays(iso: string, delta: number): string {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + delta);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
}