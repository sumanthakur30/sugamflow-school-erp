import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { SfIconComponent } from '../ui/icon.component';

export interface SettingsSearchResult {
  id: string;
  label: string;
  detail?: string;
  /** Where it lives, for example "Attendance › Attendance rules". */
  trail?: string;
  /** Short type word shown at the end of the row, for example "Setting". */
  kindLabel?: string;
}

let nextSearchId = 0;

/**
 * Search box with a result list. It only holds the query and the keyboard position; the page
 * decides what the results are (so permissions stay with the caller) and what opening one does.
 */
@Component({
  selector: 'sf-settings-search',
  standalone: true,
  imports: [SfIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="search" role="search">
      <label class="box">
        <sf-icon name="search" [size]="16" />
        <span class="sr">{{ label() }}</span>
        <input
          #field
          type="search"
          role="combobox"
          autocomplete="off"
          aria-autocomplete="list"
          [attr.aria-expanded]="open()"
          [attr.aria-controls]="listId"
          [attr.aria-activedescendant]="activeId()"
          [placeholder]="placeholder()"
          [value]="query()"
          (input)="onInput($any($event.target).value)"
          (keydown)="onKey($event)"
        />
        <kbd aria-hidden="true">/</kbd>
      </label>
      @if (open()) {
        <ul class="results" role="listbox" [id]="listId" [attr.aria-label]="label()">
          @for (r of results(); track r.id; let i = $index) {
            <li
              role="option"
              [id]="optionId(i)"
              [attr.aria-selected]="i === active()"
              [class.active]="i === active()"
              (mousedown)="$event.preventDefault()"
              (click)="choose(r)"
              (mouseenter)="active.set(i)"
            >
              <span class="label">{{ r.label }}</span>
              @if (r.kindLabel) {
                <span class="kind">{{ r.kindLabel }}</span>
              }
              @if (r.trail) {
                <span class="trail">{{ r.trail }}</span>
              }
              @if (r.detail) {
                <span class="detail">{{ r.detail }}</span>
              }
            </li>
          } @empty {
            <li class="none" role="option" aria-selected="false">Nothing matches "{{ query() }}".</li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    .search {
      position: relative;
    }
    .box {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.55rem 0.8rem;
      background: var(--sf-panel, #fff);
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: var(--sf-radius, 8px);
      color: var(--sf-text-muted, #64736a);
    }
    .box:focus-within {
      border-color: var(--sf-primary, #176b45);
      outline: 2px solid color-mix(in srgb, var(--sf-primary, #176b45) 35%, #fff);
    }
    input {
      flex: 1;
      min-width: 0;
      border: 0;
      outline: 0;
      background: transparent;
      font: inherit;
      color: var(--sf-text, #26352e);
      min-height: 1.6rem;
    }
    kbd {
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: 4px;
      padding: 0 0.4rem;
      font-size: 0.75rem;
    }
    .results {
      position: absolute;
      z-index: 20;
      left: 0;
      right: 0;
      top: calc(100% + 4px);
      margin: 0;
      padding: 0.25rem;
      list-style: none;
      max-height: 22rem;
      overflow: auto;
      background: var(--sf-panel, #fff);
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: var(--sf-radius, 8px);
      box-shadow: var(--sf-shadow-md, 0 4px 12px rgba(15, 23, 42, 0.08));
    }
    li {
      display: grid;
      grid-template-columns: 1fr auto;
      column-gap: 0.75rem;
      padding: 0.5rem 0.6rem;
      border-radius: 6px;
      cursor: pointer;
    }
    li.active {
      background: var(--sf-table-head, #e8efeb);
    }
    .label {
      font-weight: 600;
      color: var(--sf-text, #26352e);
    }
    .kind {
      font-size: 0.75rem;
      color: var(--sf-text-muted, #64736a);
      align-self: center;
    }
    .trail,
    .detail {
      grid-column: 1 / -1;
      font-size: 0.8rem;
      color: var(--sf-text-muted, #64736a);
    }
    .none {
      color: var(--sf-text-muted, #64736a);
      cursor: default;
      display: block;
    }
    .sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }
  `,
})
export class SettingsSearchComponent {
  readonly query = input<string>('');
  readonly results = input<SettingsSearchResult[]>([]);
  readonly label = input<string>('Search settings');
  readonly placeholder = input<string>('Search settings, for example "late fee" or "admission number"');

  readonly queryChange = output<string>();
  readonly selected = output<SettingsSearchResult>();

  protected readonly listId = `sf-settings-search-${nextSearchId++}`;
  protected readonly active = signal(0);
  private readonly dismissed = signal(false);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

  protected readonly open = computed(() => !!this.query().trim() && !this.dismissed());
  protected readonly activeId = computed(() =>
    this.open() && this.results().length ? this.optionId(this.active()) : null,
  );

  focus(): void {
    this.field()?.nativeElement.focus();
  }

  protected optionId(i: number): string {
    return `${this.listId}-${i}`;
  }

  protected onInput(value: string): void {
    this.dismissed.set(false);
    this.active.set(0);
    this.queryChange.emit(value);
  }

  protected onKey(event: KeyboardEvent): void {
    const count = this.results().length;
    if (event.key === 'ArrowDown' && count) {
      event.preventDefault();
      this.dismissed.set(false);
      this.active.set((this.active() + 1) % count);
    } else if (event.key === 'ArrowUp' && count) {
      event.preventDefault();
      this.active.set((this.active() - 1 + count) % count);
    } else if (event.key === 'Enter' && this.open() && count) {
      event.preventDefault();
      this.choose(this.results()[Math.min(this.active(), count - 1)]);
    } else if (event.key === 'Escape') {
      if (this.open()) {
        this.dismissed.set(true);
      } else if (this.query()) {
        this.queryChange.emit('');
      }
    }
  }

  protected choose(result: SettingsSearchResult): void {
    this.selected.emit(result);
  }
}
