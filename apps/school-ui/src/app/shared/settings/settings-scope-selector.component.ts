import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SettingsContextBarComponent } from './settings-context-bar.component';

/**
 * Shows where a page's values are saved: the organisation, campus and session in use, and a plain
 * sentence about the scope. Display only. Campus and session are changed in the top bar; a real
 * selector arrives with a later slice and only where the backend supports it.
 */
@Component({
  selector: 'sf-settings-scope-selector',
  standalone: true,
  imports: [SettingsContextBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="scope">
      <sf-settings-context-bar
        [organisation]="organisation()"
        [campus]="campus()"
        [session]="session()"
        hint="Change campus or session in the top bar."
      />
      @if (sentence()) {
        <p class="sentence">{{ sentence() }}</p>
      }
    </div>
  `,
  styles: `
    .scope {
      display: flex;
      flex-direction: column;
      gap: var(--sf-space-1, 0.25rem);
    }
    .sentence {
      margin: 0;
      font-size: 0.85rem;
      color: var(--sf-text-muted, #64736a);
    }
  `,
})
export class SettingsScopeSelectorComponent {
  readonly organisation = input<string>('');
  readonly campus = input<string>('Main Campus');
  readonly session = input<string>('');
  /** For example "Saved for this campus and session." */
  readonly sentence = input<string>('');
}
