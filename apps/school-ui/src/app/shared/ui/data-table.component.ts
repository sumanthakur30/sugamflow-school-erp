import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  TemplateRef,
  computed,
  contentChildren,
  input,
  output,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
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

/** Project a custom cell for a column key: `<ng-template sfCell="status" let-row>…`. */
@Directive({
  selector: 'ng-template[sfCell]',
  standalone: true,
})
export class SfCellTemplateDirective {
  readonly sfCell = input.required<string>();
  constructor(readonly template: TemplateRef<unknown>) {}
}

@Component({
  selector: 'sf-data-table',
  standalone: true,
  imports: [NgTemplateOutlet, SfEmptyStateComponent, SfSkeletonComponent, SfTablePagerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sf-table-wrap">
      <table class="sf-table">
        <thead>
          <tr>
            @if (selectable()) {
              <th class="sf-table-check">
                <input
                  type="checkbox"
                  [checked]="allVisibleSelected()"
                  [indeterminate]="someVisibleSelected() && !allVisibleSelected()"
                  (change)="selectAllChange.emit($any($event.target).checked)"
                  [attr.aria-label]="'Select all on page'"
                />
              </th>
            }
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
              <td [attr.colspan]="colSpan()"><sf-skeleton [rows]="4" /></td>
            </tr>
          } @else {
            @for (row of visibleRows(); track trackKey() ? row[trackKey()] : $index) {
              <tr
                [class.clickable]="rowClickable()"
                [class.selected]="isSelected(row)"
                (click)="rowClickable() && rowClick.emit(row)"
              >
                @if (selectable()) {
                  <td class="sf-table-check" (click)="$event.stopPropagation()">
                    <input
                      type="checkbox"
                      [checked]="isSelected(row)"
                      (change)="onRowSelect(row, $any($event.target).checked)"
                      [attr.aria-label]="'Select row'"
                    />
                  </td>
                }
                @for (col of columns(); track col.key) {
                  <td
                    [style.text-align]="col.align || 'left'"
                    [attr.data-label]="col.label"
                    (click)="cellTemplate(col.key) ? $event.stopPropagation() : null"
                  >
                    @if (cellTemplate(col.key); as tpl) {
                      <ng-container
                        *ngTemplateOutlet="tpl; context: { $implicit: row, row: row, column: col }"
                      />
                    } @else {
                      {{ cell(row, col) }}
                    }
                  </td>
                }
              </tr>
            } @empty {
              <tr>
                <td [attr.colspan]="colSpan()">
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
      vertical-align: middle;
    }
    .sf-table-check {
      width: 2.2rem;
      text-align: center;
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
      .sf-table-check {
        display: block;
        text-align: left;
      }
      .sf-table-check::before {
        content: none;
      }
    }
    tr.clickable {
      cursor: pointer;
    }
    tr.clickable:hover td,
    tr.selected td {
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
  readonly selectable = input<boolean>(false);
  readonly selectedIds = input<ReadonlySet<string>>(new Set());
  readonly rowClick = output<T>();
  readonly selectionChange = output<{ id: string; checked: boolean }>();
  readonly selectAllChange = output<boolean>();

  private readonly cellTemplates = contentChildren(SfCellTemplateDirective);

  readonly page = signal(0);
  private readonly sizeOverride = signal(0);
  readonly sortKey = signal<string>('');
  readonly sortDir = signal<'asc' | 'desc'>('asc');

  readonly templateMap = computed(() => {
    const map = new Map<string, TemplateRef<unknown>>();
    for (const directive of this.cellTemplates()) {
      map.set(directive.sfCell(), directive.template);
    }
    return map;
  });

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

  readonly colSpan = computed(() => this.columns().length + (this.selectable() ? 1 : 0));

  readonly allVisibleSelected = computed(() => {
    const rows = this.visibleRows();
    if (!rows.length) return false;
    const selected = this.selectedIds();
    const key = this.trackKey();
    return rows.every((row) => selected.has(String(row[key])));
  });

  readonly someVisibleSelected = computed(() => {
    const rows = this.visibleRows();
    const selected = this.selectedIds();
    const key = this.trackKey();
    return rows.some((row) => selected.has(String(row[key])));
  });

  cellTemplate(key: string): TemplateRef<unknown> | undefined {
    return this.templateMap().get(key);
  }

  isSelected(row: T): boolean {
    return this.selectedIds().has(this.rowId(row));
  }

  onRowSelect(row: T, checked: boolean): void {
    this.selectionChange.emit({ id: this.rowId(row), checked });
  }

  private rowId(row: T): string {
    return String(row[this.trackKey()] ?? '');
  }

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
