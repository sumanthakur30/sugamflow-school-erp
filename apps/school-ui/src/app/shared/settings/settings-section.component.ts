import { ChangeDetectionStrategy, Component, input } from '@angular/core';

let nextSectionId = 0;

/**
 * A titled group of settings: title, optional one-line description, then the rows. The page only
 * renders a section when it has fields, so there is no empty-state here.
 */
@Component({
  selector: 'sf-settings-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="section" [attr.aria-labelledby]="headingId">
      <header class="head">
        <h3 [id]="headingId">{{ title() }}</h3>
        @if (changedCount() > 0) {
          <span class="changed">{{ changedCount() }} changed</span>
        }
      </header>
      @if (description()) {
        <p class="desc">{{ description() }}</p>
      }
      <div class="rows"><ng-content /></div>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .section {
      background: var(--sf-panel, #fff);
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: var(--sf-radius, 8px);
      padding: var(--sf-space-3, 0.75rem) var(--sf-space-4, 1rem);
    }
    .head {
      display: flex;
      align-items: baseline;
      gap: var(--sf-space-2, 0.5rem);
    }
    h3 {
      margin: 0;
      font-size: 1rem;
      color: var(--sf-text, #26352e);
    }
    .changed {
      font-size: 0.75rem;
      font-weight: 700;
      color: var(--sf-warning-strong, #92400e);
    }
    .desc {
      margin: 0.2rem 0 0;
      font-size: 0.85rem;
      color: var(--sf-text-muted, #64736a);
    }
    .rows {
      margin-top: var(--sf-space-2, 0.5rem);
    }
  `,
})
export class SettingsSectionComponent {
  readonly title = input.required<string>();
  readonly description = input<string>('');
  /** Number of rows in this section that differ from the stored value. */
  readonly changedCount = input<number>(0);

  protected readonly headingId = `sf-settings-section-${nextSectionId++}`;
}
