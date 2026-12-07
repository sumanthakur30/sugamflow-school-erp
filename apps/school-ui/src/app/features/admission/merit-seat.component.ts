import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { canManageAdmissions } from '../../core/admission-access.util';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import {
  SfEmptyStateComponent,
  SfErrorBannerComponent,
  SfPageHeaderComponent,
  SfSkeletonComponent,
  mapHttpError,
  type SfHttpErrorView,
} from '../../shared/ui';
import {
  MeritCandidate,
  MeritDeskSummary,
  MeritSeatPool,
  canOfferOrAllocate,
  formatScore,
  poolDraftValid,
  seatStatusClass,
} from './merit-seat.util';
import { AdmissionsWorkspaceComponent } from './admissions-workspace.component';

type MeritDesk = {
  featureEnabled?: boolean;
  canManage?: boolean;
  pools?: MeritSeatPool[];
  selectedClass?: string | null;
  selectedPool?: MeritSeatPool | null;
  candidates?: MeritCandidate[];
  summary?: MeritDeskSummary;
  emptyHint?: string;
  scoreKeys?: string[];
};

type MeritRankResult = {
  pool?: MeritSeatPool;
  candidates?: MeritCandidate[];
  summary?: MeritDeskSummary;
  ranked?: number;
};

@Component({
  selector: 'sf-merit-seat',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    SfPageHeaderComponent,
    SfSkeletonComponent,
    SfErrorBannerComponent,
    SfEmptyStateComponent,
    AdmissionsWorkspaceComponent,
  ],
  templateUrl: './merit-seat.component.html',
  styleUrls: ['../../shared/admin-page.scss', './merit-seat.component.scss'],
})
export class MeritSeatComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** Shell Module › Slot crumbs come from sf-admissions-workspace (PRE-ADM). */
  readonly breadcrumbs: { label: string; link?: string }[] = [];

  loading = signal(true);
  busy = signal(false);
  error = signal<SfHttpErrorView | null>(null);
  statusMsg = signal('');

  canManage = false;
  pools: MeritSeatPool[] = [];
  selectedClass = '';
  selectedPool: MeritSeatPool | null = null;
  candidates: MeritCandidate[] = [];
  summary: MeritDeskSummary | null = null;
  emptyHint = '';
  scoreKeys: string[] = [];

  poolClass = '';
  poolCapacity: number | null = 30;
  scoreDrafts: Record<string, string> = {};

  ngOnInit(): void {
    this.canManage = canManageAdmissions(this.auth.getRole(), this.auth.getPermissions());
    const fromQuery = this.route.snapshot.queryParamMap.get('class') || '';
    this.reload(fromQuery || undefined);
  }

  reload(classLabel?: string): void {
    this.loading.set(true);
    this.error.set(null);
    const q = classLabel?.trim()
      ? `?classLabel=${encodeURIComponent(classLabel.trim())}`
      : this.selectedClass
        ? `?classLabel=${encodeURIComponent(this.selectedClass)}`
        : '';
    this.api.get<MeritDesk>(`/api/admission/merit/desk${q}`).subscribe({
      next: (desk) => {
        this.applyDesk(desk);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(mapHttpError(err, 'Could not load merit & seat desk.'));
        this.loading.set(false);
      },
    });
  }

  selectClass(classLabel: string): void {
    this.selectedClass = classLabel;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: classLabel ? { class: classLabel } : {},
      replaceUrl: true,
    });
    this.reload(classLabel);
  }

  savePool(): void {
    if (!this.canManage || !poolDraftValid(this.poolClass, this.poolCapacity)) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.statusMsg.set('');
    this.api
      .put<MeritSeatPool>('/api/admission/merit/pools', {
        classLabel: this.poolClass.trim(),
        capacity: Number(this.poolCapacity),
      })
      .subscribe({
        next: (pool) => {
          this.busy.set(false);
          this.statusMsg.set(`Seat pool saved for ${pool.classLabel} (${pool.capacity} seats).`);
          this.poolClass = pool.classLabel;
          this.selectClass(pool.classLabel);
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(mapHttpError(err, 'Could not save seat pool.'));
        },
      });
  }

  deleteSelectedPool(): void {
    if (!this.canManage || !this.selectedPool?.id) {
      return;
    }
    const label = this.selectedPool.classLabel;
    if (!confirm(`Delete seat pool for ${label}? Merit ranks stay on applications.`)) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api.delete<{ deleted: boolean }>(`/api/admission/merit/pools/${this.selectedPool.id}`).subscribe({
      next: () => {
        this.busy.set(false);
        this.statusMsg.set(`Deleted seat pool for ${label}.`);
        this.selectedClass = '';
        this.selectedPool = null;
        this.reload();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(mapHttpError(err, 'Could not delete seat pool.'));
      },
    });
  }

  rankAndFill(): void {
    if (!this.canManage || !this.selectedPool?.id) {
      return;
    }
    if (
      !confirm(
        `Rank applications for ${this.selectedPool.classLabel} and fill ${this.selectedPool.capacity} seats? Allocated and declined rows are kept.`,
      )
    ) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.statusMsg.set('');
    this.api
      .post<MeritRankResult>(`/api/admission/merit/pools/${this.selectedPool.id}/rank`, {})
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          this.candidates = result.candidates ?? [];
          this.summary = result.summary ?? null;
          if (result.pool) {
            this.selectedPool = result.pool;
            this.pools = this.pools.map((p) => (p.id === result.pool!.id ? result.pool! : p));
          }
          this.syncScoreDrafts();
          this.statusMsg.set(
            `Ranked ${result.candidates?.length ?? 0} applicant(s). Top seats offered; remainder waitlisted.`,
          );
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(mapHttpError(err, 'Rank & fill failed.'));
        },
      });
  }

  saveScore(row: MeritCandidate): void {
    if (!this.canManage) {
      return;
    }
    const raw = this.scoreDrafts[row.applicationId];
    this.busy.set(true);
    this.error.set(null);
    this.api
      .put<MeritCandidate>(`/api/admission/merit/applications/${row.applicationId}/score`, {
        score: raw === '' || raw == null ? null : raw,
      })
      .subscribe({
        next: (updated) => {
          this.busy.set(false);
          this.patchCandidate(updated);
          this.statusMsg.set(`Score updated for ${updated.fullName || 'applicant'}.`);
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(mapHttpError(err, 'Could not save score.'));
        },
      });
  }

  setStatus(row: MeritCandidate, seatStatus: string): void {
    if (!this.canManage) {
      return;
    }
    if (
      (seatStatus === 'OFFERED' || seatStatus === 'ALLOCATED') &&
      !canOfferOrAllocate(this.summary, row.seatStatus)
    ) {
      this.error.set({
        message: 'No remaining seats in this pool. Waitlist the applicant or raise capacity.',
      });
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api
      .put<MeritCandidate>(`/api/admission/merit/applications/${row.applicationId}/seat-status`, {
        seatStatus,
      })
      .subscribe({
        next: (updated) => {
          this.busy.set(false);
          this.patchCandidate(updated);
          this.statusMsg.set(
            `${updated.fullName || 'Applicant'} → ${updated.seatStatusLabel || seatStatus}.`,
          );
          // Refresh pool counters from desk.
          this.reload(this.selectedClass);
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(mapHttpError(err, 'Could not update seat status.'));
        },
      });
  }

  statusClass(status: string | null | undefined): string {
    return seatStatusClass(status);
  }

  scoreText(score: number | string | null | undefined): string {
    return formatScore(score);
  }

  private applyDesk(desk: MeritDesk): void {
    this.canManage =
      Boolean(desk.canManage) ||
      canManageAdmissions(this.auth.getRole(), this.auth.getPermissions());
    this.pools = desk.pools ?? [];
    this.selectedClass = desk.selectedClass || '';
    this.selectedPool = desk.selectedPool ?? null;
    this.candidates = desk.candidates ?? [];
    this.summary = desk.summary ?? null;
    this.emptyHint = desk.emptyHint || '';
    this.scoreKeys = desk.scoreKeys ?? [];
    if (this.selectedPool) {
      this.poolClass = this.selectedPool.classLabel;
      this.poolCapacity = this.selectedPool.capacity;
    }
    this.syncScoreDrafts();
  }

  private syncScoreDrafts(): void {
    const next: Record<string, string> = {};
    for (const row of this.candidates) {
      next[row.applicationId] =
        row.score === null || row.score === undefined ? '' : String(row.score);
    }
    this.scoreDrafts = next;
  }

  private patchCandidate(updated: MeritCandidate): void {
    this.candidates = this.candidates.map((row) =>
      row.applicationId === updated.applicationId ? { ...row, ...updated } : row,
    );
    this.syncScoreDrafts();
  }
}
