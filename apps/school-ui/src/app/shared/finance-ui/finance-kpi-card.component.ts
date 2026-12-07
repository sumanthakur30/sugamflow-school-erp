import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FinanceKpi } from './finance-dashboard.models';
import { SfKpiCardComponent, type SfKpiTone } from '../ui/layout-primitives.component';

/**
 * Thin adapter over unified `sf-kpi-card` (PRE-DS).
 * Keeps the FinanceKpi model + selector so income-expense callers stay stable.
 */
@Component({
  selector: 'sf-finance-kpi-card',
  standalone: true,
  imports: [CommonModule, SfKpiCardComponent],
  template: `
    <sf-kpi-card
      [label]="kpi.label"
      [value]="kpi.value"
      [hint]="kpi.hint || ''"
      [tone]="tone"
      [trendLabel]="kpi.trendLabel || ''"
      [trendUp]="kpi.trendUp ?? null"
      [actionLabel]="kpi.actionLabel || ''"
      [clickable]="clickable"
      [selected]="selected"
      (activated)="activate()"
    />
  `,
})
export class FinanceKpiCardComponent {
  @Input({ required: true }) kpi!: FinanceKpi;
  @Input() selected = false;
  @Output() action = new EventEmitter<FinanceKpi>();

  get tone(): SfKpiTone {
    return (this.kpi?.tone || 'neutral') as SfKpiTone;
  }

  get clickable(): boolean {
    return !!(this.kpi?.actionTab || this.kpi?.actionLink || this.kpi?.key);
  }

  activate(): void {
    if (!this.clickable) return;
    this.action.emit(this.kpi);
  }
}
