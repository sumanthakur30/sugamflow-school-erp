import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { TenantContextService } from '../../core/tenant-context.service';
import {
  classSectionOf,
  formatDueDate,
  formatOutstandingAmount,
  humanizeFeeStatus,
} from '../../shared/finance-ui/fee-outstanding.format';
import { ClientPager, SfTablePagerComponent } from '../../shared/ui';
import { defaultDemandPeriodKey } from './demand-period';
import {
  FOLLOW_UPS_OPEN_PATH,
  FOLLOW_UP_EMPTY_COPY,
  buildFollowUpActionBody,
  followUpActionPath,
  followUpActionStatusMessage,
  normalizeFollowUpRows,
  type FeeFollowUpRow,
} from './fee-followups';

type DeskTab = 'defaulters' | 'followups' | 'demand';

@Component({
  selector: 'sf-fee-desk',
  standalone: true,
  imports: [CommonModule, FormsModule, SfTablePagerComponent],
  templateUrl: './fee-desk.component.html',
  styleUrls: ['../../shared/admin-page.scss'],
})
export class FeeDeskComponent implements OnInit, OnDestroy {
  readonly defaulterPager = new ClientPager();
  readonly followUpPager = new ClientPager();
  readonly batchPager = new ClientPager();
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly tenantContext = inject(TenantContextService);
  private campusReadySub?: Subscription;

  /** Shared with Finance › Collections (D4). */
  readonly classOf = classSectionOf;
  readonly dueOf = formatDueDate;
  readonly moneyOf = formatOutstandingAmount;
  readonly statusOf = humanizeFeeStatus;
  readonly followUpEmptyCopy = FOLLOW_UP_EMPTY_COPY;

  tab: DeskTab = 'defaulters';
  loading = false;
  followUpsLoading = false;
  busy = false;
  error = '';
  status = '';
  defaulters: any[] = [];
  followUps: FeeFollowUpRow[] = [];
  structures: any[] = [];
  demand: any = null;
  demandBatches: any[] = [];

  structureKey = '';
  studentRef = '';
  studentName = '';
  classSection = '';
  /** FF-6 / D6 — filled from session start month + now on init. */
  periodKey = '';

  batchClassSection = '';
  batchPeriodKey = '';
  batchGeneratePdf = true;
  batchEnqueueFollowUps = true;

  ngOnInit(): void {
    this.applyDemandPeriodDefaults();
    this.campusReadySub = this.tenantContext.whenCampusReady().subscribe(() => this.reload());
  }

  /** Sensible YYYY-MM from fee sessionStartMonth (default Apr) clamped to now. */
  private applyDemandPeriodDefaults(): void {
    const sessionId = this.auth.getSessionId();
    const apply = (sessionStartMonth?: number | null) => {
      const period = defaultDemandPeriodKey({
        sessionStartMonth,
        academicSessionId: sessionId,
      });
      if (!this.periodKey) {
        this.periodKey = period;
      }
      if (!this.batchPeriodKey) {
        this.batchPeriodKey = period;
      }
    };
    this.api.get<any>('/api/config/modules/fee').subscribe({
      next: (doc) => {
        const start = Number(doc?.settings?.sessionStartMonth);
        apply(Number.isFinite(start) ? start : 4);
      },
      error: () => apply(4),
    });
  }

  ngOnDestroy(): void {
    this.campusReadySub?.unsubscribe();
  }

  setTab(tab: DeskTab): void {
    this.tab = tab;
    this.error = '';
    this.status = '';
    if (tab === 'followups') {
      this.loadFollowUps();
    } else if (tab === 'demand') {
      this.loadBatches();
    }
  }

  reload(): void {
    this.loading = true;
    this.error = '';
    this.api.get<any[]>('/api/fee/defaulters').subscribe({
      next: (rows) => {
        this.defaulters = rows || [];
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message ?? 'Could not load fee defaulters';
      },
    });
    if (this.tab === 'followups') {
      this.loadFollowUps();
    }
    this.loadBatches();
    this.api.get<any>('/api/fee/finance/bootstrap').subscribe({
      next: (boot) => {
        this.structures = boot?.structures || boot?.feeStructures || [];
        if (!this.structureKey && this.structures.length) {
          this.structureKey = String(
            this.structures[0].definitionKey || this.structures[0].key || '',
          );
        }
      },
      error: () => {
        this.structures = [];
      },
    });
  }

  /** OPEN fee_followup_task rows (V12 FeeFollowUpService). */
  loadFollowUps(): void {
    this.followUpsLoading = true;
    this.api.get<unknown[]>(FOLLOW_UPS_OPEN_PATH).subscribe({
      next: (rows) => {
        this.followUps = normalizeFollowUpRows(rows);
        this.followUpsLoading = false;
      },
      error: (err) => {
        this.followUps = [];
        this.followUpsLoading = false;
        this.error = err?.error?.message ?? 'Could not load follow-up tasks';
      },
    });
  }

  loadBatches(): void {
    this.api.get<any[]>('/api/fee/finance/demand-bills/batches').subscribe({
      next: (rows) => {
        this.demandBatches = rows || [];
      },
      error: () => {
        this.demandBatches = [];
      },
    });
  }

  /** Legacy due-reminder outbox run — secondary to V12 follow-up queue. */
  sendReminders(): void {
    this.busy = true;
    this.error = '';
    this.status = '';
    this.api.post<any>('/api/fee/due-reminders/run', {}).subscribe({
      next: (result) => {
        this.busy = false;
        this.status = `Legacy reminders sent: ${result?.reminded ?? result?.sent ?? 0}`;
        this.reload();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Could not send fee reminders';
      },
    });
  }

  followUpAction(row: FeeFollowUpRow | any, action: string): void {
    if (!row?.id || this.busy) {
      return;
    }
    this.busy = true;
    this.error = '';
    const body = buildFollowUpActionBody(action);
    this.api.post<any>(followUpActionPath(String(row.id)), body).subscribe({
      next: () => {
        this.busy = false;
        this.status = followUpActionStatusMessage(action);
        this.loadFollowUps();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Follow-up action failed';
      },
    });
  }

  generateBatch(): void {
    this.busy = true;
    this.error = '';
    this.status = '';
    this.api
      .post<any>('/api/fee/finance/demand-bills/batches', {
        classSection: this.batchClassSection || undefined,
        periodKey: this.batchPeriodKey || undefined,
        structureKey: this.structureKey || undefined,
        generatePdf: this.batchGeneratePdf,
        enqueueFollowUps: this.batchEnqueueFollowUps,
        idempotencyKey: crypto.randomUUID(),
      })
      .subscribe({
        next: (result) => {
          this.busy = false;
          const created = result?.totalBills ?? result?.bulk?.created ?? 0;
          this.status = `Demand batch created (${created} bills)`;
          this.loadBatches();
          if (this.tab === 'followups') {
            this.loadFollowUps();
          }
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Could not create demand batch';
        },
      });
  }

  dispatchBatch(batch: any): void {
    if (!batch?.id || this.busy) {
      return;
    }
    this.busy = true;
    this.error = '';
    this.api
      .post<any>(`/api/fee/finance/demand-bills/batches/${batch.id}/dispatch`, {
        generatePdf: true,
      })
      .subscribe({
        next: () => {
          this.busy = false;
          this.status = 'WhatsApp dispatch queued for batch';
          this.loadBatches();
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Dispatch failed';
        },
      });
  }

  previewDemand(): void {
    this.busy = true;
    this.error = '';
    this.demand = null;
    this.api.post<any>('/api/fee/finance/demands/preview', this.demandBody()).subscribe({
      next: (row) => {
        this.busy = false;
        this.demand = row;
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Demand preview failed';
      },
    });
  }

  createDemand(): void {
    this.busy = true;
    this.error = '';
    this.api.post<any>('/api/fee/finance/demands', this.demandBody()).subscribe({
      next: () => {
        this.busy = false;
        this.status = 'Demand bill created';
        this.reload();
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Could not create demand bill';
      },
    });
  }

  amountOf(row: any): string {
    const answers = row?.answers || {};
    return formatOutstandingAmount(row?.amount ?? answers.amount ?? row?.netAmount);
  }

  nameOf(row: any): string {
    const answers = row?.answers || {};
    return row?.studentName || answers.studentName || answers.fullName || row?.admissionNo || '—';
  }

  private demandBody(): Record<string, unknown> {
    return {
      structureKey: this.structureKey || undefined,
      studentRef: this.studentRef || undefined,
      studentName: this.studentName || undefined,
      classSection: this.classSection || undefined,
      periodKey: this.periodKey || undefined,
    };
  }
}