import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { ModuleBootstrapService } from '../../core/module-bootstrap.service';
import { ModuleRuntimeHealthService } from '../../core/module-runtime-health.service';
import { bootstrapErrorView } from '../../core/module-bootstrap.util';
import { SfErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { mapHttpError, type SfHttpErrorView } from '../../shared/ui/http-error.util';
import { InventoryWorkspaceComponent } from '../inventory/inventory-workspace.component';

type OpsTab = 'library' | 'hostel' | 'transport' | 'payroll';

@Component({
  selector: 'sf-ops',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SfErrorBannerComponent, InventoryWorkspaceComponent],
  templateUrl: './ops.component.html',
  styleUrls: ['../../shared/admin-page.scss'],
})
export class OpsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly runtimeHealth = inject(ModuleRuntimeHealthService);

  tab: OpsTab = 'library';
  loading = true;
  error: SfHttpErrorView | null = null;
  status = '';
  busy = false;

  library: any = null;
  hostel: any = null;
  transport: any = null;
  payroll: any = null;
  libraryUnavailable = false;
  hostelUnavailable = false;

  overdueDays = 10;
  bedsRequested = 1;
  occupiedBeds = 5;
  distanceKm = 12;
  basicPay = 25000;

  preview: any = null;

  ngOnInit(): void {
    this.reload();
  }

  setTab(t: OpsTab): void {
    this.tab = t;
    this.preview = null;
    this.error = null;
  }

  reload(): void {
    this.loading = true;
    this.error = null;
    this.libraryUnavailable = false;
    this.hostelUnavailable = false;
    const paths = [
      this.api.get<any>('/api/library/ops/bootstrap'),
      this.api.get<any>('/api/hostel/ops/bootstrap'),
      this.api.get<any>('/api/transport/ops/bootstrap'),
      this.api.get<any>('/api/payroll/ops/bootstrap'),
    ];
    let done = 0;
    const finish = () => {
      done++;
      if (done === 4) {
        this.loading = false;
        this.preferHealthyTab();
      }
    };
    paths[0].subscribe({
      next: (d) => {
        this.library = d;
        this.libraryUnavailable = false;
        this.runtimeHealth.markHealthy('/api/library/bootstrap');
        finish();
      },
      error: (err) => {
        this.library = null;
        if (ModuleBootstrapService.isServiceUnavailable(err)) {
          this.libraryUnavailable = true;
          this.runtimeHealth.markUnhealthy('/api/library/bootstrap');
        } else if (!this.error) {
          this.error = bootstrapErrorView(err, 'Library ops bootstrap failed');
        }
        finish();
      },
    });
    paths[1].subscribe({
      next: (d) => {
        this.hostel = d;
        this.hostelUnavailable = false;
        this.runtimeHealth.markHealthy('/api/hostel/bootstrap');
        finish();
      },
      error: (err) => {
        this.hostel = null;
        if (ModuleBootstrapService.isServiceUnavailable(err)) {
          this.hostelUnavailable = true;
          this.runtimeHealth.markUnhealthy('/api/hostel/bootstrap');
        }
        finish();
      },
    });
    paths[2].subscribe({
      next: (d) => {
        this.transport = d;
        finish();
      },
      error: () => {
        this.transport = null;
        finish();
      },
    });
    paths[3].subscribe({
      next: (d) => {
        this.payroll = d;
        finish();
      },
      error: () => {
        this.payroll = null;
        finish();
      },
    });
  }

  private preferHealthyTab(): void {
    if (this.tab === 'library' && this.libraryUnavailable) {
      this.tab = this.hostelUnavailable ? 'transport' : 'hostel';
    } else if (this.tab === 'hostel' && this.hostelUnavailable) {
      this.tab = this.libraryUnavailable ? 'transport' : 'library';
    }
  }

  payload(def: any): any {
    return def?.payload || def || {};
  }

  previewLibraryFine(): void {
    this.busy = true;
    this.api.post<any>('/api/library/ops/fines/preview', { overdueDays: this.overdueDays }).subscribe({
      next: (p) => {
        this.busy = false;
        this.preview = p;
        this.status = `Library fine ${p.fineAmount} ${p.currency}`;
      },
      error: (err) => {
        this.busy = false;
        this.error = mapHttpError(err, 'Fine preview failed');
      },
    });
  }

  previewHostelAllocation(): void {
    this.busy = true;
    this.api
      .post<any>('/api/hostel/ops/allocations/preview', {
        bedsRequested: this.bedsRequested,
        occupiedBeds: this.occupiedBeds,
      })
      .subscribe({
        next: (p) => {
          this.busy = false;
          this.preview = p;
          this.status = `Hostel canAllocate=${p.canAllocate} available=${p.availableBeds}`;
        },
        error: (err) => {
          this.busy = false;
          this.error = mapHttpError(err, 'Allocation preview failed');
        },
      });
  }

  previewTransportFare(): void {
    this.busy = true;
    this.api.post<any>('/api/transport/ops/fares/preview', { distanceKm: this.distanceKm }).subscribe({
      next: (p) => {
        this.busy = false;
        this.preview = p;
        this.status = `Transport fare ${p.fareAmount} ${p.currency}`;
      },
      error: (err) => {
        this.busy = false;
        this.error = mapHttpError(err, 'Fare preview failed');
      },
    });
  }

  previewPayrollPayslip(): void {
    this.busy = true;
    this.api.post<any>('/api/payroll/ops/payslips/preview', { basicPay: this.basicPay }).subscribe({
      next: (p) => {
        this.busy = false;
        this.preview = p;
        this.status = `Payroll net ${p.netPay} ${p.currency}`;
      },
      error: (err) => {
        this.busy = false;
        this.error = mapHttpError(err, 'Payslip preview failed');
      },
    });
  }
}
