import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { SfIconComponent } from './icon.component';
import { mapHttpError, type SfHttpErrorView } from './http-error.util';

/**
 * Shared error banner (FP-0c / D8): user-safe copy + optional correlation id.
 * Pass either a mapped view, a raw HttpErrorResponse via `error`, or a plain `message`.
 */
@Component({
  selector: 'sf-error-banner',
  standalone: true,
  imports: [SfIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (view(); as v) {
      <div class="sf-error-banner" role="alert">
        <sf-icon name="alert" [size]="18" />
        <div class="sf-error-banner-body">
          <p class="sf-error-banner-msg">{{ v.message }}</p>
          @if (v.correlationId) {
            <p class="sf-error-banner-id">Reference: {{ v.correlationId }}</p>
          }
        </div>
        @if (dismissible()) {
          <button type="button" class="sf-error-banner-dismiss" aria-label="Dismiss" (click)="dismissed.emit()">
            <sf-icon name="close" [size]="16" />
          </button>
        }
      </div>
    }
  `,
  styles: `
    .sf-error-banner {
      display: flex;
      align-items: flex-start;
      gap: 0.65rem;
      margin: 0 0 0.85rem;
      padding: 0.75rem 0.9rem;
      border-radius: var(--sf-radius, 8px);
      border: 1px solid color-mix(in srgb, var(--sf-error, #991b1b) 28%, #fff);
      background: color-mix(in srgb, var(--sf-error, #991b1b) 8%, #fff);
      color: var(--sf-error, #991b1b);
    }
    .sf-error-banner-body {
      flex: 1 1 auto;
      min-width: 0;
    }
    .sf-error-banner-msg {
      margin: 0;
      font-size: 0.9rem;
      font-weight: 600;
      color: var(--sf-error, #991b1b);
    }
    .sf-error-banner-id {
      margin: 0.25rem 0 0;
      font-size: 0.75rem;
      font-weight: 500;
      color: color-mix(in srgb, var(--sf-error, #991b1b) 72%, #64736a);
      word-break: break-all;
    }
    .sf-error-banner-dismiss {
      display: inline-flex;
      flex: 0 0 auto;
      margin: -0.15rem -0.25rem 0 0;
      padding: 0.25rem;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: inherit;
      cursor: pointer;
    }
    .sf-error-banner-dismiss:hover {
      background: color-mix(in srgb, var(--sf-error, #991b1b) 12%, #fff);
    }
  `,
})
export class SfErrorBannerComponent {
  /** Pre-mapped view from mapHttpError / setError helpers. */
  readonly viewInput = input<SfHttpErrorView | null>(null, { alias: 'view' });
  /** Raw HttpErrorResponse (or similar) — mapped internally when `view` is absent. */
  readonly error = input<unknown>(null);
  /** Direct message (validation / non-HTTP). Used when `view` and `error` are absent. */
  readonly message = input<string>('');
  /** Optional correlation when using `message` directly. */
  readonly correlationId = input<string>('');
  /** Fallback when mapping `error`. */
  readonly fallback = input<string>('Something went wrong. Try again.');
  readonly dismissible = input<boolean>(false);
  readonly dismissed = output<void>();

  readonly view = computed<SfHttpErrorView | null>(() => {
    const mapped = this.viewInput();
    if (mapped?.message) {
      return mapped;
    }
    const err = this.error();
    if (err != null) {
      return mapHttpError(err, this.fallback());
    }
    const msg = (this.message() || '').trim();
    if (!msg) {
      return null;
    }
    const id = (this.correlationId() || '').trim();
    return id ? { message: msg, correlationId: id } : { message: msg };
  });
}
