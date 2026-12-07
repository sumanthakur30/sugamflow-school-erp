import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { PAGE_SIZE_OPTIONS } from './paging.util';
import { SfPaginationComponent } from './layout-primitives.component';

/**
 * Compatibility wrapper around unified `sf-pagination` numbered variant (PRE-DS).
 * Prefer `sf-pagination variant="numbered"` for new call sites.
 */
@Component({
  selector: 'sf-table-pager',
  standalone: true,
  imports: [SfPaginationComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sf-pagination
      variant="numbered"
      [page]="page()"
      [size]="size()"
      [total]="total()"
      [sizes]="sizes()"
      [minSize]="minSize()"
      (pageChange)="pageChange.emit($event)"
      (sizeChange)="sizeChange.emit($event)"
    />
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
}
