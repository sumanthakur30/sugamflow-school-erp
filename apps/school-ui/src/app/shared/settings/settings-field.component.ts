import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SettingsHelpComponent } from './settings-help.component';

let nextFieldId = 0;

/**
 * Layout for one setting row: label and description on the left, the control and its inline error
 * on the right (stacked on narrow screens). The control itself is projected, so this never touches
 * the value, the input id or the change handlers.
 */
@Component({
  selector: 'sf-settings-field',
  standalone: true,
  imports: [SettingsHelpComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="row" [class.changed]="changed()" [class.invalid]="!!error()">
      <div class="copy">
        @if (forId()) {
          <label class="label" [for]="forId()">{{ label() }}</label>
        } @else {
          <span class="label" [id]="labelId">{{ label() }}</span>
        }
        @if (changed()) {
          <span class="badge">Changed</span>
        }
        @if (statusLabel()) {
          <span class="status">{{ statusLabel() }}</span>
        }
        @if (description()) {
          <span class="hint" [id]="hintId">{{ description() }}</span>
        }
        @if (defaultHint()) {
          <span class="hint">{{ defaultHint() }}</span>
        }
        @if (statusHelp() || technicalKey()) {
          <sf-settings-help [label]="'More about ' + label()">
            @if (statusHelp()) {
              {{ statusHelp() }}
            }
            @if (technicalKey()) {
              <span class="key">Setting key: <code>{{ technicalKey() }}</code></span>
            }
          </sf-settings-help>
        }
      </div>
      <div class="control" [attr.role]="forId() ? null : 'group'" [attr.aria-labelledby]="forId() ? null : labelId">
        <ng-content />
        @if (error()) {
          <span class="error" role="alert">{{ error() }}</span>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .row {
      display: grid;
      grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
      gap: var(--sf-space-2, 0.5rem) var(--sf-space-4, 1rem);
      padding: var(--sf-space-3, 0.75rem) 0 var(--sf-space-3, 0.75rem) var(--sf-space-2, 0.5rem);
      border-top: 1px solid var(--sf-border, #dce4df);
      border-left: 3px solid transparent;
    }
    :host(:first-child) .row {
      border-top: 0;
    }
    .row.changed {
      border-left-color: var(--sf-warning-strong, #92400e);
    }
    .row.invalid {
      border-left-color: var(--sf-error, #991b1b);
    }
    .copy {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.15rem;
      min-width: 0;
    }
    .label {
      font-weight: 600;
      color: var(--sf-text, #26352e);
    }
    .badge {
      font-size: 0.7rem;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      color: var(--sf-warning-strong, #92400e);
    }
    .status {
      font-size: 0.72rem;
      font-weight: 600;
      padding: 0.05rem 0.45rem;
      border: 1px solid var(--sf-border, #c5d0ca);
      border-radius: 999px;
      color: var(--sf-text-muted, #64736a);
      background: var(--sf-surface, #f4f7f5);
    }
    .key {
      display: block;
      margin-top: 0.2rem;
    }
    .hint {
      font-size: 0.82rem;
      color: var(--sf-text-muted, #64736a);
    }
    .control {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.3rem;
      min-width: 0;
    }
    .error {
      font-size: 0.82rem;
      color: var(--sf-error, #991b1b);
    }
    @media (max-width: 720px) {
      .row {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class SettingsFieldComponent {
  readonly label = input.required<string>();
  /** Id of the control to label. Leave empty for a group of controls (a list of checkboxes). */
  readonly forId = input<string>('');
  readonly description = input<string>('');
  readonly defaultHint = input<string>('');
  readonly error = input<string>('');
  readonly changed = input<boolean>(false);
  /** Short badge next to the label, for example "Not yet in use". */
  readonly statusLabel = input<string>('');
  /** Plain-words explanation of the badge, opened from the info button. */
  readonly statusHelp = input<string>('');
  /** The stored key, shown in the info text so support can match the screen to the data. */
  readonly technicalKey = input<string>('');

  private readonly uid = nextFieldId++;
  protected readonly labelId = `sf-settings-field-label-${this.uid}`;
  protected readonly hintId = `sf-settings-field-hint-${this.uid}`;
}
