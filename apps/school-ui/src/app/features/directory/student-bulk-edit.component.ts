import { ChangeDetectionStrategy, Component, ElementRef, inject, input, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { TransportPickerComponent } from '../transport/transport-picker.component';
import { TransportRouteChoicesService } from '../transport/transport-route-choices.service';
import { RouteChoice, TransportSelection } from '../transport/transport-link.util';
import {
  BULK_EDIT_COLUMNS,
  BulkEditColumn,
  applyTransportToRow,
  buildBulkPatch,
  buildTransportPatch,
  isTransportChange,
  transportSelectionFromRow,
  isBulkChange,
  nextRowIndex,
  normalizeBulkValue,
} from './student-bulk-edit.util';

type CellState = 'saving' | 'saved' | 'error';

@Component({
  selector: 'sf-student-bulk-edit',
  standalone: true,
  imports: [TransportPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="bulk-hint">
      Click a cell and type. Arrow Up / Down moves between students; each change saves when you leave the cell.
      Transport Stop saves as soon as you pick a route or stop.
    </p>
    <div class="table-wrap">
      <table class="dir-table bulk-table">
        <thead>
          <tr>
            <th class="list-th">Student</th>
            @for (col of columns; track col.key) {
              <th class="list-th">{{ col.label }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.id; let i = $index) {
            <tr>
              <td class="col-student">
                <div class="student-name">{{ row.fullName || row.studentName || row.admissionNo }}</div>
                <div class="student-sub">{{ row.classSection }}</div>
              </td>
              @for (col of columns; track col.key) {
                <td class="bulk-cell" [attr.data-state]="state(row.id, col.key)">
                  @if (col.kind === 'transport') {
                    <sf-transport-picker
                      [compact]="true"
                      [choices]="routeChoices()"
                      [selection]="selectionOf(row)"
                      [ariaPrefix]="(row.fullName || row.studentName || row.admissionNo) + ' '"
                      [disabled]="state(row.id, col.key) === 'saving'"
                      [title]="message(row.id, col.key)"
                      (selectionChange)="commitTransport(row, col, $event)"
                    ></sf-transport-picker>
                  } @else {
                  <input
                    type="text"
                    [attr.data-col]="col.key"
                    [attr.aria-label]="col.label + ' for ' + (row.fullName || row.studentName || row.admissionNo)"
                    [attr.maxlength]="col.maxLength"
                    [value]="row[col.key] ?? ''"
                    [title]="message(row.id, col.key)"
                    (blur)="commit(row, col, $any($event.target).value)"
                    (keydown)="onKey($event, i, col)"
                  />
                  }
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: `
    .bulk-hint {
      margin: 0 0 0.5rem;
      color: var(--sf-muted, #5b6b64);
      font-size: 0.85rem;
    }
    .bulk-table input {
      width: 100%;
      min-width: 7rem;
      padding: 0.35rem 0.5rem;
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: 6px;
      font: inherit;
      background: #fff;
    }
    .bulk-cell[data-state='saving'] input {
      background: #f4f7f5;
    }
    .bulk-cell[data-state='saved'] input {
      border-color: #2f855a;
    }
    .bulk-cell[data-state='error'] input {
      border-color: #c53030;
      background: #fff5f5;
    }
  `,
})
export class StudentBulkEditComponent {
  private readonly api = inject(ApiService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly transportChoices = inject(TransportRouteChoicesService);

  readonly rows = input<any[]>([]);
  readonly columns: BulkEditColumn[] = BULK_EDIT_COLUMNS;
  readonly routeChoices = signal<RouteChoice[]>([]);

  constructor() {
    this.transportChoices.load().subscribe((rows) => this.routeChoices.set(rows));
  }

  private readonly states = signal<Record<string, { state: CellState; message?: string }>>({});

  state(id: string, key: string): CellState | '' {
    return this.states()[`${id}:${key}`]?.state ?? '';
  }

  message(id: string, key: string): string {
    return this.states()[`${id}:${key}`]?.message ?? '';
  }

  onKey(event: KeyboardEvent, rowIndex: number, col: BulkEditColumn): void {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const inputs = this.host.nativeElement.querySelectorAll(`input[data-col="${col.key}"]`);
    const next = nextRowIndex(rowIndex, event.key, inputs.length);
    if (next >= 0 && next !== rowIndex) {
      (inputs[next] as HTMLInputElement).focus();
      (inputs[next] as HTMLInputElement).select();
    }
  }

  selectionOf(row: any): TransportSelection {
    return transportSelectionFromRow(row);
  }

  commitTransport(row: any, col: BulkEditColumn, next: TransportSelection): void {
    if (!isTransportChange(row, next)) return;
    const cell = `:`;
    const previous = transportSelectionFromRow(row);
    applyTransportToRow(row, next);
    this.set(cell, { state: 'saving' });
    this.api.put<any>(`/api/student/students/`, buildTransportPatch(next)).subscribe({
      next: () => this.set(cell, { state: 'saved' }),
      error: (err) => {
        applyTransportToRow(row, previous);
        this.set(cell, {
          state: 'error',
          message: err?.error?.message ?? 'Could not save this change',
        });
      },
    });
  }

  commit(row: any, col: BulkEditColumn, raw: string): void {
    if (!isBulkChange(col, row[col.key], raw)) return;
    const cell = `${row.id}:${col.key}`;
    this.set(cell, { state: 'saving' });
    this.api.put<any>(`/api/student/students/${row.id}`, buildBulkPatch(col, raw)).subscribe({
      next: () => {
        row[col.key] = normalizeBulkValue(col, raw);
        this.set(cell, { state: 'saved' });
      },
      error: (err) => {
        this.set(cell, {
          state: 'error',
          message: err?.error?.message ?? 'Could not save this change',
        });
      },
    });
  }

  private set(cell: string, value: { state: CellState; message?: string }): void {
    this.states.update((all) => ({ ...all, [cell]: value }));
  }
}
