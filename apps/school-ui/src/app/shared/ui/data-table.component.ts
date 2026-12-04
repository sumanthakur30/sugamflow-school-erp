import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { SfEmptyStateComponent, SfSkeletonComponent } from './layout-primitives.component';
import { SfTablePagerComponent } from './table-pager.component';
import { slicePage } from './paging.util';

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
  imports: [SfEmptyStateComponent, SfSkeletonComponent, SfTablePagerComponent],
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
            @for (row of visibleRows(); track trackKey() ? row[trackKey()] : $index) {
              <tr [class.clickable]="rowClickable()" (click)="rowClickable() && rowClick.emit(row)">
                @for (col of columns(); track col.key) {
                  <td [style.text-align]="col.align || 'left'" [attr.data-label]="col.label">{{ cell(row, col) }}</td>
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
    @if (pageSize() > 0) {
      <sf-table-pager
        [page]="page()"
        [size]="effectiveSize()"
        [total]="total()"
        (pageChange)="page.set($event)"
        (sizeChange)="changeSize($event)"
      />
    }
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
    @media (max-width: 640px) {
      .sf-table thead {
        position: absolute;
        left: -9999px;
      }
      .sf-table tr {
        display: block;
        border-top: 1px solid var(--sf-border, #dce4df);
        padding: 0.4rem 0;
      }
      .sf-table td {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
        border-top: 0;
        padding: 0.3rem 0.75rem;
        text-align: right !important;
      }
      .sf-table td::before {
        content: attr(data-label);
        font-weight: 700;
        text-align: left;
      }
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
  /** 0 shows every row. A positive value pages the rows in memory. */
  readonly pageSize = input<number>(0);
  readonly rowClick = output<T>();

  readonly page = signal(0);
  private readonly sizeOverride = signal(0);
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

  readonly total = computed(() => (this.rows() ?? []).length);

  readonly effectiveSize = computed(() => this.sizeOverride() || this.pageSize());

  readonly visibleRows = computed(() => {
    const size = this.effectiveSize();
    return size > 0 ? slicePage(this.sorted(), this.page(), size) : this.sorted();
  });

  changeSize(size: number): void {
    this.sizeOverride.set(size);
    this.page.set(0);
  }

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
