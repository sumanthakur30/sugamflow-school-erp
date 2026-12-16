import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Shows which organisation, campus and academic session the person is working in.
 * Read-only: these come from the top-bar campus and session switchers, the same values the
 * API client sends as headers, so the chips always match what a save would use.
 */
@Component({
  selector: 'sf-settings-context-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ctx" role="group" aria-label="Current context">
      @if (organisation()) {
        <span class="chip"><span class="k">Organisation</span> {{ organisation() }}</span>
      }
      <span class="chip"><span class="k">Campus</span> {{ campus() }}</span>
      <span class="chip"><span class="k">Session</span> {{ session() }}</span>
      @if (hint()) {
        <span class="hint">{{ hint() }}</span>
      }
    </div>
  `,
  styles: `
    .ctx {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--sf-space-2, 0.5rem);
    }
    .chip {
      border: 1px solid var(--sf-border, #dce4df);
      background: var(--sf-panel, #fff);
      border-radius: 999px;
      padding: 0.2rem 0.75rem;
      font-size: 0.85rem;
      color: var(--sf-text, #26352e);
    }
    .k {
      color: var(--sf-text-muted, #64736a);
      margin-right: 0.25rem;
    }
    .hint {
      color: var(--sf-text-muted, #64736a);
      font-size: 0.8rem;
    }
  `,
})
export class SettingsContextBarComponent {
  readonly organisation = input<string>('');
  readonly campus = input<string>('Main Campus');
  readonly session = input<string>('');
  readonly hint = input<string>('');
}
