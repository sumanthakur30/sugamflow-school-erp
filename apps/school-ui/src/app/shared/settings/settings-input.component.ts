import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export type SettingsInputKind = 'text' | 'number' | 'time' | 'textarea';

/**
 * Text, number, time or multi-line input. It reports the raw text the person typed; the page turns
 * that into the stored value with the same rules as before (for numbers, an empty box is null).
 */
@Component({
  selector: 'sf-settings-input',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (kind() === 'textarea') {
      <textarea
        [id]="inputId()"
        rows="4"
        [attr.maxlength]="maxLength() ?? null"
        [attr.aria-invalid]="invalid() || null"
        [value]="value() ?? ''"
        [disabled]="disabled()"
        (input)="valueChange.emit($any($event.target).value)"
      ></textarea>
    } @else {
      <input
        [id]="inputId()"
        [attr.type]="kind()"
        [attr.min]="min() ?? null"
        [attr.max]="max() ?? null"
        [attr.step]="kind() === 'number' ? step() : null"
        [attr.maxlength]="kind() === 'text' ? (maxLength() ?? null) : null"
        [attr.placeholder]="placeholder() || null"
        [attr.aria-invalid]="invalid() || null"
        [value]="value() ?? ''"
        [disabled]="disabled()"
        (input)="valueChange.emit($any($event.target).value)"
      />
    }
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      max-width: 22rem;
    }
    input,
    textarea {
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
    textarea {
      max-width: 100%;
      resize: vertical;
    }
    :host(:has(textarea)) {
      max-width: 36rem;
    }
    input:disabled,
    textarea:disabled {
      background: var(--sf-surface, #f4f7f5);
    }
    input[aria-invalid='true'],
    textarea[aria-invalid='true'] {
      border-color: var(--sf-error, #991b1b);
    }
    input:focus-visible,
    textarea:focus-visible {
      outline: 2px solid color-mix(in srgb, var(--sf-primary, #176b45) 55%, #fff);
      outline-offset: 1px;
    }
  `,
})
export class SettingsInputComponent {
  readonly inputId = input.required<string>();
  readonly kind = input<SettingsInputKind>('text');
  readonly value = input<string | number | null | undefined>('');
  readonly disabled = input<boolean>(false);
  readonly invalid = input<boolean>(false);
  readonly min = input<number | null | undefined>(null);
  readonly max = input<number | null | undefined>(null);
  readonly step = input<string>('1');
  readonly maxLength = input<number | null | undefined>(null);
  readonly placeholder = input<string>('');
  readonly valueChange = output<string>();
}
