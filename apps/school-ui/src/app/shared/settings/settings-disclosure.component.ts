import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

let nextDisclosureId = 0;

/**
 * A collapsed-by-default section for technical controls. `forceOpen` keeps it open while something
 * inside needs attention (an unsaved change, or a switch that is off), so nothing is hidden then.
 */
@Component({
  selector: 'sf-settings-disclosure',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="box">
      <h3 class="head">
        <button
          type="button"
          class="toggle"
          [attr.aria-expanded]="isOpen()"
          [attr.aria-controls]="panelId"
          (click)="toggle()"
        >
          <span class="chev" aria-hidden="true">{{ isOpen() ? '▾' : '▸' }}</span>
          <span>{{ title() }}</span>
        </button>
      </h3>
      @if (description()) {
        <p class="desc">{{ description() }}</p>
      }
      <div class="body" [id]="panelId" [hidden]="!isOpen()"><ng-content /></div>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .box {
      border: 1px dashed var(--sf-border, #c5d0ca);
      border-radius: var(--sf-radius, 8px);
      padding: var(--sf-space-2, 0.5rem) var(--sf-space-4, 1rem);
      background: var(--sf-panel, #fff);
    }
    .head {
      margin: 0;
      font-size: 1rem;
    }
    .toggle {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 2.25rem;
      padding: 0;
      border: 0;
      background: transparent;
      font: inherit;
      font-weight: 600;
      color: var(--sf-text, #26352e);
      cursor: pointer;
    }
    .toggle:focus-visible {
      outline: 2px solid color-mix(in srgb, var(--sf-primary, #176b45) 55%, #fff);
      outline-offset: 2px;
    }
    .desc {
      margin: 0;
      font-size: 0.85rem;
      color: var(--sf-text-muted, #64736a);
    }
    .body {
      margin-top: var(--sf-space-2, 0.5rem);
    }
  `,
})
export class SettingsDisclosureComponent {
  readonly title = input.required<string>();
  readonly description = input<string>('');
  readonly forceOpen = input<boolean>(false);

  private readonly userOpen = signal(false);
  protected readonly isOpen = computed(() => this.forceOpen() || this.userOpen());
  protected readonly panelId = `sf-settings-disclosure-${nextDisclosureId++}`;

  protected toggle(): void {
    if (!this.forceOpen()) {
      this.userOpen.update((v) => !v);
    }
  }
}
