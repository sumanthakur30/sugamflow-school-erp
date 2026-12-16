import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * On/off switch for a boolean setting. It is a native checkbox (so label clicks, keyboard and
 * screen readers work) with `role="switch"`. The id goes on the checkbox itself.
 */
@Component({
  selector: 'sf-settings-toggle',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="toggle" [class.disabled]="disabled()">
      <input
        type="checkbox"
        role="switch"
        [id]="inputId()"
        [checked]="checked()"
        [disabled]="disabled()"
        [attr.aria-checked]="checked()"
        (change)="changed.emit($any($event.target).checked)"
      />
      <span class="track" aria-hidden="true"><span class="thumb"></span></span>
      <span class="state">{{ checked() ? onLabel() : offLabel() }}</span>
    </label>
  `,
  styles: `
    .toggle {
      display: inline-flex;
      align-items: center;
      gap: 0.6rem;
      min-height: 2.25rem;
      cursor: pointer;
      position: relative;
    }
    .toggle.disabled {
      cursor: not-allowed;
      opacity: 0.65;
    }
    input {
      position: absolute;
      opacity: 0;
      width: 2.5rem;
      height: 1.4rem;
      margin: 0;
      cursor: inherit;
    }
    .track {
      position: relative;
      flex: 0 0 auto;
      width: 2.5rem;
      height: 1.4rem;
      border-radius: 999px;
      background: var(--sf-border, #c5d0ca);
      transition: background 0.15s;
    }
    .thumb {
      position: absolute;
      top: 0.15rem;
      left: 0.15rem;
      width: 1.1rem;
      height: 1.1rem;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
      transition: transform 0.15s;
    }
    input:checked + .track {
      background: var(--sf-primary, #176b45);
    }
    input:checked + .track .thumb {
      transform: translateX(1.1rem);
    }
    input:focus-visible + .track {
      outline: 2px solid color-mix(in srgb, var(--sf-primary, #176b45) 55%, #fff);
      outline-offset: 2px;
    }
    .state {
      font-size: 0.9rem;
      color: var(--sf-text, #26352e);
    }
    @media (prefers-reduced-motion: reduce) {
      .track,
      .thumb {
        transition: none;
      }
    }
  `,
})
export class SettingsToggleComponent {
  readonly inputId = input.required<string>();
  readonly checked = input<boolean>(false);
  readonly disabled = input<boolean>(false);
  readonly onLabel = input<string>('On');
  readonly offLabel = input<string>('Off');
  readonly changed = output<boolean>();
}
