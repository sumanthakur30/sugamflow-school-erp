import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { SaveBarView, saveBarView } from './settings-view';

/**
 * Sticky bar at the bottom of a settings page: what is unsaved, the last result, and the actions.
 * It owns no state and calls nothing; the page decides what Save, Cancel, Reset and History do.
 */
@Component({
  selector: 'sf-settings-save-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="bar" role="group" aria-label="Save settings">
      <div class="status" aria-live="polite" [class]="'status ' + view().statusKind">
        @if (view().statusText) {
          <span class="dot" aria-hidden="true"></span>
          <span>{{ view().statusText }}</span>
        }
      </div>
      @if (editable()) {
        @if (showReset()) {
          <button type="button" class="btn" (click)="reset.emit()" [disabled]="view().resetDisabled">Reset to defaults</button>
        }
      }
      @if (showHistory()) {
        <button type="button" class="btn" (click)="history.emit()">History</button>
      }
      @if (editable()) {
        <button type="button" class="btn" (click)="cancel.emit()" [disabled]="view().cancelDisabled">Cancel</button>
        <button type="button" class="btn primary" (click)="save.emit()" [disabled]="view().saveDisabled">
          {{ view().saveLabel }}
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      position: sticky;
      bottom: 0;
      z-index: 2;
    }
    .bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: var(--sf-space-2, 0.5rem);
      background: var(--sf-panel, #fff);
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: var(--sf-radius, 8px);
      padding: 0.6rem 0.8rem;
      box-shadow: var(--sf-shadow-md, 0 -4px 12px rgba(0, 0, 0, 0.06));
    }
    .status {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      margin-right: auto;
      min-width: 0;
      font-size: 0.9rem;
      color: var(--sf-text-muted, #64736a);
    }
    .status.error {
      color: var(--sf-error, #991b1b);
    }
    .status.saved {
      color: var(--sf-success, #166534);
    }
    .status.unsaved {
      color: var(--sf-warning-strong, #92400e);
      font-weight: 600;
    }
    .dot {
      flex: 0 0 auto;
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 50%;
      background: currentColor;
    }
    .btn {
      border: 1px solid var(--sf-border, #dce4df);
      background: #fff;
      color: var(--sf-text, #26352e);
      border-radius: 6px;
      min-height: 2.25rem;
      padding: 0.4rem 0.9rem;
      font: inherit;
      cursor: pointer;
    }
    .btn:hover:not(:disabled) {
      background: var(--sf-table-head, #e8efeb);
    }
    .btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .btn.primary {
      background: var(--sf-primary, #176b45);
      border-color: var(--sf-primary, #176b45);
      color: #fff;
    }
    .btn.primary:hover:not(:disabled) {
      background: color-mix(in srgb, var(--sf-primary, #176b45) 88%, #000);
    }
    .btn:focus-visible {
      outline: 2px solid color-mix(in srgb, var(--sf-primary, #176b45) 55%, #fff);
      outline-offset: 2px;
    }
    @media (max-width: 640px) {
      .status {
        flex-basis: 100%;
      }
    }
  `,
})
export class SettingsSaveBarComponent {
  readonly editable = input<boolean>(true);
  readonly unsavedCount = input<number>(0);
  readonly saving = input<boolean>(false);
  readonly hasErrors = input<boolean>(false);
  readonly saveError = input<string>('');
  readonly saveMessage = input<string>('');
  readonly showReset = input<boolean>(true);
  readonly showHistory = input<boolean>(false);

  readonly save = output<void>();
  readonly cancel = output<void>();
  readonly reset = output<void>();
  readonly history = output<void>();

  protected readonly view = computed<SaveBarView>(() =>
    saveBarView({
      editable: this.editable(),
      unsavedCount: this.unsavedCount(),
      saving: this.saving(),
      hasErrors: this.hasErrors(),
      saveError: this.saveError(),
      saveMessage: this.saveMessage(),
    }),
  );
}
