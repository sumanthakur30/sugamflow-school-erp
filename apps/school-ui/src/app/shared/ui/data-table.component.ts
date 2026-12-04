import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { SfEmptyStateComponent, SfSkeletonComponent } from './layout-primitives.component';

export interface SfColumn<T = any> {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  sortable?: boolean;
  /** Display text for a cell. Defaults to `row[key]`. */
  format?: (row: T) => string | number | null | undefined;
}

@Component({
  selector: 'sf-data-table',
  standalone: true,
  imports: [SfEmptyStateComponent, SfSkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sf-table-wrap">
      <table class="sf-table">
        <thead>
          <tr>
            @for (col of columns(); track col.key) {
              <th [style.text-align]="col.align || 'left'" [attr.aria-sort]="ariaSort(col)">
                @if (col.sortable) {
                  <button type="button" (click)="toggleSort(col)">
                    {{ col.label }}
                    @if (sortKey() === col.key) {
                      <span aria-hidden="true">{{ sortDir() === 'asc' ? '▲' : '▼' }}</span>
                    }
                  </button>
                } @else {
                  {{ col.label }}
                }
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @if (loading()) {
            <tr>
              <td [attr.colspan]="columns().length"><sf-skeleton [rows]="4" /></td>
            </tr>
          } @else {
            @for (row of sorted(); track trackKey() ? row[trackKey()] : $index) {
              <tr [class.clickable]="rowClickable()" (click)="rowClickable() && rowClick.emit(row)">
                @for (col of columns(); track col.key) {
                  <td [style.text-align]="col.align || 'left'">{{ cell(row, col) }}</td>
                }
              </tr>
            } @empty {
              <tr>
                <td [attr.colspan]="columns().length">
                  <sf-empty-state [title]="emptyTitle()" [message]="emptyMessage()" />
                </td>
              </tr>
            }
          }
        </tbody>
      </table>
    </div>
  `,
  styles: `
    .sf-table-wrap {
      overflow-x: auto;
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: var(--sf-radius, 8px);
    }
    .sf-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.88rem;
    }
    th {
      position: sticky;
      top: 0;
      background: var(--sf-table-head, #e8efeb);
      padding: 0.55rem 0.75rem;
      font-weight: 700;
      white-space: nowrap;
    }
    th button {
      border: 0;
      background: transparent;
      font: inherit;
      cursor: pointer;
      padding: 0;
    }
    td {
      padding: 0.55rem 0.75rem;
      border-top: 1px solid var(--sf-border, #dce4df);
    }
    tr.clickable {
      cursor: pointer;
    }
    tr.clickable:hover td {
      background: color-mix(in srgb, var(--sf-primary, #176b45) 6%, #fff);
    }
  `,
})
export class SfDataTableComponent<T extends Record<string, any> = Record<string, any>> {
  readonly columns = input<SfColumn<T>[]>([]);
  readonly rows = input<T[]>([]);
  readonly loading = input<boolean>(false);
  readonly trackKey = input<string>('id');
  readonly rowClickable = input<boolean>(false);
  readonly emptyTitle = input<string>('No records');
  readonly emptyMessage = input<string>('');
  readonly rowClick = output<T>();

  readonly sortKey = signal<string>('');
  readonly sortDir = signal<'asc' | 'desc'>('asc');

  readonly sorted = computed(() => {
    const key = this.sortKey();
    const rows = this.rows() ?? [];
    if (!key) return rows;
    const col = this.columns().find((c) => c.key === key);
    const dir = this.sortDir() === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = col ? this.raw(a, col) : a[key];
      const bv = col ? this.raw(b, col) : b[key];
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
      return String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true }) * dir;
    });
  });

  toggleSort(col: SfColumn<T>): void {
    if (this.sortKey() === col.key) {
      this.sortDir.set(this.sortDir() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortKey.set(col.key);
      this.sortDir.set('asc');
    }
  }

  ariaSort(col: SfColumn<T>): string | null {
    if (!col.sortable) return null;
    if (this.sortKey() !== col.key) return 'none';
    return this.sortDir() === 'asc' ? 'ascending' : 'descending';
  }

  cell(row: T, col: SfColumn<T>): string {
    const value = this.raw(row, col);
    return value === null || value === undefined || value === '' ? '—' : String(value);
  }

  private raw(row: T, col: SfColumn<T>): unknown {
    return col.format ? col.format(row) : row[col.key];
  }
}
