import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { addTags, removeTag, toggleOption } from './settings-controls';

/**
 * A list of text values. With a fixed set of options it is a group of checkboxes (multi-select);
 * without options it is a tag editor where values are added one at a time and removed with a click.
 */
@Component({
  selector: 'sf-settings-list-input',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (options().length) {
      <div class="opts" role="group" [attr.aria-labelledby]="labelledBy() || null">
        @for (o of options(); track o) {
          <label class="opt" [class.on]="has(o)" [class.disabled]="disabled()">
            <input
              type="checkbox"
              [checked]="has(o)"
              [disabled]="disabled()"
              (change)="valueChange.emit(toggle(o, $any($event.target).checked))"
            />
            <span>{{ o }}</span>
          </label>
        }
      </div>
    } @else {
      <div class="tags">
        @if (list().length) {
          <ul class="chips" role="list">
            @for (t of list(); track t) {
              <li class="chip">
                <span>{{ t }}</span>
                @if (!disabled()) {
                  <button type="button" [attr.aria-label]="'Remove ' + t" (click)="valueChange.emit(remove(t))">&times;</button>
                }
              </li>
            }
          </ul>
        }
        @if (!disabled()) {
          <div class="add">
            <input
              type="text"
              [id]="inputId()"
              [attr.placeholder]="placeholder()"
              [value]="draft()"
              (input)="draft.set($any($event.target).value)"
              (keydown)="onKey($event)"
              (blur)="commit()"
            />
            <button type="button" class="btn" (click)="commit()" [disabled]="!draft().trim()">Add</button>
          </div>
        } @else if (!list().length) {
          <span class="none">None</span>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .opts,
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .opt {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      min-height: 2rem;
      padding: 0 0.7rem;
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: 999px;
      background: #fff;
      cursor: pointer;
      font-size: 0.9rem;
    }
    .opt.on {
      background: color-mix(in srgb, var(--sf-primary, #176b45) 12%, #fff);
      border-color: var(--sf-primary, #176b45);
    }
    .opt.disabled {
      cursor: not-allowed;
      opacity: 0.65;
    }
    .opt:has(input:focus-visible) {
      outline: 2px solid color-mix(in srgb, var(--sf-primary, #176b45) 55%, #fff);
      outline-offset: 2px;
    }
    .tags {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      max-width: 28rem;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      padding: 0.15rem 0.3rem 0.15rem 0.7rem;
      border-radius: 999px;
      background: var(--sf-table-head, #e8efeb);
      font-size: 0.9rem;
    }
    .chip button {
      border: 0;
      background: transparent;
      cursor: pointer;
      font-size: 1.1rem;
      line-height: 1;
      padding: 0 0.3rem;
      color: var(--sf-text-muted, #64736a);
    }
    .add {
      display: flex;
      gap: 0.4rem;
    }
    .add input {
      flex: 1;
      min-width: 0;
      min-height: 2.25rem;
      box-sizing: border-box;
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: 6px;
      padding: 0.4rem 0.55rem;
      font: inherit;
    }
    .btn {
      border: 1px solid var(--sf-border, #dce4df);
      background: #fff;
      border-radius: 6px;
      padding: 0 0.9rem;
      font: inherit;
      cursor: pointer;
    }
    .btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .none {
      color: var(--sf-text-muted, #64736a);
    }
  `,
})
export class SettingsListInputComponent {
  readonly inputId = input.required<string>();
  /** Fixed choices. Empty means free entry. */
  readonly options = input<string[]>([]);
  readonly value = input<unknown>(undefined);
  readonly disabled = input<boolean>(false);
  readonly labelledBy = input<string>('');
  readonly placeholder = input<string>('Type a value and press Enter');
  readonly valueChange = output<string[]>();

  protected readonly draft = signal('');
  protected readonly list = computed<string[]>(() => {
    const v = this.value();
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  });

  protected has(option: string): boolean {
    return this.list().includes(option);
  }

  protected toggle(option: string, on: boolean): string[] {
    return toggleOption(this.list(), option, on);
  }

  protected remove(tag: string): string[] {
    return removeTag(this.list(), tag);
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      this.commit();
    }
  }

  protected commit(): void {
    const raw = this.draft();
    if (!raw.trim()) {
      return;
    }
    this.valueChange.emit(addTags(this.list(), raw));
    this.draft.set('');
  }
}
