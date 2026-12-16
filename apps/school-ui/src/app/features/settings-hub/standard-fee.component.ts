import { ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import {
  AmountCell,
  FeeCategory,
  KnownHead,
  SchoolClass,
  activatePricedCells,
  bindStandardFeeMatrix,
  buildStandardFeesSaveBody,
  getOrCreateCell,
  normalizeCellAmount,
  parseCellAmount,
  standardFeesSaveHasPricedLines,
  validateStandardFeeMatrix,
} from './standard-fee-matrix';
import {
  academicClassSequence,
  suggestedCatalogGaps,
} from '../../shared/academic/academic-class-order';
import { TermPipe } from '../../shared/terminology/term.pipe';
import { mapHttpError } from '../../shared/ui/http-error.util';
import { SettingsContextBarComponent, SettingsSaveBarComponent } from '../../shared/settings';
import { SfPageHeaderComponent } from '../../shared/ui';
import { SettingsContextService } from '../settings-centre/settings-context.service';
import { HasUnsavedChanges, blockUnloadWhenDirty } from '../settings-centre/settings-dirty.guard';
import { changedFormKeys, screenScopeHint } from '../settings-centre/settings-screen';

const STANDARD_FEES: FeeCategory[] = [
  { headKey: 'ADMISSION', label: 'Admission Fee', frequency: 'OT' },
  { headKey: 'TUITION', label: 'Tuition Fee', frequency: 'M' },
  { headKey: 'ANNUAL', label: 'Annual Fee', frequency: 'Y' },
  { headKey: 'EXAM', label: 'Examination Fee', frequency: 'HY' },
  { headKey: 'COMPUTER', label: 'Computer Fee', frequency: 'Y' },
  { headKey: 'LIBRARY', label: 'Library Fee', frequency: 'Y' },
  { headKey: 'TRANSPORT', label: 'Transport Fee', frequency: 'M' },
  { headKey: 'SPORTS', label: 'Sports Fee', frequency: 'Y' },
  { headKey: 'ACTIVITY', label: 'Activity Fee', frequency: 'Y' },
  { headKey: 'DEVELOPMENT', label: 'Development Fee', frequency: 'Y' },
  { headKey: 'MISC', label: 'Other Fees', frequency: 'OT' },
];

/** Deep-link into Finance › Structures (canonical advanced editor). */
export const STRUCTURES_ADVANCED_LINK = '/admin/finance-workspace';
export const STRUCTURES_ADVANCED_QUERY = { tab: 'payments', fin: 'structures' };

@Component({
  selector: 'sf-standard-fee',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TermPipe,
    SfPageHeaderComponent,
    SettingsContextBarComponent,
    SettingsSaveBarComponent,
  ],
  templateUrl: './standard-fee.component.html',
  styleUrls: ['../../shared/admin-page.scss'],
  styles: [
    `
      .choices { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.6rem 0 1rem; }
      table { width: 100%; border-collapse: collapse; }
      th, td { text-align: left; padding: 0.45rem 0.35rem; border-bottom: 1px solid color-mix(in srgb, var(--sf-menu) 18%, transparent); vertical-align: middle; }
      td.amount, th.amount { width: 9rem; }
      td.use, th.use { width: 3.5rem; }
      input[type='number'] { max-width: 8rem; }
      .add-line { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: end; }
      .add-line label { min-width: 12rem; }
      .structure-meta { margin: 0.35rem 0 0.75rem; }
    `,
  ],
})
export class StandardFeeComponent implements OnInit, HasUnsavedChanges {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  protected readonly ctx = inject(SettingsContextService);
  /** The Finance workspace that hosts this grid is OnPush, so async results must mark the view for check. */
  private readonly cdr = inject(ChangeDetectorRef);

  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Settings', link: '/admin/settings' },
    { label: 'Standard fee structure' },
  ];
  loadError = '';
  /** The grid as last loaded or saved: one entry per fee type and per priced class cell. */
  private stored: Record<string, string> = {};

  readonly structuresLink = STRUCTURES_ADVANCED_LINK;
  readonly structuresQuery = STRUCTURES_ADVANCED_QUERY;

  readonly frequencies = [
    { value: 'OT', label: 'One-time' },
    { value: 'M', label: 'Monthly' },
    { value: 'Q', label: 'Quarterly' },
    { value: 'HY', label: 'Half-yearly' },
    { value: 'Y', label: 'Annually' },
  ];

  sessionId = '';
  // Class buttons rebuild the amount inputs so each class shows its own fees.
  view: 'class' | 'fee' = 'class';
  classes: SchoolClass[] = [];
  ladderGapCount = 0;
  categories: FeeCategory[] = [];
  selectedClass = '';
  selectedFee = '';
  addKey = '';
  customName = '';
  customFrequency = 'Y';
  loading = true;
  busy = false;
  error = '';
  status = '';
  private knownHeads: KnownHead[] = [];
  private cells = new Map<string, AmountCell>();
  private structureKeyByClass = new Map<string, string>();

  ngOnInit(): void {
    this.sessionId = this.auth.getSessionId();
    this.ctx.loadCampusName();
    this.load();
  }

  private snapshot(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const fee of this.categories) {
      out[`fee|${fee.headKey}`] = `${fee.label}|${fee.frequency}`;
    }
    for (const [key, cell] of this.cells) {
      const amount = String(cell.amount ?? '').trim();
      if (cell.active || amount) {
        out[`cell|${key}`] = `${cell.active ? 1 : 0}:${amount}`;
      }
    }
    return out;
  }

  /** Fee types added, removed or re-timed plus class cells whose Use or amount changed. */
  unsavedCount(): number {
    return changedFormKeys(this.stored, this.snapshot()).length;
  }

  hasUnsavedChanges(): boolean {
    return this.unsavedCount() > 0;
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    blockUnloadWhenDirty(this.hasUnsavedChanges(), event);
  }

  scopeHint(): string {
    return screenScopeHint('standard-fees', this.ctx.campusLabel(), this.ctx.sessionLabel());
  }

  /** Cancel: read the saved structures again. */
  discard(): void {
    this.error = '';
    this.status = '';
    this.load();
  }

  load(): void {
    this.loading = true;
    this.loadError = '';
    forkJoin({
      classes: this.api.get<any[]>('/api/academic/classes').pipe(catchError(() => of(null))),
      classCatalog: this.api.get<any[]>('/api/academic/class-catalog').pipe(catchError(() => of([]))),
      heads: this.api.get<any[]>('/api/fee/finance/heads').pipe(catchError(() => of([]))),
      structures: this.api.get<any[]>('/api/fee/finance/structures').pipe(catchError(() => of([]))),
    }).subscribe(({ classes, classCatalog, heads, structures }) => {
      this.loading = false;
      this.cdr.markForCheck();
      if (!classes) {
        this.loadError = 'Classes could not be loaded.';
        return;
      }
      this.ladderGapCount = suggestedCatalogGaps(classCatalog).length;
      this.classes = (classes || [])
        .map((row) => ({
          name: String(row?.name || '').trim(),
          sequenceNo: Number(row?.sequenceNo || 0),
          status: String(row?.status || 'ACTIVE').toUpperCase(),
        }))
        .filter((row) => row.name && row.status !== 'INACTIVE' && row.status !== 'SUGGESTED')
        .sort(
          (a, b) =>
            academicClassSequence(a.name, a.sequenceNo) - academicClassSequence(b.name, b.sequenceNo) ||
            a.name.localeCompare(b.name),
        )
        .map(({ name, sequenceNo }) => ({
          name,
          sequenceNo: academicClassSequence(name, sequenceNo),
        }));
      this.knownHeads = (heads || [])
        .map((row) => {
          const payload = row?.payload || {};
          return {
            key: String(row?.definitionKey || payload.code || '').trim().toUpperCase(),
            label: String(payload.label || row?.definitionKey || '').trim(),
            frequency: String(payload.frequency || '').trim().toUpperCase(),
          };
        })
        .filter((row) => row.key);

      const bound = bindStandardFeeMatrix({
        classes: this.classes,
        structures: structures || [],
        sessionId: this.sessionId,
        knownHeads: this.knownHeads,
        standardFees: STANDARD_FEES,
      });
      this.cells = bound.cells;
      this.structureKeyByClass = bound.structureKeyByClass;
      this.categories = bound.categories;
      // Keep the class the clerk was editing across post-save reload when it still exists.
      const keep =
        this.selectedClass && this.classes.some((cls) => cls.name === this.selectedClass)
          ? this.selectedClass
          : '';
      this.selectedClass = keep || bound.preferredClass;
      this.selectedFee = this.categories.some((fee) => fee.headKey === this.selectedFee)
        ? this.selectedFee
        : this.categories[0]?.headKey || '';
      this.stored = this.snapshot();
    });
  }

  feesToAdd(): FeeCategory[] {
    const selected = new Set(this.categories.map((fee) => fee.headKey));
    const standard = STANDARD_FEES.filter((fee) => !selected.has(fee.headKey));
    const extras = this.knownHeads
      .filter((head) => !selected.has(head.key) && !STANDARD_FEES.some((fee) => fee.headKey === head.key))
      .map((head) => ({ headKey: head.key, label: head.label || head.key, frequency: head.frequency || 'Y' }));
    return [...standard, ...extras];
  }

  frequencyLabel(value: string): string {
    return this.frequencies.find((item) => item.value === value)?.label || value;
  }

  cell(className: string, headKey: string): AmountCell {
    return getOrCreateCell(this.cells, className, headKey);
  }

  structureKeyFor(className: string): string {
    return this.structureKeyByClass.get(className) || '';
  }

  classTotal(className: string): number {
    return this.categories.reduce((sum, fee) => {
      const cell = this.cell(className, fee.headKey);
      if (!cell.active) return sum;
      const amount = parseCellAmount(cell.amount);
      return sum + (Number.isFinite(amount) ? amount : 0);
    }, 0);
  }

  money(amount: number): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(amount);
  }

  addSelected(): void {
    const fee = this.feesToAdd().find((item) => item.headKey === this.addKey);
    if (!fee) return;
    const known = this.knownHeads.find((head) => head.key === fee.headKey);
    this.categories = [
      ...this.categories,
      {
        headKey: fee.headKey,
        label: known?.label || fee.label,
        frequency: known?.frequency || fee.frequency,
      },
    ];
    this.addKey = '';
    this.selectedFee = this.selectedFee || fee.headKey;
    this.bindCells();
  }

  addCustom(): void {
    const label = this.customName.trim().replace(/\s+/g, ' ');
    if (!label) {
      this.error = 'Enter a name for the fee.';
      return;
    }
    if (this.categories.some((fee) => fee.label.toLowerCase() === label.toLowerCase())) {
      this.error = `${label} is already in the list.`;
      return;
    }
    const known = this.knownHeads.find((head) => head.label.toLowerCase() === label.toLowerCase());
    let headKey = known?.key || label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'CUSTOM';
    while (this.categories.some((fee) => fee.headKey === headKey)) {
      headKey = `${headKey}_2`;
    }
    this.categories = [...this.categories, { headKey, label, frequency: this.customFrequency || 'Y' }];
    this.customName = '';
    this.selectedFee = headKey;
    this.error = '';
    this.bindCells();
  }

  removeFee(headKey: string): void {
    this.categories = this.categories.filter((fee) => fee.headKey !== headKey);
    if (this.selectedFee === headKey) {
      this.selectedFee = this.categories[0]?.headKey || '';
    }
  }

  /** Typing an amount ticks Use so Save does not silently skip the class. */
  onAmountChange(className: string, headKey: string): void {
    const cell = this.cell(className, headKey);
    // number inputs may bind a number/null — normalize before any .trim()-style parse.
    normalizeCellAmount(cell);
    const amount = parseCellAmount(cell.amount);
    if (Number.isFinite(amount) && amount > 0) {
      cell.active = true;
    }
  }

  save(): void {
    this.error = '';
    this.status = '';
    try {
      for (const cell of this.cells.values()) {
        normalizeCellAmount(cell);
      }
      activatePricedCells(this.cells, this.classes, this.categories);
      const problem = validateStandardFeeMatrix({
        categories: this.categories,
        classes: this.classes,
        cells: this.cells,
      });
      if (problem) {
        this.error = problem.error;
        if (problem.className) {
          this.selectedClass = problem.className;
          this.view = 'class';
        }
        return;
      }
      const body = buildStandardFeesSaveBody({
        sessionId: this.sessionId,
        categories: this.categories,
        classes: this.classes,
        cells: this.cells,
      });
      if (!standardFeesSaveHasPricedLines(body)) {
        this.error =
          'Enter at least one fee amount (Use is ticked automatically when you type an amount), then save.';
        return;
      }
      this.busy = true;
      this.api.put<{ message?: string }>('/api/fee/finance/standard-fees', body).subscribe({
        next: (saved) => {
          this.busy = false;
          this.cdr.markForCheck();
          this.status = saved?.message || 'Saved. Fee receipts and dues already recorded are unchanged.';
          this.load();
        },
        error: (err) => {
          this.busy = false;
          this.cdr.markForCheck();
          this.error = mapHttpError(err, 'The fee structure was not saved.').message;
        },
      });
    } catch (err) {
      this.busy = false;
      this.error =
        err instanceof Error && err.message
          ? err.message
          : 'The fee structure was not saved. Check the amounts and try again.';
    }
  }

  private bindCells(): void {
    for (const cls of this.classes) {
      for (const fee of this.categories) {
        getOrCreateCell(this.cells, cls.name, fee.headKey);
      }
    }
  }
}
