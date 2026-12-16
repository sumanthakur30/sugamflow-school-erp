import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';

let nextHelpId = 0;

/**
 * A small "i" button that opens its text inline. Works from the keyboard and on touch (it is a
 * button, not a hover tip), and the text stays in the page flow so nothing is clipped.
 */
@Component({
  selector: 'sf-settings-help',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="btn"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="panelId"
      [attr.aria-label]="label()"
      (click)="open.set(!open())"
    >i</button>
    @if (open()) {
      <span class="panel" [id]="panelId" role="note"><ng-content /></span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.25rem;
    }
    .btn {
      width: 1.2rem;
      height: 1.2rem;
      border-radius: 50%;
      border: 1px solid var(--sf-border, #c5d0ca);
      background: #fff;
      color: var(--sf-text-muted, #64736a);
      font: italic 700 0.72rem/1 serif;
      cursor: pointer;
      padding: 0;
    }
    .btn:focus-visible {
      outline: 2px solid color-mix(in srgb, var(--sf-primary, #176b45) 55%, #fff);
      outline-offset: 2px;
    }
    .panel {
      font-size: 0.82rem;
      color: var(--sf-text-muted, #64736a);
      max-width: 34rem;
    }
  `,
})
export class SettingsHelpComponent {
  readonly label = input<string>('More about this setting');
  protected readonly open = signal(false);
  protected readonly panelId = `sf-settings-help-${nextHelpId++}`;
}
