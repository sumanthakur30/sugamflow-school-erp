import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SfPaginationComponent } from '../ui/layout-primitives.component';

/**
 * Compatibility wrapper around unified `sf-pagination` list variant (PRE-DS).
 * Prefer `sf-pagination variant="list"` for new call sites.
 */
@Component({
  selector: 'sf-list-pager',
  standalone: true,
  imports: [CommonModule, SfPaginationComponent],
  template: `
    <sf-pagination
      variant="list"
      [page]="pageIndex"
      [size]="pageSize"
      [total]="totalElements"
      [hasNext]="hasNext"
      [itemLabel]="itemLabel"
      [showMeta]="showMeta"
      (pageChange)="onPage($event)"
    />
  `,
})
export class ListPagerComponent {
  /** Zero-based page index. */
  @Input() pageIndex = 0;
  @Input() pageSize = 50;
  @Input() totalElements = 0;
  @Input() hasNext = false;
  /** Noun for meta line, e.g. "students", "collections". */
  @Input() itemLabel = 'records';
  @Input() showMeta = true;

  @Output() pageIndexChange = new EventEmitter<number>();
  @Output() pageChange = new EventEmitter<number>();

  onPage(index: number): void {
    this.pageIndex = index;
    this.pageIndexChange.emit(index);
    this.pageChange.emit(index);
  }
}
