import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { TenantContextService } from '../../core/tenant-context.service';
import {
  SfBadgeComponent,
  SfEmptyStateComponent,
  SfPageHeaderComponent,
} from '../../shared/ui/layout-primitives.component';
import { DialogService } from '../../shared/ui/dialog.service';
import { filterApprovalTasks } from './approval-inbox.util';

export interface ApprovalTask {
  id: string;
  instanceId: string;
  workflowKey?: string;
  entityType?: string;
  entityId?: string;
  title?: string;
  stepName?: string;
  assigneeRole?: string;
  status?: string;
  slaDueAt?: string;
  overdue?: boolean;
  context?: Record<string, unknown>;
  instanceStatus?: string;
}

@Component({
  selector: 'sf-approval-inbox',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    SfPageHeaderComponent,
    SfBadgeComponent,
    SfEmptyStateComponent,
  ],
  templateUrl: './approval-inbox.component.html',
  styleUrls: ['../../shared/admin-page.scss', './approval-inbox.component.scss'],
})
export class ApprovalInboxComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly tenant = inject(TenantContextService);
  private readonly dialogs = inject(DialogService);
  private campusSub?: Subscription;

  loading = true;
  busy = false;
  error = '';
  statusMsg = '';
  filterWorkflow = '';
  filterOverdueOnly = false;
  tasks: ApprovalTask[] = [];
  selected: ApprovalTask | null = null;
  history: any[] = [];
  remarks = '';

  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Approval Inbox' },
  ];

  ngOnInit(): void {
    this.campusSub = this.tenant.whenCampusReady().subscribe(() => this.reload());
  }

  ngOnDestroy(): void {
    this.campusSub?.unsubscribe();
  }

  reload(): void {
    this.loading = true;
    this.error = '';
    this.api.get<ApprovalTask[]>('/api/workflows/runtime/inbox').subscribe({
      next: (rows) => {
        this.tasks = rows ?? [];
        this.loading = false;
        if (this.selected) {
          const still = this.tasks.find((t) => t.id === this.selected?.id);
          if (still) {
            this.open(still);
          } else {
            this.selected = null;
            this.history = [];
          }
        }
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message ?? 'Failed to load approval inbox';
      },
    });
  }

  get filtered(): ApprovalTask[] {
    return filterApprovalTasks(this.tasks, this.filterWorkflow, this.filterOverdueOnly);
  }

  get workflowKeys(): string[] {
    return [...new Set(this.tasks.map((t) => t.workflowKey || '').filter(Boolean))].sort();
  }

  open(task: ApprovalTask): void {
    this.selected = task;
    this.remarks = '';
    this.history = [];
    this.statusMsg = '';
    if (!task.instanceId) {
      return;
    }
    this.api.get<any[]>(`/api/workflows/runtime/instances/${task.instanceId}/history`).subscribe({
      next: (rows) => (this.history = rows ?? []),
      error: () => (this.history = []),
    });
  }

  async decide(action: 'APPROVE' | 'REJECT' | 'RETURN'): Promise<void> {
    if (!this.selected) {
      return;
    }
    const label =
      action === 'APPROVE' ? 'Approve' : action === 'REJECT' ? 'Reject' : 'Return for correction';
    const ok = await this.dialogs.confirm(
      action === 'APPROVE'
        ? 'The next workflow step will open, or the request will complete.'
        : action === 'REJECT'
          ? 'This will reject the request and close the workflow.'
          : 'The request will return to the previous step for correction.',
      {
        title: `${label} this request?`,
        confirmLabel: label,
        tone: action === 'REJECT' ? 'danger' : 'default',
      },
    );
    if (!ok) {
      return;
    }
    this.busy = true;
    this.error = '';
    const task = this.selected;
    const domain = this.domainRequest(task, action);
    const call$ = domain
      ? this.api.post(domain.path, domain.body)
      : this.api.post(`/api/workflows/runtime/tasks/${task.id}/decide`, {
          action,
          remarks: this.remarks || undefined,
        });
    call$.subscribe({
      next: () => {
        this.busy = false;
        this.statusMsg = `${label} recorded`;
        this.selected = null;
        this.history = [];
        this.remarks = '';
        this.reload();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? `Failed to ${label.toLowerCase()}`;
      },
    });
  }

  /**
   * Prefer legacy domain act/decide endpoints so status columns stay authoritative;
   * those paths already sync the runtime inbox.
   */
  private domainRequest(
    task: ApprovalTask,
    action: string,
  ): { path: string; body: Record<string, unknown> } | null {
    const type = (task.entityType || '').toUpperCase();
    const id = task.entityId;
    if (!id) {
      return null;
    }
    if (type === 'FEE_ADJUSTMENT') {
      if (action === 'RETURN') {
        return null;
      }
      return {
        path: `/api/fee/finance/adjustments/${id}/decision`,
        body: {
          status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
          reason: this.remarks || undefined,
        },
      };
    }
    if (type === 'ADMISSION_APPLICATION') {
      return {
        path: `/api/admission/applications/${id}/actions`,
        body: {
          action:
            action === 'APPROVE' ? 'APPROVE' : action === 'REJECT' ? 'REJECT' : 'REQUEST_INFO',
          comment: this.remarks || undefined,
        },
      };
    }
    if (type === 'LEAVE_REQUEST') {
      return {
        path: `/api/student/desk/items/${id}/status`,
        body: {
          status:
            action === 'APPROVE' ? 'APPROVED' : action === 'REJECT' ? 'REJECTED' : 'RETURNED',
          note: this.remarks || undefined,
        },
      };
    }
    if (type === 'EXAM_RECORD') {
      return {
        path: `/api/exam/records/${id}/actions`,
        body: {
          action:
            action === 'APPROVE' ? 'APPROVE' : action === 'REJECT' ? 'REJECT' : 'REQUEST_INFO',
          comment: this.remarks || undefined,
        },
      };
    }
    if (type === 'PAYROLL_RUN') {
      return {
        path: `/api/payroll/records/${id}/actions`,
        body: {
          action:
            action === 'APPROVE' ? 'APPROVE' : action === 'REJECT' ? 'REJECT' : 'REQUEST_INFO',
          comment: this.remarks || undefined,
        },
      };
    }
    return null;
  }

  roleLabel(): string {
    return this.auth.getRole() || 'Staff';
  }
}
