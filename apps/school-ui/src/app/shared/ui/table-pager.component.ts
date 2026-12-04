import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { PAGE_SIZE_OPTIONS, pageButtons, pageWindow } from './paging.util';

/**
 * Works for an in-memory list (parent slices with `slicePage`) and for a server page
 * (parent passes the server's `totalElements` and reloads on `pageChange`).
 */
@Component({
  selector: 'sf-table-pager',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (total() > minSize()) {
      <nav class="sf-pager" aria-label="Pagination">
        <span class="sf-pager-info" aria-live="polite">
          Showing {{ win().from }}–{{ win().to }} of {{ win().total }}
        </span>
        <span class="sf-pager-controls">
          <button type="button" (click)="go(win().page - 1)" [disabled]="!win().hasPrev" aria-label="Previous page">
            Previous
          </button>
          @for (b of buttons(); track $index) {
            @if (b === null) {
              <span class="sf-pager-gap" aria-hidden="true">…</span>
            } @else {
              <button
                type="button"
                [class.active]="b === win().page"
                [attr.aria-current]="b === win().page ? 'page' : null"
                (click)="go(b)"
              >
                {{ b + 1 }}
              </button>
            }
          }
          <button type="button" (click)="go(win().page + 1)" [disabled]="!win().hasNext" aria-label="Next page">
            Next
          </button>
        </span>
        <label class="sf-pager-size">
          Rows
          <select [value]="win().size" (change)="changeSize($event)">
            @for (s of sizes(); track s) {
              <option [value]="s" [selected]="s === win().size">{{ s }}</option>
            }
          </select>
        </label>
      </nav>
    }
  `,
  styles: `
    .sf-pager {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.6rem 1rem;
      padding: 0.6rem 0.1rem;
      font-size: 0.85rem;
    }
    .sf-pager-info {
      color: #66756d;
    }
    .sf-pager-controls {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.25rem;
    }
    .sf-pager button {
      min-width: 2rem;
      padding: 0.3rem 0.6rem;
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: 6px;
      background: #fff;
      font: inherit;
      cursor: pointer;
    }
    .sf-pager button:disabled {
      opacity: 0.5;
      cursor: default;
    }
    .sf-pager button.active {
      background: var(--sf-primary, #176b45);
      border-color: var(--sf-primary, #176b45);
      color: #fff;
    }
    .sf-pager-gap {
      padding: 0 0.2rem;
    }
    .sf-pager-size {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }
  `,
})
export class SfTablePagerComponent {
  /** Zero-based page. */
  readonly page = input<number>(0);
  readonly size = input<number>(25);
  readonly total = input<number>(0);
  readonly sizes = input<number[]>(PAGE_SIZE_OPTIONS);
  /** Hide the bar until the list is longer than this. Defaults to the smallest page size. */
  readonly minSize = input<number>(PAGE_SIZE_OPTIONS[0]);

  readonly pageChange = output<number>();
  readonly sizeChange = output<number>();

  readonly win = computed(() => pageWindow(this.page(), this.size(), this.total()));
  readonly buttons = computed(() => pageButtons(this.win().page, this.win().totalPages));

  go(page: number): void {
    const w = this.win();
    if (page < 0 || page >= w.totalPages || page === w.page) return;
    this.pageChange.emit(page);
  }

  changeSize(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    if (value > 0) this.sizeChange.emit(value);
  }
}
