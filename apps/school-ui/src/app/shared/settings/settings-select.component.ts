import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

export interface SettingsSelectOption {
  value: string;
  label: string;
}

/**
 * One choice from a short list. A dropdown by default; `segmented` shows the choices side by side
 * (used for four or fewer). Reports the chosen option text; the page converts it if needed.
 */
@Component({
  selector: 'sf-settings-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (variant() === 'segmented') {
      <div class="seg" role="radiogroup" [attr.aria-labelledby]="labelledBy() || null" [id]="inputId()">
        @for (o of items(); track o.value) {
          <label class="opt" [class.on]="isSelected(o.value)" [class.disabled]="disabled()">
            <input
              type="radio"
              [name]="inputId()"
              [value]="o.value"
              [checked]="isSelected(o.value)"
              [disabled]="disabled()"
              (change)="valueChange.emit(o.value)"
            />
            <span>{{ o.label }}</span>
          </label>
        }
      </div>
    } @else {
      <select [id]="inputId()" [disabled]="disabled()" (change)="valueChange.emit($any($event.target).value)">
        @for (o of items(); track o.value) {
          <option [value]="o.value" [selected]="isSelected(o.value)">{{ o.label }}</option>
        }
      </select>
    }
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      max-width: 22rem;
    }
    select {
      width: 100%;
      min-height: 2.25rem;
      box-sizing: border-box;
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: 6px;
      padding: 0.4rem 0.55rem;
      font: inherit;
      background: #fff;
      color: var(--sf-text, #26352e);
    }
    select:disabled {
      background: var(--sf-surface, #f4f7f5);
    }
    select:focus-visible {
      outline: 2px solid color-mix(in srgb, var(--sf-primary, #176b45) 55%, #fff);
      outline-offset: 1px;
    }
    .seg {
      display: inline-flex;
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: 6px;
      overflow: hidden;
    }
    .opt {
      position: relative;
      display: inline-flex;
      align-items: center;
      min-height: 2.25rem;
      padding: 0 0.9rem;
      cursor: pointer;
      background: #fff;
      color: var(--sf-text, #26352e);
      border-left: 1px solid var(--sf-border, #dce4df);
    }
    .opt:first-child {
      border-left: 0;
    }
    .opt.on {
      background: var(--sf-primary, #176b45);
      color: #fff;
    }
    .opt.disabled {
      cursor: not-allowed;
      opacity: 0.65;
    }
    .opt input {
      position: absolute;
      opacity: 0;
      inset: 0;
      margin: 0;
      cursor: inherit;
    }
    .opt:has(input:focus-visible) {
      outline: 2px solid color-mix(in srgb, var(--sf-primary, #176b45) 55%, #fff);
      outline-offset: -2px;
    }
  `,
})
export class SettingsSelectComponent {
  readonly inputId = input.required<string>();
  /** Plain strings, or value and label pairs when the stored value is not what people should read. */
  readonly options = input<(string | SettingsSelectOption)[]>([]);
  readonly value = input<unknown>(undefined);
  readonly variant = input<'select' | 'segmented'>('select');
  readonly disabled = input<boolean>(false);
  /** Id of the element that names the segmented group. */
  readonly labelledBy = input<string>('');
  readonly valueChange = output<string>();

  protected readonly items = computed<SettingsSelectOption[]>(() =>
    this.options().map((o) => (typeof o === 'string' ? { value: o, label: o } : o)),
  );

  protected isSelected(option: string): boolean {
    return String(this.value() ?? '') === option;
  }
}
